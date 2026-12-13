-- LE TIRAGE DU MARCHÉ DE NOËL (événement « marche_noel ») — tables et fonctions préfixées « mdn_ ».
-- À exécuter dans Supabase > SQL Editor, APRÈS 0013. Fais une sauvegarde avant. Sans danger si relancé.
-- Ne modifie ni YOU ARE SANTA (tables santa_*) ni les autres tables : il AJOUTE des objets mdn_*,
-- un type d'événement (contrainte events.kind élargie), une ligne dans « events » et un espace de stockage privé.
--
-- PRINCIPE
--  * Les participants n'ont pas de compte : nom complet + code personnel (4 à 6 chiffres), comme YOU ARE SANTA.
--  * Chaque inscrit prépare 3 indices sur lui-même : 1 = description + classe, 2 = nom complet, 3 = photo.
--  * L'admin lance UN tirage (un seul grand cycle : chacun donne à la personne suivante, le dernier à la première).
--  * L'admin débloque ensuite les indices dans l'ordre 1 → 2 → 3, pour tous les joueurs d'un coup.
--  * Les tables ne sont lisibles que par les admins ; les joueurs passent par des fonctions SECURITY DEFINER.
--    Les indices verrouillés ne sont JAMAIS renvoyés par le serveur.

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
  alter table public.events add constraint events_kind_check check (kind in ('standard', 'santa', 'marche_noel'));
end $$;

-- ===== 1) TABLES =====
create table if not exists public.mdn_settings (
  id smallint primary key default 1 check (id = 1),                -- une seule ligne
  registration_opens_at timestamptz not null default now(),
  registration_closes_at timestamptz not null,
  draw_done_at timestamptz,
  hints_unlocked smallint not null default 0 check (hints_unlocked between 0 and 3),
  hint1_unlocked_at timestamptz,
  hint2_unlocked_at timestamptz,
  hint3_unlocked_at timestamptz,
  constraint mdn_dates_ok check (registration_closes_at > registration_opens_at),
  constraint mdn_hints_need_draw check (hints_unlocked = 0 or draw_done_at is not null),
  constraint mdn_hints_consistent check (
    (hints_unlocked >= 1) = (hint1_unlocked_at is not null)
    and (hints_unlocked >= 2) = (hint2_unlocked_at is not null)
    and (hints_unlocked >= 3) = (hint3_unlocked_at is not null)
  )
);
-- Inscriptions ouvertes maintenant, closes le mercredi 16 décembre 2026 à 22h00 (Lomé = UTC+0).
insert into public.mdn_settings (id, registration_opens_at, registration_closes_at)
values (1, now(), '2026-12-16T22:00:00Z')
on conflict (id) do nothing;

create table if not exists public.mdn_participants (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (char_length(btrim(full_name)) between 2 and 80),
  class_name text not null check (char_length(btrim(class_name)) between 2 and 40),
  description text not null check (char_length(btrim(description)) between 10 and 200),
  photo_path text,
  photo_consent boolean not null check (photo_consent = true),
  pin_hash text not null,
  token_hash text,
  failed_attempts int not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now(),
  constraint mdn_photo_path_ok check (photo_path is null or photo_path = 'participants/' || id::text || '.jpg')
);
create unique index if not exists mdn_participants_name_uq on public.mdn_participants (lower(full_name));
create index if not exists mdn_participants_token_idx on public.mdn_participants (token_hash);

create table if not exists public.mdn_assignments (
  id uuid primary key default gen_random_uuid(),
  giver_id uuid not null unique references public.mdn_participants(id) on delete cascade,
  receiver_id uuid not null unique references public.mdn_participants(id) on delete cascade,
  constraint mdn_no_self check (giver_id <> receiver_id)
);

-- ===== 2) SÉCURITÉ (RLS) : seuls les admins lisent ; les écritures passent par les fonctions ci-dessous =====
alter table public.mdn_settings enable row level security;
alter table public.mdn_participants enable row level security;
alter table public.mdn_assignments enable row level security;

drop policy if exists "mdn admin all" on public.mdn_settings;
create policy "mdn admin all" on public.mdn_settings for all to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));
drop policy if exists "mdn admin all" on public.mdn_participants;
create policy "mdn admin all" on public.mdn_participants for all to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));
drop policy if exists "mdn admin all" on public.mdn_assignments;
create policy "mdn admin all" on public.mdn_assignments for all to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));

-- Aucun accès direct pour anon. Pour les admins : lecture seulement (jamais pin_hash / token_hash) ;
-- toute modification passe par une fonction qui vérifie les règles (tirage unique, ordre des indices…).
revoke all on public.mdn_settings, public.mdn_participants, public.mdn_assignments from public, anon, authenticated;
grant select on public.mdn_settings, public.mdn_assignments to authenticated;
grant select (id, full_name, class_name, description, photo_path, photo_consent, created_at) on public.mdn_participants to authenticated;
grant all on public.mdn_settings, public.mdn_participants, public.mdn_assignments to service_role;

-- ===== 3) OUTILS INTERNES (jamais appelables depuis le navigateur) =====
-- Minuscules, sans accents (œ → oe, æ → ae, ß → ss) : sert à comparer noms et descriptions.
create or replace function public.mdn_norm(t text)
returns text language sql immutable set search_path = public as $$
  select translate(
    replace(replace(replace(lower(coalesce(t, '')), 'œ', 'oe'), 'æ', 'ae'), 'ß', 'ss'),
    'àáâãäåāăąçćĉċčďđèéêëēĕėęěĝğġģĥħìíîïĩīĭįĵķĺļľłñńņňòóôõöøōŏőŕŗřśŝşšţťŧùúûüũūŭůűųŵýÿŷźżž',
    'aaaaaaaaacccccddeeeeeeeeegggghhiiiiiiiijkllllnnnnooooooooorrrsssstttuuuuuuuuuuwyyyzzz')
$$;

-- Renvoie le premier mot (3 lettres ou plus) du nom qui apparaît dans la description, sinon null.
create or replace function public.mdn_name_in_description(p_name text, p_desc text)
returns text language sql immutable set search_path = public as $$
  select w from regexp_split_to_table(public.mdn_norm(p_name), '[^a-z]+') as w
   where length(w) >= 3 and w = any (regexp_split_to_array(public.mdn_norm(p_desc), '[^a-z]+'))
   limit 1
$$;

create or replace function public.mdn_phase()
returns text language sql stable security definer set search_path = public as $$
  select case when s.draw_done_at is not null then 'tirage_fait'
              when now() >= s.registration_opens_at and now() < s.registration_closes_at then 'ouvert'
              else 'ferme' end
    from public.mdn_settings s where s.id = 1
$$;

create or replace function public.mdn_participant_from_token(p_token text)
returns public.mdn_participants language plpgsql security definer set search_path = public, extensions as $$
declare p public.mdn_participants;
begin
  if p_token is null or length(p_token) < 20 then raise exception 'Session expirée. Reconnecte-toi.'; end if;
  select * into p from public.mdn_participants where token_hash = encode(digest(p_token, 'sha256'), 'hex');
  if not found then raise exception 'Session expirée. Reconnecte-toi.'; end if;
  return p;
end; $$;

revoke all on function public.mdn_norm(text) from public, anon, authenticated;
revoke all on function public.mdn_name_in_description(text, text) from public, anon, authenticated;
revoke all on function public.mdn_phase() from public, anon, authenticated;
revoke all on function public.mdn_participant_from_token(text) from public, anon, authenticated;

-- ===== 4) FONCTIONS POUR LES JOUEURS (appelables sans compte) =====
create or replace function public.mdn_public_status()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'phase', public.mdn_phase(),
    'closes_at', s.registration_closes_at,
    'count', (select count(*) from public.mdn_participants),
    'now', now())
  from public.mdn_settings s where s.id = 1
$$;

create or replace function public.mdn_register(p_name text, p_class text, p_description text, p_pin text, p_consent boolean)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_name text; v_class text; v_desc text; v_bad text; v_token text; p public.mdn_participants;
begin
  v_name  := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
  v_class := regexp_replace(btrim(coalesce(p_class, '')), '\s+', ' ', 'g');
  v_desc  := regexp_replace(btrim(coalesce(p_description, '')), '\s+', ' ', 'g');

  perform 1 from public.mdn_settings where id = 1 for share;   -- ne se croise pas avec le tirage
  if public.mdn_phase() <> 'ouvert' then raise exception 'Les inscriptions ne sont pas ouvertes.'; end if;

  if char_length(v_name) not between 2 and 80 then raise exception 'Ton nom complet doit contenir entre 2 et 80 caractères.'; end if;
  if char_length(v_class) not between 2 and 40 then raise exception 'Ta classe doit contenir entre 2 et 40 caractères.'; end if;
  if char_length(v_desc) not between 10 and 200 then raise exception 'Ta description doit contenir entre 10 et 200 caractères.'; end if;
  if p_pin is null or p_pin !~ '^[0-9]{4,6}$' then raise exception 'Ton code personnel doit contenir 4 à 6 chiffres.'; end if;
  if p_consent is distinct from true then raise exception 'Tu dois accepter que ta photo soit montrée à la personne qui te tire au sort.'; end if;

  v_bad := public.mdn_name_in_description(v_name, v_desc);
  if v_bad is not null then
    raise exception 'Ta description contient ton nom (« % »). Décris-toi sans écrire ton nom.', v_bad;
  end if;

  v_token := encode(gen_random_bytes(24), 'hex');
  begin
    insert into public.mdn_participants (full_name, class_name, description, photo_consent, pin_hash, token_hash)
    values (v_name, v_class, v_desc, true, crypt(p_pin, gen_salt('bf')), encode(digest(v_token, 'sha256'), 'hex'))
    returning * into p;
  exception when unique_violation then
    raise exception 'Ce nom est déjà inscrit. Si c''est toi, connecte-toi avec ton code personnel.';
  end;
  return jsonb_build_object('token', v_token, 'full_name', p.full_name, 'class_name', p.class_name);
end; $$;

-- Connexion. Les erreurs de saisie sont RENVOYÉES (pas levées) pour que le compteur d'essais soit bien enregistré.
-- 5 essais ratés = blocage de 15 minutes.
create or replace function public.mdn_login(p_name text, p_pin text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare p public.mdn_participants; v_name text; v_fail int; v_until timestamptz; v_token text;
begin
  v_name := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
  if p_pin is null or p_pin !~ '^[0-9]{4,6}$' then return jsonb_build_object('ok', false, 'error', 'pin_format'); end if;
  select * into p from public.mdn_participants where lower(full_name) = lower(v_name) for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'introuvable'); end if;

  if p.locked_until is not null and p.locked_until > now() then
    return jsonb_build_object('ok', false, 'error', 'verrouille', 'until', p.locked_until);
  end if;
  if p.locked_until is not null then   -- le blocage est terminé : on repart de zéro
    p.failed_attempts := 0;
    update public.mdn_participants set failed_attempts = 0, locked_until = null where id = p.id;
  end if;

  if crypt(p_pin, p.pin_hash) <> p.pin_hash then
    v_fail := p.failed_attempts + 1;
    v_until := case when v_fail >= 5 then now() + interval '15 minutes' else null end;
    update public.mdn_participants set failed_attempts = v_fail, locked_until = v_until where id = p.id;
    return jsonb_build_object('ok', false, 'error', 'pin', 'remaining', greatest(5 - v_fail, 0), 'until', v_until);
  end if;

  v_token := encode(gen_random_bytes(24), 'hex');
  update public.mdn_participants
     set failed_attempts = 0, locked_until = null, token_hash = encode(digest(v_token, 'sha256'), 'hex')
   where id = p.id;
  return jsonb_build_object('ok', true, 'token', v_token, 'full_name', p.full_name, 'class_name', p.class_name);
end; $$;

-- Ma fiche (jamais celle d'un autre).
create or replace function public.mdn_get_me(p_token text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare p public.mdn_participants; s public.mdn_settings;
begin
  p := public.mdn_participant_from_token(p_token);
  select * into s from public.mdn_settings where id = 1;
  return jsonb_build_object(
    'full_name', p.full_name, 'class_name', p.class_name, 'description', p.description,
    'has_photo', p.photo_path is not null, 'photo_consent', p.photo_consent, 'created_at', p.created_at,
    'phase', public.mdn_phase(), 'closes_at', s.registration_closes_at, 'hints_unlocked', s.hints_unlocked,
    'in_draw', exists (select 1 from public.mdn_assignments a where a.giver_id = p.id),
    'now', now());
end; $$;

create or replace function public.mdn_update_me(p_token text, p_class text, p_description text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare p public.mdn_participants; v_class text; v_desc text; v_bad text;
begin
  p := public.mdn_participant_from_token(p_token);
  perform 1 from public.mdn_settings where id = 1 for share;
  if public.mdn_phase() <> 'ouvert' then raise exception 'Les inscriptions sont terminées : tu ne peux plus modifier tes indices.'; end if;
  v_class := regexp_replace(btrim(coalesce(p_class, '')), '\s+', ' ', 'g');
  v_desc  := regexp_replace(btrim(coalesce(p_description, '')), '\s+', ' ', 'g');
  if char_length(v_class) not between 2 and 40 then raise exception 'Ta classe doit contenir entre 2 et 40 caractères.'; end if;
  if char_length(v_desc) not between 10 and 200 then raise exception 'Ta description doit contenir entre 10 et 200 caractères.'; end if;
  v_bad := public.mdn_name_in_description(p.full_name, v_desc);
  if v_bad is not null then
    raise exception 'Ta description contient ton nom (« % »). Décris-toi sans écrire ton nom.', v_bad;
  end if;
  update public.mdn_participants set class_name = v_class, description = v_desc where id = p.id;
  return public.mdn_get_me(p_token);
end; $$;

-- Annulation : réservée au serveur (service_role) car elle doit aussi effacer la photo du stockage.
-- Le navigateur passe par la fonction serveur « cancelMdnRegistration ».
create or replace function public.mdn_cancel(p_token text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare p public.mdn_participants;
begin
  p := public.mdn_participant_from_token(p_token);
  perform 1 from public.mdn_settings where id = 1 for share;
  if public.mdn_phase() <> 'ouvert' then raise exception 'Les inscriptions sont terminées : tu ne peux plus annuler.'; end if;
  delete from public.mdn_participants where id = p.id;
  return jsonb_build_object('photo_path', p.photo_path);
end; $$;

-- Mon tirage : UNIQUEMENT les indices déjà débloqués. Les indices verrouillés ne figurent jamais dans la réponse.
-- L'indice 3 (photo) n'est jamais renvoyé ici : il passe par un lien signé (fonction serveur).
create or replace function public.mdn_my_target(p_token text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare p public.mdn_participants; s public.mdn_settings; t public.mdn_participants; v_rid uuid; r jsonb;
begin
  p := public.mdn_participant_from_token(p_token);
  select * into s from public.mdn_settings where id = 1;
  if s.draw_done_at is null then
    return jsonb_build_object('draw_done', false, 'assigned', false, 'hints_unlocked', 0, 'now', now());
  end if;
  select a.receiver_id into v_rid from public.mdn_assignments a where a.giver_id = p.id;
  if not found then
    return jsonb_build_object('draw_done', true, 'assigned', false, 'hints_unlocked', s.hints_unlocked, 'now', now());
  end if;
  select * into t from public.mdn_participants where id = v_rid;
  r := jsonb_build_object(
    'draw_done', true, 'assigned', true, 'hints_unlocked', s.hints_unlocked,
    'hint1_unlocked_at', case when s.hints_unlocked >= 1 then s.hint1_unlocked_at end,
    'hint2_unlocked_at', case when s.hints_unlocked >= 2 then s.hint2_unlocked_at end,
    'hint3_unlocked_at', case when s.hints_unlocked >= 3 then s.hint3_unlocked_at end,
    'now', now());
  if s.hints_unlocked >= 1 then
    r := r || jsonb_build_object('hint1', jsonb_build_object('description', t.description, 'class_name', t.class_name));
  end if;
  if s.hints_unlocked >= 2 then
    r := r || jsonb_build_object('hint2', jsonb_build_object('full_name', t.full_name));
  end if;
  return r;
end; $$;

grant execute on function public.mdn_public_status() to anon, authenticated;
grant execute on function public.mdn_register(text, text, text, text, boolean) to anon, authenticated;
grant execute on function public.mdn_login(text, text) to anon, authenticated;
grant execute on function public.mdn_get_me(text) to anon, authenticated;
grant execute on function public.mdn_update_me(text, text, text) to anon, authenticated;
grant execute on function public.mdn_my_target(text) to anon, authenticated;
revoke all on function public.mdn_public_status() from public;
revoke all on function public.mdn_register(text, text, text, text, boolean) from public;
revoke all on function public.mdn_login(text, text) from public;
revoke all on function public.mdn_get_me(text) from public;
revoke all on function public.mdn_update_me(text, text, text) from public;
revoke all on function public.mdn_my_target(text) from public;
revoke all on function public.mdn_cancel(text) from public, anon, authenticated;
grant execute on function public.mdn_cancel(text) to service_role;

-- ===== 5) FONCTIONS RÉSERVÉES AU SERVEUR (photos) — appelées par les fonctions serveur, jamais par le navigateur =====
create or replace function public.mdn_prepare_photo(p_token text)
returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare p public.mdn_participants;
begin
  p := public.mdn_participant_from_token(p_token);
  perform 1 from public.mdn_settings where id = 1 for share;
  if public.mdn_phase() <> 'ouvert' then raise exception 'Les inscriptions sont terminées : tu ne peux plus changer ta photo.'; end if;
  return p.id;
end; $$;

create or replace function public.mdn_confirm_photo(p_token text, p_path text)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare p public.mdn_participants;
begin
  p := public.mdn_participant_from_token(p_token);
  perform 1 from public.mdn_settings where id = 1 for share;
  if public.mdn_phase() <> 'ouvert' then raise exception 'Les inscriptions sont terminées : tu ne peux plus changer ta photo.'; end if;
  if p_path is distinct from 'participants/' || p.id::text || '.jpg' then raise exception 'Chemin de photo invalide.'; end if;
  update public.mdn_participants set photo_path = p_path where id = p.id;
end; $$;

-- Chemin de la photo à montrer : 'own' = la mienne ; 'target' = celle de MA personne, seulement si l'indice 3 est débloqué.
create or replace function public.mdn_photo_path_for(p_token text, p_which text)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare p public.mdn_participants; s public.mdn_settings; v_path text;
begin
  p := public.mdn_participant_from_token(p_token);
  if p_which = 'own' then
    return p.photo_path;
  elsif p_which = 'target' then
    select * into s from public.mdn_settings where id = 1;
    if s.draw_done_at is null or s.hints_unlocked < 3 then raise exception 'Cet indice n''est pas encore débloqué.'; end if;
    select t.photo_path into v_path from public.mdn_assignments a join public.mdn_participants t on t.id = a.receiver_id
     where a.giver_id = p.id;
    if v_path is null then raise exception 'Aucune photo disponible.'; end if;
    return v_path;
  end if;
  raise exception 'Demande invalide.';
end; $$;

revoke all on function public.mdn_prepare_photo(text) from public, anon, authenticated;
revoke all on function public.mdn_confirm_photo(text, text) from public, anon, authenticated;
revoke all on function public.mdn_photo_path_for(text, text) from public, anon, authenticated;
grant execute on function public.mdn_prepare_photo(text) to service_role;
grant execute on function public.mdn_confirm_photo(text, text) to service_role;
grant execute on function public.mdn_photo_path_for(text, text) to service_role;

-- ===== 6) FONCTIONS ADMIN (le droit est vérifié ICI, dans la base) =====
create or replace function public.mdn_set_closing_date(p_closes timestamptz)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'Réservé aux administrateurs.'; end if;
  perform 1 from public.mdn_settings where id = 1 for update;
  if exists (select 1 from public.mdn_settings where id = 1 and draw_done_at is not null) then
    raise exception 'Le tirage est fait : la date de clôture ne peut plus changer.';
  end if;
  if p_closes is null or p_closes <= (select registration_opens_at from public.mdn_settings where id = 1) then
    raise exception 'La clôture doit être après l''ouverture des inscriptions.';
  end if;
  update public.mdn_settings set registration_closes_at = p_closes where id = 1;
end; $$;

-- Supprime un inscrit (avant le tirage seulement) et renvoie le chemin de sa photo à effacer du stockage.
create or replace function public.mdn_admin_delete_participant(p_id uuid)
returns text language plpgsql security definer set search_path = public as $$
declare v_path text;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'Réservé aux administrateurs.'; end if;
  perform 1 from public.mdn_settings where id = 1 for update;
  if exists (select 1 from public.mdn_settings where id = 1 and draw_done_at is not null) then
    raise exception 'Le tirage est fait : on ne peut plus supprimer d''inscrit.';
  end if;
  delete from public.mdn_participants where id = p_id returning photo_path into v_path;
  if not found then raise exception 'Inscrit introuvable.'; end if;
  return v_path;
end; $$;

-- LE TIRAGE : une seule fois, un seul cycle. Renvoie le nombre de joueurs tirés.
create or replace function public.mdn_run_draw()
returns int language plpgsql security definer set search_path = public as $$
declare s public.mdn_settings; v_ids uuid[]; n int;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'Réservé aux administrateurs.'; end if;
  perform pg_advisory_xact_lock(hashtext('mdn_draw'));
  select * into s from public.mdn_settings where id = 1 for update;
  if s.draw_done_at is not null then raise exception 'Le tirage a déjà été fait.'; end if;

  select coalesce(array_agg(x.id), '{}') into v_ids
    from (select id from public.mdn_participants where photo_path is not null order by random()) x;
  n := coalesce(array_length(v_ids, 1), 0);
  if n < 3 then raise exception 'Il faut au moins 3 inscrits complets (photo présente) : il y en a % pour l''instant.', n; end if;

  -- cycle : le k-ième offre au (k+1)-ième, le dernier au premier
  insert into public.mdn_assignments (giver_id, receiver_id)
    select v_ids[k], v_ids[(k % n) + 1] from generate_series(1, n) k;

  update public.mdn_settings
     set draw_done_at = now(), registration_closes_at = least(registration_closes_at, now())
   where id = 1;
  return n;
end; $$;

create or replace function public.mdn_unlock_next_hint()
returns int language plpgsql security definer set search_path = public as $$
declare s public.mdn_settings; v_new int;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'Réservé aux administrateurs.'; end if;
  select * into s from public.mdn_settings where id = 1 for update;
  if s.draw_done_at is null then raise exception 'Lance d''abord le tirage.'; end if;
  if s.hints_unlocked >= 3 then raise exception 'Les 3 indices sont déjà débloqués.'; end if;
  v_new := s.hints_unlocked + 1;
  update public.mdn_settings set
    hints_unlocked = v_new,
    hint1_unlocked_at = case when v_new = 1 then now() else hint1_unlocked_at end,
    hint2_unlocked_at = case when v_new = 2 then now() else hint2_unlocked_at end,
    hint3_unlocked_at = case when v_new = 3 then now() else hint3_unlocked_at end
  where id = 1;
  return v_new;
end; $$;

create or replace function public.mdn_relock_last_hint()
returns int language plpgsql security definer set search_path = public as $$
declare s public.mdn_settings; v_new int;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'Réservé aux administrateurs.'; end if;
  select * into s from public.mdn_settings where id = 1 for update;
  if s.hints_unlocked <= 0 then raise exception 'Aucun indice à reverrouiller.'; end if;
  v_new := s.hints_unlocked - 1;
  update public.mdn_settings set
    hints_unlocked = v_new,
    hint1_unlocked_at = case when s.hints_unlocked = 1 then null else hint1_unlocked_at end,
    hint2_unlocked_at = case when s.hints_unlocked = 2 then null else hint2_unlocked_at end,
    hint3_unlocked_at = case when s.hints_unlocked = 3 then null else hint3_unlocked_at end
  where id = 1;
  return v_new;
end; $$;

-- Supprime TOUTES les données de l'événement (inscrits, tirage, indices) et remet les réglages à zéro.
-- Les photos du stockage sont effacées ensuite par la page admin. La date de clôture est conservée.
create or replace function public.mdn_delete_all_data()
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'Réservé aux administrateurs.'; end if;
  perform 1 from public.mdn_settings where id = 1 for update;
  delete from public.mdn_assignments where true;
  delete from public.mdn_participants where true;
  update public.mdn_settings set draw_done_at = null, hints_unlocked = 0,
         hint1_unlocked_at = null, hint2_unlocked_at = null, hint3_unlocked_at = null
   where id = 1;
end; $$;

do $$
declare f text;
begin
  foreach f in array array[
    'mdn_set_closing_date(timestamptz)', 'mdn_admin_delete_participant(uuid)', 'mdn_run_draw()',
    'mdn_unlock_next_hint()', 'mdn_relock_last_hint()', 'mdn_delete_all_data()'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- ===== 7) PHOTOS : espace de stockage PRIVÉ (pas de lecture publique) =====
-- Les joueurs n'ont aucun accès direct : l'envoi et les liens signés passent par des fonctions serveur.
-- Les admins peuvent lire (liens signés de courte durée) et supprimer.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('mdn-photos', 'mdn-photos', false, 1572864, array['image/jpeg'])
on conflict (id) do update
  set public = false, file_size_limit = 1572864, allowed_mime_types = array['image/jpeg'];

drop policy if exists "mdn photos admin read" on storage.objects;
create policy "mdn photos admin read" on storage.objects for select to authenticated
  using (bucket_id = 'mdn-photos' and public.has_role(auth.uid(), 'admin'));
drop policy if exists "mdn photos admin delete" on storage.objects;
create policy "mdn photos admin delete" on storage.objects for delete to authenticated
  using (bucket_id = 'mdn-photos' and public.has_role(auth.uid(), 'admin'));

-- ===== 8) L'ÉVÉNEMENT dans /evenements (YOU ARE SANTA n'est pas touché) =====
insert into public.events (kind, title, description, color_primary, color_secondary, color_background,
                           starts_at, ends_at, registration_enabled, external_path, status)
select 'marche_noel', 'Le tirage du Marché de Noël',
       'Inscris-toi avec ton nom complet et un code personnel, prépare tes 3 indices (ta description, ton nom, ta photo) : après le tirage, tu devras retrouver ta personne mystère grâce à ses indices, débloqués un à un par l''organisateur.',
       '#2d6a1f', '#d8c0fa', '#8a0f14',
       '2026-12-13T00:00:00+00', '2026-12-25T23:59:59+00', false, '/marche-de-noel', 'publie'
where not exists (select 1 from public.events where kind = 'marche_noel');
