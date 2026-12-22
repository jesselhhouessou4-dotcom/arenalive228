-- « CONVAINCRE LA MAJORITÉ » (événement kind = 'convaincre') — tables et fonctions préfixées « cm_ ». PHASE 1 : base de données.
-- À exécuter dans Supabase > SQL Editor, APRÈS 0014. Fais une sauvegarde avant. Sans danger si relancé.
-- N'AJOUTE que des objets cm_*, un type d'événement (contrainte events.kind élargie), une ligne dans « events » (couleurs Vioum)
-- et un espace de stockage public pour les images. Ne touche ni YOU ARE SANTA, ni le Marché de Noël.
--
-- PRINCIPE
--  * Les joueurs n'ont pas de compte : code de partie + pseudo (jeton de session stocké haché).
--  * Étapes imposées par la base, dans l'ordre : attente → vote1 → revele1 → defense → vote2 → verdict (→ fin).
--    Seul l'admin avance les étapes (sauf la clôture automatique du vote quand tout le monde en ligne a voté).
--  * Les joueurs ne peuvent lire AUCUNE table : seules des fonctions leur répondent, et les votes ne sortent qu'après la révélation.
--  * Temps réel : une seule ligne publique « cm_live » (étape + compteur 7/10), sans secret. Les joueurs la surveillent,
--    puis demandent le détail à cm_state().
--  * La partie est sauvegardée en base : on peut s'arrêter et reprendre plus tard sans reposer la même question.

create extension if not exists pgcrypto with schema extensions;

-- ===== 0) Nouveau type d'événement =====
do $$
declare c record;
begin
  for c in select conname from pg_constraint
            where conrelid = 'public.events'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%kind%'
  loop
    execute format('alter table public.events drop constraint %I', c.conname);
  end loop;
  alter table public.events add constraint events_kind_check check (kind in ('standard', 'santa', 'marche_noel', 'convaincre'));
end $$;

-- ===== 1) TABLES =====
create table if not exists public.cm_settings (
  id smallint primary key default 1 check (id = 1),
  adult_enabled boolean not null default false,                        -- filtre 18+ : false = questions 18+ jamais posées
  debate_seconds int not null default 60 check (debate_seconds between 0 and 600),   -- 0 = pas de minuteur
  join_code text not null default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6))
);
insert into public.cm_settings (id) values (1) on conflict (id) do nothing;

create table if not exists public.cm_questions (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 5 and 300),
  option_a text not null check (char_length(btrim(option_a)) between 1 and 200),
  option_b text not null check (char_length(btrim(option_b)) between 1 and 200),
  tag text not null default 'tout_public' check (tag in ('tout_public', '18plus')),
  image_url text check (image_url is null or (image_url ~ '^(https://|/)' and char_length(image_url) <= 600)),     -- image du dilemme
  image_a_url text check (image_a_url is null or (image_a_url ~ '^(https://|/)' and char_length(image_a_url) <= 600)),
  image_b_url text check (image_b_url is null or (image_b_url ~ '^(https://|/)' and char_length(image_b_url) <= 600)),
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create unique index if not exists cm_questions_title_uq on public.cm_questions (lower(btrim(title)));   -- pas de doublon
create index if not exists cm_questions_order_idx on public.cm_questions (sort_order, created_at);
create index if not exists cm_questions_tag_idx on public.cm_questions (tag);

create table if not exists public.cm_players (
  id uuid primary key default gen_random_uuid(),
  pseudo text not null check (char_length(btrim(pseudo)) between 2 and 20),
  token_hash text not null,
  joined_at timestamptz not null default now(),
  last_seen timestamptz not null default now()
);
create unique index if not exists cm_players_pseudo_uq on public.cm_players (lower(pseudo));
create index if not exists cm_players_token_idx on public.cm_players (token_hash);

create table if not exists public.cm_sessions (
  id uuid primary key default gen_random_uuid(),
  status text not null default 'active' check (status in ('active', 'archived')),
  step text not null default 'attente' check (step in ('attente', 'vote1', 'revele1', 'defense', 'vote2', 'verdict', 'fin')),
  current_round_id uuid,
  order_ids uuid[] not null default '{}',        -- ordre (mélangé ou non), fixé au démarrage
  excluded_ids uuid[] not null default '{}',     -- questions déjà jouées dans une partie précédente, écartées au démarrage
  debate_ends_at timestamptz,
  created_at timestamptz not null default now(),
  archived_at timestamptz
);
create unique index if not exists cm_one_active_session on public.cm_sessions ((true)) where status = 'active';

-- Journal de la partie : UNE ligne par question posée (c'est lui qui dit « déjà jouée »). Le texte est copié : modifier ou
-- supprimer une question plus tard ne change pas l'historique.
create table if not exists public.cm_rounds (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.cm_sessions(id) on delete cascade,
  question_id uuid references public.cm_questions(id) on delete set null,
  round_no int not null,
  title text not null, option_a text not null, option_b text not null, tag text not null,
  image_url text, image_a_url text, image_b_url text,
  v1_a int, v1_b int, v2_a int, v2_b int,
  majority1 text check (majority1 in ('a', 'b', 'egalite', 'unanime')),
  outcome text check (outcome in ('unanime', 'inverse', 'tient', 'egalite_depart', 'egalite_finale')),
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
create index if not exists cm_rounds_session_idx on public.cm_rounds (session_id, round_no);
create index if not exists cm_rounds_question_idx on public.cm_rounds (question_id);
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'cm_sessions_round_fk') then
    alter table public.cm_sessions add constraint cm_sessions_round_fk foreign key (current_round_id) references public.cm_rounds(id) on delete set null;
  end if;
end $$;

create table if not exists public.cm_votes (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references public.cm_rounds(id) on delete cascade,
  player_id uuid not null references public.cm_players(id) on delete cascade,
  phase smallint not null check (phase in (1, 2)),
  choice text not null check (choice in ('a', 'b')),
  voted_at timestamptz not null default now(),
  constraint cm_votes_once unique (round_id, player_id, phase)
);

-- Ligne publique de synchronisation (aucun secret : étape + compteurs).
create table if not exists public.cm_live (
  id smallint primary key default 1 check (id = 1),
  session_id uuid,
  step text not null default 'aucune',
  round_id uuid,
  rev int not null default 0,
  votes_done int not null default 0,
  votes_expected int not null default 0,
  updated_at timestamptz not null default now()
);
insert into public.cm_live (id) values (1) on conflict (id) do nothing;

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'cm_live') then
    alter publication supabase_realtime add table public.cm_live;
  end if;
end $$;

-- ===== 2) SÉCURITÉ (RLS) =====
alter table public.cm_settings enable row level security;
alter table public.cm_questions enable row level security;
alter table public.cm_players enable row level security;
alter table public.cm_sessions enable row level security;
alter table public.cm_rounds enable row level security;
alter table public.cm_votes enable row level security;
alter table public.cm_live enable row level security;

do $$
declare t text;
begin
  foreach t in array array['cm_settings', 'cm_questions', 'cm_players', 'cm_sessions', 'cm_rounds', 'cm_votes'] loop
    execute format('drop policy if exists "cm admin all" on public.%I', t);
    execute format('create policy "cm admin all" on public.%I for all to authenticated using (public.has_role(auth.uid(), ''admin'')) with check (public.has_role(auth.uid(), ''admin''))', t);
  end loop;
end $$;
drop policy if exists "cm live read" on public.cm_live;
create policy "cm live read" on public.cm_live for select to anon, authenticated using (true);

revoke all on public.cm_settings, public.cm_questions, public.cm_players, public.cm_sessions, public.cm_rounds, public.cm_votes, public.cm_live
  from public, anon, authenticated;
-- Admin : gère les questions directement ; le reste en lecture seule (les écritures passent par les fonctions).
-- Personne ne peut lire cm_votes (le vote est secret, même pour l'admin) ni les hachés de cm_players.
grant select, insert, update, delete on public.cm_questions to authenticated;
grant select on public.cm_settings, public.cm_sessions, public.cm_rounds to authenticated;
grant select (id, pseudo, joined_at, last_seen) on public.cm_players to authenticated;
grant select on public.cm_live to anon, authenticated;
grant all on public.cm_settings, public.cm_questions, public.cm_players, public.cm_sessions, public.cm_rounds, public.cm_votes, public.cm_live to service_role;

-- ===== 3) OUTILS INTERNES (jamais appelables depuis le navigateur) =====
create or replace function public.cm__require_admin() returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'Réservé aux administrateurs.'; end if;
end $$;

create or replace function public.cm__player_from_token(p_token text)
returns public.cm_players language plpgsql security definer set search_path = public, extensions as $$
declare p public.cm_players;
begin
  if p_token is null or length(p_token) < 20 then raise exception 'Session expirée. Rejoins la partie.'; end if;
  select * into p from public.cm_players where token_hash = encode(digest(p_token, 'sha256'), 'hex');
  if not found then raise exception 'Session expirée. Rejoins la partie.'; end if;
  return p;
end $$;

-- Recalcule la ligne publique cm_live (étape + compteur) ; chaque appel la fait « bouger » pour le temps réel.
create or replace function public.cm__sync_live() returns void language plpgsql security definer set search_path = public as $$
declare s public.cm_sessions; v_phase int; v_done int := 0; v_exp int := 0;
begin
  select * into s from public.cm_sessions where status = 'active';
  if not found then
    update public.cm_live set session_id = null, step = 'aucune', round_id = null, votes_done = 0, votes_expected = 0, rev = rev + 1, updated_at = now() where id = 1;
    return;
  end if;
  v_phase := case s.step when 'vote1' then 1 when 'vote2' then 2 end;
  if v_phase is not null and s.current_round_id is not null then
    select count(*) into v_done from public.cm_votes where round_id = s.current_round_id and phase = v_phase;
    if v_phase = 1 then
      -- attendus = joueurs en ligne (vus il y a moins de 2 minutes), au moins ceux qui ont déjà voté
      select greatest(count(*), v_done) into v_exp from public.cm_players where last_seen > now() - interval '120 seconds';
    else
      select count(*) into v_exp from public.cm_votes where round_id = s.current_round_id and phase = 1;   -- seuls ceux du 1er vote votent au 2e
    end if;
  end if;
  update public.cm_live set session_id = s.id, step = s.step, round_id = s.current_round_id, votes_done = v_done, votes_expected = v_exp,
         rev = rev + 1, updated_at = now() where id = 1;
end $$;

-- Clôture le vote en cours (appelée par l'admin ou automatiquement quand tout le monde a voté). Le verrou cm_live est déjà pris.
create or replace function public.cm__close_vote() returns void language plpgsql security definer set search_path = public as $$
declare s public.cm_sessions; r public.cm_rounds; a int; b int; v_maj text; v_min text; v_out text;
begin
  select * into s from public.cm_sessions where status = 'active' for update;
  if not found or s.step not in ('vote1', 'vote2') then raise exception 'Aucun vote à clôturer.'; end if;
  select * into r from public.cm_rounds where id = s.current_round_id for update;
  select count(*) filter (where choice = 'a'), count(*) filter (where choice = 'b') into a, b
    from public.cm_votes where round_id = r.id and phase = case s.step when 'vote1' then 1 else 2 end;
  if a + b = 0 then raise exception 'Aucun vote pour le moment.'; end if;

  if s.step = 'vote1' then
    v_maj := case when a = 0 or b = 0 then 'unanime' when a = b then 'egalite' when a > b then 'a' else 'b' end;
    update public.cm_rounds set v1_a = a, v1_b = b, majority1 = v_maj,
           outcome = case when v_maj = 'unanime' then 'unanime' end,
           closed_at = case when v_maj = 'unanime' then now() end
     where id = r.id;
    update public.cm_sessions set step = case when v_maj = 'unanime' then 'verdict' else 'revele1' end where id = s.id;
  else
    v_min := case r.majority1 when 'a' then 'b' when 'b' then 'a' end;       -- le camp minoritaire du 1er vote
    v_out := case
      when r.majority1 = 'egalite' then 'egalite_depart'
      when (v_min = 'a' and a > b) or (v_min = 'b' and b > a) then 'inverse'    -- l'ancienne minorité passe STRICTEMENT devant
      when a = b then 'egalite_finale'
      else 'tient' end;
    update public.cm_rounds set v2_a = a, v2_b = b, outcome = v_out, closed_at = now() where id = r.id;
    update public.cm_sessions set step = 'verdict' where id = s.id;
  end if;
  perform public.cm__sync_live();
end $$;

revoke all on function public.cm__require_admin() from public, anon, authenticated;
revoke all on function public.cm__player_from_token(text) from public, anon, authenticated;
revoke all on function public.cm__sync_live() from public, anon, authenticated;
revoke all on function public.cm__close_vote() from public, anon, authenticated;

-- ===== 4) FONCTIONS POUR LES JOUEURS (appelables sans compte) =====
create or replace function public.cm_join(p_code text, p_pseudo text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_pseudo text; v_token text; p public.cm_players;
begin
  v_pseudo := regexp_replace(btrim(coalesce(p_pseudo, '')), '\s+', ' ', 'g');
  if not exists (select 1 from public.cm_settings where id = 1 and join_code = upper(btrim(coalesce(p_code, '')))) then
    raise exception 'Code de partie incorrect.';
  end if;
  if char_length(v_pseudo) not between 2 and 20 then raise exception 'Ton pseudo doit contenir entre 2 et 20 caractères.'; end if;
  if (select count(*) from public.cm_players) >= 60 then raise exception 'La partie est pleine (60 joueurs).'; end if;
  v_token := encode(gen_random_bytes(24), 'hex');
  begin
    insert into public.cm_players (pseudo, token_hash) values (v_pseudo, encode(digest(v_token, 'sha256'), 'hex')) returning * into p;
  exception when unique_violation then
    raise exception 'Ce pseudo est déjà pris. Choisis-en un autre.';
  end;
  return jsonb_build_object('token', v_token, 'pseudo', p.pseudo);
end $$;

-- Un vote (modifiable tant que le vote est ouvert). Le 2e vote est réservé à ceux qui ont voté au 1er.
create or replace function public.cm_vote(p_token text, p_choice text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare p public.cm_players; s public.cm_sessions; v_phase int; v_done int; v_exp int;
begin
  p := public.cm__player_from_token(p_token);
  update public.cm_players set last_seen = now() where id = p.id;
  if p_choice is null or p_choice not in ('a', 'b') then raise exception 'Choix invalide.'; end if;
  perform 1 from public.cm_live where id = 1 for update;      -- les votes et les clôtures passent un par un
  select * into s from public.cm_sessions where status = 'active';
  if not found then raise exception 'Aucune partie en cours.'; end if;
  v_phase := case s.step when 'vote1' then 1 when 'vote2' then 2 end;
  if v_phase is null then raise exception 'Le vote n''est pas ouvert.'; end if;
  if v_phase = 2 and not exists (select 1 from public.cm_votes where round_id = s.current_round_id and player_id = p.id and phase = 1) then
    raise exception 'Tu n''as pas voté au premier tour : tu ne peux pas voter au second.';
  end if;
  insert into public.cm_votes (round_id, player_id, phase, choice) values (s.current_round_id, p.id, v_phase, p_choice)
  on conflict (round_id, player_id, phase) do update set choice = excluded.choice, voted_at = now();

  perform public.cm__sync_live();
  select votes_done, votes_expected into v_done, v_exp from public.cm_live where id = 1;
  if v_exp >= 1 and v_done >= v_exp then perform public.cm__close_vote(); end if;   -- tout le monde a voté
  return jsonb_build_object('ok', true);
end $$;

-- L'état de la partie pour CE joueur : étape, question, mon vote, et les résultats seulement une fois révélés.
create or replace function public.cm_state(p_token text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare p public.cm_players; s public.cm_sessions; st public.cm_settings; r public.cm_rounds; lv public.cm_live; res jsonb; v_my1 text; v_my2 text;
begin
  p := public.cm__player_from_token(p_token);
  update public.cm_players set last_seen = now() where id = p.id;
  select * into st from public.cm_settings where id = 1;
  select * into s from public.cm_sessions where status = 'active';
  if not found then
    return jsonb_build_object('pseudo', p.pseudo, 'step', 'aucune', 'now', now());
  end if;
  select * into lv from public.cm_live where id = 1;
  res := jsonb_build_object('pseudo', p.pseudo, 'step', s.step, 'now', now(), 'debate_ends_at', s.debate_ends_at,
                            'debate_seconds', st.debate_seconds, 'rev', lv.rev);
  if s.current_round_id is null then return res; end if;
  select * into r from public.cm_rounds where id = s.current_round_id;

  select choice into v_my1 from public.cm_votes where round_id = r.id and player_id = p.id and phase = 1;
  select choice into v_my2 from public.cm_votes where round_id = r.id and player_id = p.id and phase = 2;
  res := res || jsonb_build_object(
    'round_no', r.round_no,
    'question', jsonb_build_object('title', r.title, 'option_a', r.option_a, 'option_b', r.option_b, 'tag', r.tag,
                                   'image_url', r.image_url, 'image_a_url', r.image_a_url, 'image_b_url', r.image_b_url),
    'my_vote1', v_my1, 'my_vote2', v_my2);
  if s.step in ('vote1', 'vote2') then
    res := res || jsonb_build_object('votes_done', lv.votes_done, 'votes_expected', lv.votes_expected);
  end if;
  if s.step in ('revele1', 'defense', 'vote2', 'verdict') then
    res := res || jsonb_build_object('results1', jsonb_build_object(
      'a', r.v1_a, 'b', r.v1_b, 'majority', r.majority1,
      'voters_a', (select coalesce(jsonb_agg(pl.pseudo order by pl.pseudo), '[]'::jsonb) from public.cm_votes v join public.cm_players pl on pl.id = v.player_id where v.round_id = r.id and v.phase = 1 and v.choice = 'a'),
      'voters_b', (select coalesce(jsonb_agg(pl.pseudo order by pl.pseudo), '[]'::jsonb) from public.cm_votes v join public.cm_players pl on pl.id = v.player_id where v.round_id = r.id and v.phase = 1 and v.choice = 'b')));
  end if;
  if s.step = 'verdict' and r.v2_a is not null then
    res := res || jsonb_build_object('results2', jsonb_build_object(
      'a', r.v2_a, 'b', r.v2_b,
      'voters_a', (select coalesce(jsonb_agg(pl.pseudo order by pl.pseudo), '[]'::jsonb) from public.cm_votes v join public.cm_players pl on pl.id = v.player_id where v.round_id = r.id and v.phase = 2 and v.choice = 'a'),
      'voters_b', (select coalesce(jsonb_agg(pl.pseudo order by pl.pseudo), '[]'::jsonb) from public.cm_votes v join public.cm_players pl on pl.id = v.player_id where v.round_id = r.id and v.phase = 2 and v.choice = 'b')));
  end if;
  if s.step = 'verdict' then res := res || jsonb_build_object('outcome', r.outcome); end if;
  return res;
end $$;

grant execute on function public.cm_join(text, text) to anon, authenticated;
grant execute on function public.cm_vote(text, text) to anon, authenticated;
grant execute on function public.cm_state(text) to anon, authenticated;
revoke all on function public.cm_join(text, text) from public;
revoke all on function public.cm_vote(text, text) from public;
revoke all on function public.cm_state(text) from public;

-- ===== 5) FONCTIONS ADMIN (le droit est vérifié ICI, dans la base) =====
create or replace function public.cm_set_settings(p_adult boolean, p_debate_seconds int)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.cm__require_admin();
  if p_debate_seconds is null or p_debate_seconds not between 0 and 600 then raise exception 'Le minuteur doit être entre 0 (aucun) et 600 secondes.'; end if;
  update public.cm_settings set adult_enabled = coalesce(p_adult, adult_enabled), debate_seconds = p_debate_seconds where id = 1;
end $$;

create or replace function public.cm_regenerate_code() returns text language plpgsql security definer set search_path = public as $$
declare v text;
begin
  perform public.cm__require_admin();
  v := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
  update public.cm_settings set join_code = v where id = 1;
  return v;
end $$;

create or replace function public.cm_kick_player(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.cm__require_admin();
  perform 1 from public.cm_live where id = 1 for update;
  delete from public.cm_players where id = p_id;
  perform public.cm__sync_live();
end $$;

-- Démarre une partie : fixe l'ordre (mélangé ou non) ; option : écarter les questions déjà jouées dans les parties précédentes.
create or replace function public.cm_start_session(p_shuffle boolean default true, p_exclude_played boolean default false)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_order uuid[]; v_excl uuid[] := '{}';
begin
  perform public.cm__require_admin();
  perform 1 from public.cm_live where id = 1 for update;
  if exists (select 1 from public.cm_sessions where status = 'active') then
    raise exception 'Une partie est déjà en cours : réinitialise-la d''abord.';
  end if;
  if p_exclude_played then
    select coalesce(array_agg(distinct question_id), '{}') into v_excl from public.cm_rounds where question_id is not null;
  end if;
  select coalesce(array_agg(q.id order by case when coalesce(p_shuffle, true) then random() end, q.sort_order, q.created_at), '{}')
    into v_order from public.cm_questions q where not (q.id = any (v_excl));
  insert into public.cm_sessions (order_ids, excluded_ids) values (v_order, v_excl) returning id into v_id;
  perform public.cm__sync_live();
  return v_id;
end $$;

-- Réinitialise : archive la partie (l'historique est gardé) ; p_erase = true l'efface aussi.
create or replace function public.cm_reset_session(p_erase boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare s public.cm_sessions;
begin
  perform public.cm__require_admin();
  perform 1 from public.cm_live where id = 1 for update;
  select * into s from public.cm_sessions where status = 'active' for update;
  if found then
    if coalesce(p_erase, false) then
      update public.cm_sessions set current_round_id = null where id = s.id;
      delete from public.cm_sessions where id = s.id;
    else
      update public.cm_sessions set status = 'archived', archived_at = now() where id = s.id;
    end if;
  end if;
  perform public.cm__sync_live();
end $$;

-- Lance la question suivante (ou une question précise). Passe les questions déjà jouées, et les 18+ si le filtre est coupé.
create or replace function public.cm_next_question(p_question_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.cm_sessions; st public.cm_settings; q public.cm_questions; v_round uuid; v_no int;
begin
  perform public.cm__require_admin();
  perform 1 from public.cm_live where id = 1 for update;
  select * into s from public.cm_sessions where status = 'active' for update;
  if not found then raise exception 'Aucune partie en cours : démarre une partie.'; end if;
  if s.step not in ('attente', 'verdict', 'fin') then raise exception 'Termine d''abord la question en cours.'; end if;
  select * into st from public.cm_settings where id = 1;

  if p_question_id is not null then
    select * into q from public.cm_questions where id = p_question_id;
    if not found then raise exception 'Question introuvable.'; end if;
    if q.tag = '18plus' and not st.adult_enabled then raise exception 'Les questions 18+ sont désactivées.'; end if;
    if exists (select 1 from public.cm_rounds where session_id = s.id and question_id = q.id) then
      raise exception 'Cette question a déjà été jouée dans cette partie.';
    end if;
  else
    select * into q from public.cm_questions x
     where (x.tag <> '18plus' or st.adult_enabled)
       and not (x.id = any (s.excluded_ids))
       and not exists (select 1 from public.cm_rounds r where r.session_id = s.id and r.question_id = x.id)
     order by array_position(s.order_ids, x.id) nulls last, x.sort_order, x.created_at limit 1;
    if not found then
      update public.cm_sessions set step = 'fin', current_round_id = null, debate_ends_at = null where id = s.id;
      perform public.cm__sync_live();
      return jsonb_build_object('step', 'fin');
    end if;
  end if;

  select coalesce(max(round_no), 0) + 1 into v_no from public.cm_rounds where session_id = s.id;
  insert into public.cm_rounds (session_id, question_id, round_no, title, option_a, option_b, tag, image_url, image_a_url, image_b_url)
  values (s.id, q.id, v_no, q.title, q.option_a, q.option_b, q.tag, q.image_url, q.image_a_url, q.image_b_url) returning id into v_round;
  update public.cm_sessions set step = 'vote1', current_round_id = v_round, debate_ends_at = null where id = s.id;
  perform public.cm__sync_live();
  return jsonb_build_object('step', 'vote1', 'round_id', v_round, 'round_no', v_no);
end $$;

create or replace function public.cm_close_vote() returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.cm__require_admin();
  perform 1 from public.cm_live where id = 1 for update;
  perform public.cm__close_vote();
end $$;

-- Démarre le débat (minuteur optionnel) : seulement après la révélation.
create or replace function public.cm_start_debate() returns void language plpgsql security definer set search_path = public as $$
declare s public.cm_sessions; v_sec int;
begin
  perform public.cm__require_admin();
  perform 1 from public.cm_live where id = 1 for update;
  select * into s from public.cm_sessions where status = 'active' for update;
  if not found or s.step <> 'revele1' then raise exception 'Le débat se lance après la révélation des résultats.'; end if;
  select debate_seconds into v_sec from public.cm_settings where id = 1;
  update public.cm_sessions set step = 'defense', debate_ends_at = case when v_sec > 0 then now() + make_interval(secs => v_sec) end where id = s.id;
  perform public.cm__sync_live();
end $$;

-- Lance le 2e vote (après la révélation ou le débat).
create or replace function public.cm_start_vote2() returns void language plpgsql security definer set search_path = public as $$
declare s public.cm_sessions;
begin
  perform public.cm__require_admin();
  perform 1 from public.cm_live where id = 1 for update;
  select * into s from public.cm_sessions where status = 'active' for update;
  if not found or s.step not in ('revele1', 'defense') then raise exception 'Le 2e vote se lance après la révélation ou le débat.'; end if;
  update public.cm_sessions set step = 'vote2', debate_ends_at = null where id = s.id;
  perform public.cm__sync_live();
end $$;

create or replace function public.cm_reorder_questions(p_ids uuid[]) returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.cm__require_admin();
  update public.cm_questions q set sort_order = x.n from (select id, ordinality as n from unnest(p_ids) with ordinality as t(id, ordinality)) x where q.id = x.id;
end $$;

-- Import en masse (max 500). Chaque élément : {title, option_a, option_b, tag?, image_url?}. Doublons ignorés, lignes invalides signalées.
create or replace function public.cm_import_questions(p_items jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare it jsonb; i int := 0; v_title text; v_a text; v_b text; v_tag text; v_img text; v_base int; v_n int; v_ins int := 0; v_dup int := 0; v_bad jsonb := '[]'::jsonb; v_reason text;
begin
  perform public.cm__require_admin();
  if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'Format invalide : une liste est attendue.'; end if;
  if jsonb_array_length(p_items) > 500 then raise exception 'Maximum 500 questions par import.'; end if;
  select coalesce(max(sort_order), 0) into v_base from public.cm_questions;
  for it in select * from jsonb_array_elements(p_items) loop
    i := i + 1; v_reason := null;
    v_title := regexp_replace(btrim(coalesce(it ->> 'title', '')), '\s+', ' ', 'g');
    v_a := regexp_replace(btrim(coalesce(it ->> 'option_a', '')), '\s+', ' ', 'g');
    v_b := regexp_replace(btrim(coalesce(it ->> 'option_b', '')), '\s+', ' ', 'g');
    v_tag := case lower(btrim(coalesce(it ->> 'tag', 'tout_public'))) when '18plus' then '18plus' when '18+' then '18plus' when '' then 'tout_public' when 'tout_public' then 'tout_public' when 'tout public' then 'tout_public' else null end;
    v_img := nullif(btrim(coalesce(it ->> 'image_url', '')), '');
    if char_length(v_title) not between 5 and 300 then v_reason := 'Intitulé : 5 à 300 caractères.';
    elsif char_length(v_a) not between 1 and 200 then v_reason := 'Option A : 1 à 200 caractères.';
    elsif char_length(v_b) not between 1 and 200 then v_reason := 'Option B : 1 à 200 caractères.';
    elsif v_tag is null then v_reason := 'Catégorie inconnue (tout_public ou 18plus).';
    elsif v_img is not null and (v_img !~ '^https://' or char_length(v_img) > 600) then v_reason := 'URL d''image invalide (https:// requis).';
    end if;
    if v_reason is not null then
      v_bad := v_bad || jsonb_build_object('index', i, 'reason', v_reason);
      continue;
    end if;
    insert into public.cm_questions (title, option_a, option_b, tag, image_url, sort_order) values (v_title, v_a, v_b, v_tag, v_img, v_base + i)
    on conflict do nothing;
    get diagnostics v_n = row_count;
    if v_n = 1 then v_ins := v_ins + 1; else v_dup := v_dup + 1; end if;
  end loop;
  return jsonb_build_object('inserted', v_ins, 'duplicates', v_dup, 'invalid', v_bad);
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'cm_set_settings(boolean, int)', 'cm_regenerate_code()', 'cm_kick_player(uuid)', 'cm_start_session(boolean, boolean)',
    'cm_reset_session(boolean)', 'cm_next_question(uuid)', 'cm_close_vote()', 'cm_start_debate()', 'cm_start_vote2()',
    'cm_reorder_questions(uuid[])', 'cm_import_questions(jsonb)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- ===== 6) IMAGES : espace public en lecture (rien de secret), modifiable seulement par les admins =====
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cm-images', 'cm-images', true, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = 3145728, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];
drop policy if exists "cm images read" on storage.objects;
create policy "cm images read" on storage.objects for select to anon, authenticated using (bucket_id = 'cm-images');
drop policy if exists "cm images admin write" on storage.objects;
create policy "cm images admin write" on storage.objects for all to authenticated
  using (bucket_id = 'cm-images' and public.has_role(auth.uid(), 'admin'))
  with check (bucket_id = 'cm-images' and public.has_role(auth.uid(), 'admin'));

-- ===== 7) L'ÉVÉNEMENT dans /evenements — aux couleurs de Vioum uniquement (lavande / violet sur fond sombre) =====
insert into public.events (kind, title, description, color_primary, color_secondary, color_background,
                           starts_at, ends_at, registration_enabled, external_path, status)
select 'convaincre', 'Convaincre la majorité',
       'Un jeu de dilemmes pour tout le groupe : vote en secret, découvre qui est dans la majorité, et si tu es dans la minorité, défends ton choix pour convaincre les autres ! Rejoins la partie avec le code de l''animateur et un pseudo.',
       '#8c79d3', '#d8c0fa', '#1a1b1d',
       '2026-12-22T00:00:00+00', '2027-01-31T23:59:59+00', false, '/convaincre-la-majorite', 'publie'
where not exists (select 1 from public.events where kind = 'convaincre');

-- ===== 8) QUESTIONS DE DÉPART (modifiables dans l'admin). Les 18+ ne sont jamais posées tant que le filtre est coupé. =====
insert into public.cm_questions (title, option_a, option_b, tag, sort_order)
select v.title, v.a, v.b, v.tag, v.n
from (values
  (1, 'Tu préfères que tout le monde sache pour qui tu votes ou que tout le monde connaisse ton salaire ?', 'Que tout le monde sache pour qui je vote', 'Que tout le monde connaisse mon salaire', 'tout_public'),
  (2, 'Tu préfères ne plus jamais dormir dans un lit ou ne plus jamais prendre de douche chaude ?', 'Ne plus jamais dormir dans un lit', 'Ne plus jamais prendre de douche chaude', 'tout_public'),
  (3, 'Tu préfères être narcoleptique et t''endormir pendant les meilleurs moments de ta vie ou avoir le syndrome de Gilles de la Tourette avec des propos offensants involontaires ?', 'Être narcoleptique', 'Avoir le syndrome de Gilles de la Tourette', 'tout_public'),
  (4, 'Tu préfères résoudre toutes les guerres du monde mais vivre un cauchemar permanent, ou rester bien au calme chez toi sans intervenir ?', 'Résoudre toutes les guerres mais vivre un cauchemar permanent', 'Rester au calme chez moi sans intervenir', 'tout_public'),
  (5, 'Tu préfères vivre à 40 °C toute l''année ou à 0 °C toute l''année ?', '40 °C toute l''année', '0 °C toute l''année', 'tout_public'),
  (6, 'Tu préfères que quelqu''un meure à chaque fois que tu te masturbes ou être à 1 km à pied des toilettes à chaque envie pressante ?', 'Que quelqu''un meure à chaque fois', 'Être à 1 km à pied des toilettes à chaque envie pressante', '18plus'),
  (7, 'Tu préfères insulter ta mère au téléphone sans pouvoir t''expliquer pendant un mois ou publier accidentellement une photo intime en story publique ?', 'Insulter ma mère au téléphone pendant un mois', 'Publier accidentellement une photo intime en story publique', '18plus'),
  (8, 'Tu préfères dénoncer ton meilleur ami alors qu''il est innocent ou passer 5 ans en prison à sa place alors qu''il est coupable ?', 'Dénoncer mon meilleur ami innocent', 'Passer 5 ans en prison à sa place', 'tout_public'),
  (9, 'Tu préfères avoir un seul rapport sexuel par an avec ton fantasme absolu ou autant que tu veux mais avec des personnes qui t''attirent peu (3/10) ?', 'Un seul rapport par an avec mon fantasme absolu', 'Autant que je veux avec des personnes à 3/10', '18plus'),
  (10, 'Tu préfères sauver un proche ou sauver 100 enfants inconnus ?', 'Sauver un proche', 'Sauver 100 enfants inconnus', 'tout_public'),
  (11, 'Tu préfères gagner un salaire à 6 chiffres en faisant un travail malhonnête ou gagner le SMIC en étant une bonne personne ?', 'Un salaire à 6 chiffres, travail malhonnête', 'Le SMIC en étant une bonne personne', 'tout_public'),
  (12, 'Tu préfères rencontrer l''amour de ta vie mais il/elle a constamment une haleine épouvantable, ou ne jamais rencontrer l''amour de ta vie ?', 'L''amour de ma vie avec une haleine épouvantable', 'Ne jamais rencontrer l''amour de ma vie', 'tout_public'),
  (13, 'Tu préfères gagner 1 million d''euros mais devoir arriver nu au travail une fois par semaine pendant 2 ans, ou renoncer au million ?', 'Le million, mais nu au travail une fois par semaine pendant 2 ans', 'Renoncer au million', 'tout_public'),
  (14, 'Tu préfères être constamment ivre alors que tout le monde autour de toi est sobre ou être constamment sobre alors que tout le monde autour de toi est ivre ?', 'Constamment ivre parmi des gens sobres', 'Constamment sobre parmi des gens ivres', 'tout_public'),
  (15, 'Tu préfères être la personne la plus drôle de ton entourage mais très mauvaise au lit, ou être la personne la plus ennuyeuse mais excellente au lit ?', 'La plus drôle mais très mauvaise au lit', 'La plus ennuyeuse mais excellente au lit', 'tout_public')
) as v(n, title, a, b, tag)
where not exists (select 1 from public.cm_questions);
