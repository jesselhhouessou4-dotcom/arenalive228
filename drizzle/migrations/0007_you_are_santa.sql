-- YOU ARE SANTA (Vioum) — module « Père Noël secret » par classe.
-- À exécuter dans Supabase > SQL Editor APRÈS 0006_security_hardening.sql (comme les migrations précédentes).
-- Sans risque pour le reste du site : il ne fait qu'AJOUTER des tables et des fonctions préfixées « santa_ ».
--
-- PRINCIPE
--  * L'admin crée les classes (max 70 élèves) et colle la liste des noms.
--  * Chaque classe a un « code de classe » à partager dans son groupe. Un élève choisit son nom,
--    entre le code de classe, puis crée son code personnel (4 à 6 chiffres). Il n'a pas de compte e-mail.
--  * Les tours (lundi / mercredi / vendredi + Noël) sont créés une fois pour tout le monde.
--  * Pour chaque tour, la base calcule À L'AVANCE qui offre à qui : chacun donne à une personne et
--    reçoit d'une personne, jamais soi-même, et JAMAIS la même personne deux fois (garanti par la base).
--  * Le soir du tour, l'élève ne fait que RÉVÉLER son tirage. Personne ne peut lire les tirages des autres.

create extension if not exists pgcrypto with schema extensions;

-- ===== TABLES =====
create table if not exists public.santa_classes (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 2 and 60),
  join_code text not null default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
  created_at timestamptz not null default now()
);
create unique index if not exists santa_classes_name_uq on public.santa_classes (lower(btrim(name)));

create table if not exists public.santa_students (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.santa_classes(id) on delete cascade,
  full_name text not null check (length(btrim(full_name)) between 2 and 80),
  active boolean not null default true,          -- false = ne joue pas (absent, abandon…) : exclu des prochains tours
  pin_hash text,                                  -- null = nom pas encore réclamé
  token_hash text,                                -- session de l'appareil connecté (hachée)
  claimed_at timestamptz,
  failed_attempts int not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists santa_students_class_name_uq on public.santa_students (class_id, lower(btrim(full_name)));
create index if not exists santa_students_token_idx on public.santa_students (token_hash);

create table if not exists public.santa_rounds (
  id uuid primary key default gen_random_uuid(),
  label text not null,
  kind text not null default 'semaine' check (kind in ('semaine', 'noel')),
  opens_at timestamptz not null,                  -- le tirage peut être révélé à partir de cet instant
  gift_on date,                                   -- jour de remise prévu (affichage)
  budget_fcfa int check (budget_fcfa is null or budget_fcfa > 0),  -- 500 ; null = budget libre (Noël)
  created_at timestamptz not null default now()
);

create table if not exists public.santa_assignments (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references public.santa_rounds(id) on delete cascade,
  giver_id uuid not null references public.santa_students(id) on delete cascade,
  recipient_id uuid not null references public.santa_students(id) on delete cascade,
  drawn_at timestamptz,
  constraint santa_no_self check (giver_id <> recipient_id),
  constraint santa_one_per_giver unique (round_id, giver_id),
  constraint santa_one_per_recipient unique (round_id, recipient_id),
  constraint santa_never_twice unique (giver_id, recipient_id)   -- « jamais la même personne deux fois »
);
create index if not exists santa_assignments_giver_idx on public.santa_assignments (giver_id);

-- ===== LIMITE DE 70 ÉLÈVES PAR CLASSE + MÊME CLASSE POUR DONNEUR/RECEVEUR =====
create or replace function public.santa_check_class_size()
returns trigger language plpgsql as $$
begin
  perform pg_advisory_xact_lock(hashtext('santa_class_' || new.class_id::text));
  if (select count(*) from public.santa_students where class_id = new.class_id) >= 70 then
    raise exception 'Une classe ne peut pas dépasser 70 étudiants.';
  end if;
  return new;
end; $$;
drop trigger if exists santa_class_size_trg on public.santa_students;
create trigger santa_class_size_trg before insert on public.santa_students
  for each row execute function public.santa_check_class_size();

create or replace function public.santa_check_same_class()
returns trigger language plpgsql as $$
begin
  if (select class_id from public.santa_students where id = new.giver_id)
     is distinct from (select class_id from public.santa_students where id = new.recipient_id) then
    raise exception 'Le donneur et le receveur doivent être dans la même classe.';
  end if;
  return new;
end; $$;
drop trigger if exists santa_same_class_trg on public.santa_assignments;
create trigger santa_same_class_trg before insert or update on public.santa_assignments
  for each row execute function public.santa_check_same_class();

-- ===== SÉCURITÉ (RLS) : seuls les admins touchent aux tables ; les élèves passent par les fonctions =====
alter table public.santa_classes enable row level security;
alter table public.santa_students enable row level security;
alter table public.santa_rounds enable row level security;
alter table public.santa_assignments enable row level security;

drop policy if exists "santa admin all" on public.santa_classes;
create policy "santa admin all" on public.santa_classes for all to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));
drop policy if exists "santa admin all" on public.santa_students;
create policy "santa admin all" on public.santa_students for all to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));
drop policy if exists "santa admin all" on public.santa_assignments;
create policy "santa admin all" on public.santa_assignments for all to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));
drop policy if exists "santa admin all" on public.santa_rounds;
create policy "santa admin all" on public.santa_rounds for all to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));
-- Le calendrier des tours est public (aucun secret).
drop policy if exists "santa public read rounds" on public.santa_rounds;
create policy "santa public read rounds" on public.santa_rounds for select to anon, authenticated using (true);

revoke all on public.santa_classes, public.santa_students, public.santa_assignments from anon;
revoke insert, update, delete on public.santa_rounds from anon;

-- ===== OUTILS INTERNES =====
create or replace function public.santa_student_from_token(p_token text)
returns public.santa_students language plpgsql security definer set search_path = public, extensions as $$
declare s public.santa_students;
begin
  if p_token is null or length(p_token) < 20 then raise exception 'Session expirée. Reconnecte-toi.'; end if;
  select * into s from public.santa_students
   where token_hash = encode(digest(p_token, 'sha256'), 'hex') and active;
  if not found then raise exception 'Session expirée. Reconnecte-toi.'; end if;
  return s;
end; $$;
revoke all on function public.santa_student_from_token(text) from public, anon, authenticated;

-- ===== FONCTIONS POUR LES ÉLÈVES (appelables sans compte) =====
create or replace function public.santa_classes_public()
returns table (id uuid, name text) language sql security definer set search_path = public as $$
  select c.id, c.name from public.santa_classes c order by c.name;
$$;

create or replace function public.santa_roster(p_class_id uuid, p_class_code text)
returns table (id uuid, full_name text, claimed boolean) language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.santa_classes c where c.id = p_class_id and c.join_code = upper(btrim(coalesce(p_class_code, '')))) then
    raise exception 'Code de classe incorrect.';
  end if;
  return query select s.id, s.full_name, (s.pin_hash is not null) from public.santa_students s
    where s.class_id = p_class_id and s.active order by s.full_name;
end; $$;

-- Connexion. Les erreurs de saisie sont RENVOYÉES (pas levées) pour que le compteur d'essais soit bien enregistré.
create or replace function public.santa_login(p_class_id uuid, p_student_id uuid, p_pin text, p_class_code text default null)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare s public.santa_students; c public.santa_classes; v_token text; v_left int;
begin
  if p_pin is null or p_pin !~ '^[0-9]{4,6}$' then
    return jsonb_build_object('ok', false, 'error', 'pin_format');
  end if;
  select * into s from public.santa_students where id = p_student_id and class_id = p_class_id and active for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'introuvable'); end if;
  select * into c from public.santa_classes where id = p_class_id;
  if s.locked_until is not null and s.locked_until > now() then
    return jsonb_build_object('ok', false, 'error', 'verrouille', 'until', s.locked_until);
  end if;

  if s.pin_hash is null then
    -- première connexion : il faut le code de classe, puis on enregistre le code personnel
    if upper(btrim(coalesce(p_class_code, ''))) <> c.join_code then
      return jsonb_build_object('ok', false, 'error', 'code_classe');
    end if;
    update public.santa_students set pin_hash = crypt(p_pin, gen_salt('bf')), claimed_at = now(), failed_attempts = 0, locked_until = null
     where id = s.id;
  elsif crypt(p_pin, s.pin_hash) <> s.pin_hash then
    v_left := 5 - (s.failed_attempts + 1);
    update public.santa_students set failed_attempts = failed_attempts + 1,
           locked_until = case when failed_attempts + 1 >= 5 then now() + interval '10 minutes' else null end
     where id = s.id;
    return jsonb_build_object('ok', false, 'error', 'pin', 'remaining', greatest(v_left, 0));
  else
    update public.santa_students set failed_attempts = 0, locked_until = null where id = s.id;
  end if;

  v_token := encode(gen_random_bytes(24), 'hex');
  update public.santa_students set token_hash = encode(digest(v_token, 'sha256'), 'hex') where id = s.id;
  return jsonb_build_object('ok', true, 'token', v_token, 'student_id', s.id, 'full_name', s.full_name,
                            'class_id', c.id, 'class_name', c.name, 'first_login', s.pin_hash is null);
end; $$;

-- Tableau de bord de l'élève : ses tours, et le nom de son receveur UNIQUEMENT s'il l'a déjà révélé.
create or replace function public.santa_me(p_token text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare s public.santa_students; v_class text; v_rounds jsonb;
begin
  s := public.santa_student_from_token(p_token);
  select name into v_class from public.santa_classes where id = s.class_id;
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', r.id, 'label', r.label, 'kind', r.kind, 'opens_at', r.opens_at, 'gift_on', r.gift_on, 'budget_fcfa', r.budget_fcfa,
      'state', case when a.id is null then (case when r.opens_at > now() then 'a_venir' else 'pas_pret' end)
                    when a.drawn_at is not null then 'tire'
                    when r.opens_at > now() then 'a_venir' else 'ouvert' end,
      'recipient', case when a.drawn_at is not null then rs.full_name end
    ) order by r.opens_at), '[]'::jsonb)
    into v_rounds
    from public.santa_rounds r
    left join public.santa_assignments a on a.round_id = r.id and a.giver_id = s.id
    left join public.santa_students rs on rs.id = a.recipient_id;
  return jsonb_build_object('student', jsonb_build_object('id', s.id, 'full_name', s.full_name, 'class_name', v_class),
                            'rounds', v_rounds, 'now', now());
end; $$;

-- Révélation : possible seulement quand le tour est ouvert ; idempotente (on revoit toujours le même nom).
create or replace function public.santa_reveal(p_token text, p_round_id uuid)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare s public.santa_students; r public.santa_rounds; a public.santa_assignments; v_name text;
begin
  s := public.santa_student_from_token(p_token);
  select * into r from public.santa_rounds where id = p_round_id;
  if not found then raise exception 'Tour introuvable.'; end if;
  if r.opens_at > now() then raise exception 'Ce tirage n''est pas encore ouvert.'; end if;
  select * into a from public.santa_assignments where round_id = r.id and giver_id = s.id for update;
  if not found then raise exception 'Ton tirage n''est pas encore prêt. Préviens ton admin.'; end if;
  if a.drawn_at is null then update public.santa_assignments set drawn_at = now() where id = a.id; end if;
  select full_name into v_name from public.santa_students where id = a.recipient_id;
  return jsonb_build_object('round_id', r.id, 'label', r.label, 'kind', r.kind, 'budget_fcfa', r.budget_fcfa,
                            'gift_on', r.gift_on, 'recipient', v_name);
end; $$;

grant execute on function public.santa_classes_public() to anon, authenticated;
grant execute on function public.santa_roster(uuid, text) to anon, authenticated;
grant execute on function public.santa_login(uuid, uuid, text, text) to anon, authenticated;
grant execute on function public.santa_me(text) to anon, authenticated;
grant execute on function public.santa_reveal(text, uuid) to anon, authenticated;

-- ===== FONCTION ADMIN : calculer (ou recalculer) les tirages d'une classe =====
-- Ne touche JAMAIS un tour déjà (même partiellement) révélé : seuls les tours encore intacts sont (re)générés.
-- Les élèves désactivés (active = false) sont exclus des tours encore intacts.
-- À appeler quand la liste de la classe est vérifiée (retire d'abord ceux qui ne jouent pas).
create or replace function public.santa_generate_assignments(p_class_id uuid)
returns int language plpgsql security definer set search_path = public as $$
declare
  v_ids uuid[]; v_n int; v_targets uuid[]; v_round uuid; v_g uuid; v_pick uuid;
  v_assigned uuid[]; v_pg uuid[]; v_pr uuid[]; v_ok boolean; v_attempt int; v_done int := 0; v_worst int;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'Réservé aux administrateurs.'; end if;
  perform pg_advisory_xact_lock(hashtext('santa_gen_' || p_class_id::text));

  select array_agg(id) into v_ids from public.santa_students where class_id = p_class_id and active;
  v_n := coalesce(array_length(v_ids, 1), 0);
  if v_n < 3 then raise exception 'Il faut au moins 3 élèves actifs dans la classe (actuellement %).', v_n; end if;

  -- tours à (re)générer : ceux où personne de la classe n'a encore révélé son tirage
  select array_agg(rd.id order by rd.opens_at) into v_targets from public.santa_rounds rd
   where not exists (select 1 from public.santa_assignments a join public.santa_students s on s.id = a.giver_id
                      where a.round_id = rd.id and s.class_id = p_class_id and a.drawn_at is not null);
  if v_targets is null then return 0; end if;

  delete from public.santa_assignments a using public.santa_students s
   where a.giver_id = s.id and s.class_id = p_class_id and a.round_id = any(v_targets);

  -- historique : paires déjà utilisées dans les tours verrouillés
  create temp table if not exists _santa_forb (giver_id uuid, recipient_id uuid, primary key (giver_id, recipient_id)) on commit drop;
  truncate _santa_forb;
  insert into _santa_forb select a.giver_id, a.recipient_id from public.santa_assignments a
    join public.santa_students s on s.id = a.giver_id where s.class_id = p_class_id;

  select coalesce(max(c), 0) into v_worst from (select count(*) c from _santa_forb f where f.giver_id = any(v_ids) group by f.giver_id) t;
  if v_worst + array_length(v_targets, 1) > v_n - 1 then
    raise exception 'Trop de tours (%) pour une classe de % élèves : chacun ne peut offrir qu''à % personnes différentes.',
      array_length(v_targets, 1) + v_worst, v_n, v_n - 1;
  end if;

  foreach v_round in array v_targets loop
    v_ok := false;
    for v_attempt in 1..600 loop
      v_assigned := '{}'; v_pg := '{}'; v_pr := '{}'; v_ok := true;
      for v_g in select u.x from unnest(v_ids) as u(x) order by random() loop
        v_pick := null;
        select u.x into v_pick from unnest(v_ids) as u(x)
         where u.x <> v_g and not (u.x = any(v_assigned))
           and not exists (select 1 from _santa_forb f where f.giver_id = v_g and f.recipient_id = u.x)
         order by random() limit 1;
        if v_pick is null then v_ok := false; exit; end if;
        v_assigned := v_assigned || v_pick; v_pg := v_pg || v_g; v_pr := v_pr || v_pick;
      end loop;
      exit when v_ok;
    end loop;
    if not v_ok then
      raise exception 'Impossible de calculer un tirage valide pour ce tour avec % élèves. Réduis le nombre de tours ou ajoute des élèves.', v_n;
    end if;
    insert into public.santa_assignments (round_id, giver_id, recipient_id)
      select v_round, v_pg[k], v_pr[k] from generate_series(1, v_n) k;
    insert into _santa_forb select v_pg[k], v_pr[k] from generate_series(1, v_n) k;
    v_done := v_done + 1;
  end loop;
  return v_done;
end; $$;
revoke all on function public.santa_generate_assignments(uuid) from public, anon;
grant execute on function public.santa_generate_assignments(uuid) to authenticated;
