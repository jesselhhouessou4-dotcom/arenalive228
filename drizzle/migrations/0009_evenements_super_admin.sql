-- ÉTAPE 2/2 — Événements (dont YOU ARE SANTA), super admin et blocage d'utilisateurs.
-- À exécuter APRÈS 0008_super_admin_role.sql. Fais une sauvegarde avant.
--
-- CE QUE FAIT CE FICHIER
--  1. Super admin : peut tout faire, peut bloquer n'importe qui (sauf un autre super admin), est impossible à bloquer
--     et impossible à retirer depuis le site.
--  2. Admin : peut nommer des marqueurs et bloquer des utilisateurs simples. Seul le super admin crée des admins.
--  3. Blocage : un utilisateur bloqué perd tous ses droits (admin, marqueur) et ne peut plus s'inscrire.
--  4. Événements : titre, description, logo, couleurs, dates, inscriptions. YOU ARE SANTA est créé comme événement.

-- ===== 1) PROFILS : colonnes de blocage + droits d'écriture réduits =====
alter table public.profiles
  add column if not exists blocked_at timestamptz,
  add column if not exists blocked_by uuid references auth.users(id) on delete set null,
  add column if not exists blocked_reason text;

-- Avant : chaque utilisateur pouvait modifier TOUTES les colonnes de son profil (donc se débloquer lui-même).
-- Maintenant : il ne peut modifier que son nom affiché.
revoke update on public.profiles from authenticated;
grant update (display_name) on public.profiles to authenticated;

-- ===== 2) RÔLES : super_admin passe partout, un utilisateur bloqué perd ses rôles =====
create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select _user_id = auth.uid() and (
    exists (select 1 from public.user_roles where user_id = _user_id and role = 'super_admin')
    or (
      exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
      and not exists (select 1 from public.profiles where id = _user_id and blocked_at is not null)
    )
  )
$$;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;

-- L'utilisateur connecté est-il bloqué ? (un super admin ne l'est jamais)
create or replace function public.is_blocked(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select _user_id = auth.uid()
    and exists (select 1 from public.profiles where id = _user_id and blocked_at is not null)
    and not exists (select 1 from public.user_roles where user_id = _user_id and role = 'super_admin')
$$;
revoke execute on function public.is_blocked(uuid) from public, anon;
grant execute on function public.is_blocked(uuid) to authenticated, service_role;

-- Qui peut donner / retirer des rôles :
--   super_admin : tous les rôles (sauf retirer un super_admin, impossible depuis le site)
--   admin       : seulement « marqueur »
drop policy if exists "admin insert roles" on public.user_roles;
drop policy if exists "grant roles" on public.user_roles;
create policy "grant roles" on public.user_roles for insert to authenticated
  with check (
    public.has_role(auth.uid(), 'super_admin')
    or (public.has_role(auth.uid(), 'admin') and role = 'marqueur')
  );

drop policy if exists "admin delete roles" on public.user_roles;
drop policy if exists "revoke roles" on public.user_roles;
create policy "revoke roles" on public.user_roles for delete to authenticated
  using (
    role <> 'super_admin'
    and (
      public.has_role(auth.uid(), 'super_admin')
      or (public.has_role(auth.uid(), 'admin') and role = 'marqueur')
    )
  );

-- Défense supplémentaire : on ne retire jamais un super admin depuis le site (seulement via le SQL Editor).
create or replace function public.protect_super_admin_role()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.role = 'super_admin' and auth.uid() is not null then
    raise exception 'Le super admin ne peut pas être retiré depuis le site.';
  end if;
  return old;
end; $$;
drop trigger if exists protect_super_admin_role_trg on public.user_roles;
create trigger protect_super_admin_role_trg before delete on public.user_roles
  for each row execute function public.protect_super_admin_role();

-- Garde-fou « dernier admin » : un super admin compte comme administrateur.
create or replace function public.protect_last_admin()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.role = 'admin'
     and not exists (select 1 from public.user_roles where role in ('admin', 'super_admin') and id <> old.id) then
    raise exception 'Impossible de retirer le dernier administrateur. Nomme d''abord un autre admin.';
  end if;
  return old;
end; $$;
drop trigger if exists protect_last_admin_trg on public.user_roles;
create trigger protect_last_admin_trg before delete on public.user_roles
  for each row execute function public.protect_last_admin();

-- Un super admin ne peut jamais être marqué « bloqué », même par une requête directe.
create or replace function public.protect_super_admin_profile()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.blocked_at is not null
     and exists (select 1 from public.user_roles where user_id = new.id and role = 'super_admin') then
    raise exception 'Un super admin ne peut pas être bloqué.';
  end if;
  return new;
end; $$;
drop trigger if exists protect_super_admin_profile_trg on public.profiles;
create trigger protect_super_admin_profile_trg before insert or update on public.profiles
  for each row execute function public.protect_super_admin_profile();

-- ===== 3) BLOQUER / DÉBLOQUER =====
create or replace function public.block_user(p_user uuid, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare caller uuid := auth.uid();
begin
  if caller is null then raise exception 'Connexion requise.'; end if;
  if p_user = caller then raise exception 'Tu ne peux pas te bloquer toi-même.'; end if;
  if exists (select 1 from public.user_roles where user_id = p_user and role = 'super_admin') then
    raise exception 'Un super admin ne peut pas être bloqué.';
  end if;
  if public.has_role(caller, 'super_admin') then
    null;  -- le super admin peut bloquer n'importe qui d'autre
  elsif public.has_role(caller, 'admin') then
    if exists (select 1 from public.user_roles where user_id = p_user and role = 'admin') then
      raise exception 'Seul un super admin peut bloquer un administrateur.';
    end if;
  else
    raise exception 'Action réservée aux administrateurs.';
  end if;
  update public.profiles
     set blocked_at = now(), blocked_by = caller, blocked_reason = nullif(btrim(coalesce(p_reason, '')), '')
   where id = p_user;
end; $$;

create or replace function public.unblock_user(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare caller uuid := auth.uid();
begin
  if caller is null then raise exception 'Connexion requise.'; end if;
  if public.has_role(caller, 'super_admin') then
    null;
  elsif public.has_role(caller, 'admin') then
    if exists (select 1 from public.user_roles where user_id = p_user and role = 'admin') then
      raise exception 'Seul un super admin peut débloquer un administrateur.';
    end if;
  else
    raise exception 'Action réservée aux administrateurs.';
  end if;
  update public.profiles set blocked_at = null, blocked_by = null, blocked_reason = null where id = p_user;
end; $$;

revoke execute on function public.block_user(uuid, text) from public, anon;
revoke execute on function public.unblock_user(uuid) from public, anon;
grant execute on function public.block_user(uuid, text) to authenticated;
grant execute on function public.unblock_user(uuid) to authenticated;

-- ===== 4) ÉVÉNEMENTS =====
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'standard' check (kind in ('standard', 'santa')),
  title text not null check (length(btrim(title)) between 2 and 100),
  description text not null default '' check (length(description) <= 4000),
  logo_url text,
  color_primary text not null default '#8c79d3' check (color_primary ~ '^#[0-9a-fA-F]{6}$'),
  color_secondary text not null default '#d8c0fa' check (color_secondary ~ '^#[0-9a-fA-F]{6}$'),
  color_background text not null default '#1a1b1d' check (color_background ~ '^#[0-9a-fA-F]{6}$'),
  starts_at timestamptz not null,
  ends_at timestamptz,
  location text check (location is null or length(location) <= 200),
  registration_enabled boolean not null default true,
  max_participants int check (max_participants is null or max_participants > 0),
  external_path text check (external_path is null or external_path ~ '^/[a-z0-9/_-]*$'),  -- page propre à l'événement (ex : /santa)
  status text not null default 'brouillon' check (status in ('brouillon', 'publie', 'archive')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint events_dates_ok check (ends_at is null or ends_at >= starts_at)
);
create unique index if not exists events_one_santa on public.events (kind) where kind = 'santa';
create index if not exists events_starts_idx on public.events (starts_at);

create or replace function public.events_touch()
returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end; $$;
drop trigger if exists events_touch_trg on public.events;
create trigger events_touch_trg before update on public.events for each row execute function public.events_touch();

create table if not exists public.event_registrations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint event_registrations_uq unique (event_id, user_id)
);
create index if not exists event_registrations_user_idx on public.event_registrations (user_id);

alter table public.events enable row level security;
alter table public.event_registrations enable row level security;

grant select on public.events to anon, authenticated;
grant insert, update, delete on public.events to authenticated;
grant all on public.events to service_role;
grant select, delete on public.event_registrations to authenticated;
grant all on public.event_registrations to service_role;

-- Lecture publique des événements publiés (une règle séparée pour les non-connectés : has_role ne leur est pas accessible).
drop policy if exists "events public read" on public.events;
create policy "events public read" on public.events for select to anon, authenticated using (status = 'publie');
drop policy if exists "events admin all" on public.events;
create policy "events admin all" on public.events for all to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));

-- Inscriptions : chacun voit les siennes, les admins voient tout. On s'inscrit uniquement via join_event().
drop policy if exists "registrations own or admin read" on public.event_registrations;
create policy "registrations own or admin read" on public.event_registrations for select to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(), 'admin'));
drop policy if exists "registrations admin delete" on public.event_registrations;
create policy "registrations admin delete" on public.event_registrations for delete to authenticated
  using (public.has_role(auth.uid(), 'admin'));

create or replace function public.join_event(p_event uuid)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); ev public.events;
begin
  if uid is null then raise exception 'Connecte-toi pour participer.'; end if;
  if public.is_blocked(uid) then raise exception 'Ton compte est bloqué.'; end if;
  select * into ev from public.events where id = p_event and status = 'publie';
  if not found then raise exception 'Événement introuvable.'; end if;
  if ev.kind = 'santa' then raise exception 'Ce jeu se joue sur sa propre page, avec le code de ta classe.'; end if;
  if not ev.registration_enabled then raise exception 'Les inscriptions sont fermées.'; end if;
  if coalesce(ev.ends_at, ev.starts_at + interval '1 day') < now() then raise exception 'Cet événement est terminé.'; end if;
  perform pg_advisory_xact_lock(hashtext('event_' || p_event::text));
  if ev.max_participants is not null
     and not exists (select 1 from public.event_registrations where event_id = p_event and user_id = uid)
     and (select count(*) from public.event_registrations where event_id = p_event) >= ev.max_participants then
    raise exception 'Cet événement est complet.';
  end if;
  insert into public.event_registrations (event_id, user_id) values (p_event, uid) on conflict do nothing;
end; $$;

create or replace function public.leave_event(p_event uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Connexion requise.'; end if;
  delete from public.event_registrations where event_id = p_event and user_id = auth.uid();
end; $$;

-- Nombre de participants (sans révéler qui) : visible par tous pour les événements publiés.
create or replace function public.event_participant_count(p_event uuid)
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from public.event_registrations r
  where r.event_id = p_event
    and exists (select 1 from public.events e where e.id = p_event and e.status = 'publie');
$$;

revoke execute on function public.join_event(uuid) from public, anon;
revoke execute on function public.leave_event(uuid) from public, anon;
grant execute on function public.join_event(uuid) to authenticated;
grant execute on function public.leave_event(uuid) to authenticated;
revoke execute on function public.event_participant_count(uuid) from public;
grant execute on function public.event_participant_count(uuid) to anon, authenticated;

-- ===== 5) LOGOS : espace de stockage public en lecture, modifiable seulement par les admins =====
insert into storage.buckets (id, name, public) values ('event-logos', 'event-logos', true)
on conflict (id) do nothing;
drop policy if exists "admin manage event logos" on storage.objects;
create policy "admin manage event logos" on storage.objects for all to authenticated
  using (bucket_id = 'event-logos' and public.has_role(auth.uid(), 'admin'))
  with check (bucket_id = 'event-logos' and public.has_role(auth.uid(), 'admin'));

-- ===== 6) YOU ARE SANTA devient un événement (couleurs lavande / violet de Vioum) =====
insert into public.events (kind, title, description, color_primary, color_secondary, color_background,
                           starts_at, ends_at, registration_enabled, external_path, status)
select 'santa', 'YOU ARE SANTA',
       'Le jeu du Père Noël secret de Vioum, organisé par classe. Trois tirages par semaine (lundi, mercredi, vendredi) : tu découvres à qui offrir un petit cadeau (500 FCFA maximum). Pour jouer, choisis ton nom dans ta classe avec le code de classe.',
       '#8c79d3', '#d8c0fa', '#1a1b1d',
       '2026-12-01T00:00:00+00', '2026-12-25T23:59:59+00', false, '/santa', 'publie'
where not exists (select 1 from public.events where kind = 'santa');

-- ===== 7) NOMMER LE SUPER ADMIN (à faire UNE fois, à la main) =====
-- Remplace l'e-mail par le tien, enlève les deux tirets au début des lignes, puis exécute :
-- insert into public.user_roles (user_id, role)
-- select id, 'super_admin' from public.profiles where email = 'ton-email@exemple.com'
-- on conflict (user_id, role) do nothing;
