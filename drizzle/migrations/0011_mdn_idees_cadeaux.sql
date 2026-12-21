-- IDÉES CADEAUX du « Tirage du Marché de Noël ».
-- À exécuter dans Supabase > SQL Editor (une seule fois). Fais une sauvegarde avant.
--
-- Qui peut quoi :
--   * Tout le monde (même non connecté) : voit les idées marquées « visibles » et le numéro WhatsApp.
--   * Les administrateurs : ajoutent, modifient, masquent, suppriment les idées, changent le numéro et les photos.
-- (La règle « admin » utilise public.has_role, déjà présent dans ta base.)

-- ===== Les idées =====
create table if not exists public.mdn_gift_ideas (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 2 and 80),
  description text not null default '' check (length(description) <= 300),
  price_fcfa integer check (price_fcfa is null or (price_fcfa >= 0 and price_fcfa <= 10000000)),
  stand text check (stand is null or length(stand) <= 60),
  photo_url text,
  visible boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists mdn_gift_ideas_order_idx on public.mdn_gift_ideas (sort_order, created_at desc);

create or replace function public.mdn_gift_ideas_touch()
returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end; $$;
drop trigger if exists mdn_gift_ideas_touch_trg on public.mdn_gift_ideas;
create trigger mdn_gift_ideas_touch_trg before update on public.mdn_gift_ideas
  for each row execute function public.mdn_gift_ideas_touch();

-- ===== Le numéro WhatsApp (une seule ligne, modifiable par les admins) =====
create table if not exists public.mdn_gift_settings (
  id boolean primary key default true check (id),
  whatsapp_number text not null default '22899848522' check (whatsapp_number ~ '^[1-9][0-9]{9,14}$'),
  updated_at timestamptz not null default now()
);
insert into public.mdn_gift_settings (id) values (true) on conflict (id) do nothing;

alter table public.mdn_gift_ideas enable row level security;
alter table public.mdn_gift_settings enable row level security;

grant select on public.mdn_gift_ideas, public.mdn_gift_settings to anon, authenticated;
grant insert, update, delete on public.mdn_gift_ideas to authenticated;
grant update on public.mdn_gift_settings to authenticated;
grant all on public.mdn_gift_ideas, public.mdn_gift_settings to service_role;

-- Lecture publique (règles séparées : les visiteurs non connectés ne peuvent pas appeler has_role).
drop policy if exists "gift ideas public read" on public.mdn_gift_ideas;
create policy "gift ideas public read" on public.mdn_gift_ideas for select to anon, authenticated using (visible);

drop policy if exists "gift ideas admin all" on public.mdn_gift_ideas;
create policy "gift ideas admin all" on public.mdn_gift_ideas for all to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));

drop policy if exists "gift settings public read" on public.mdn_gift_settings;
create policy "gift settings public read" on public.mdn_gift_settings for select to anon, authenticated using (true);

drop policy if exists "gift settings admin update" on public.mdn_gift_settings;
create policy "gift settings admin update" on public.mdn_gift_settings for update to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));

-- ===== Photos : espace de stockage public en lecture, modifiable seulement par les admins =====
insert into storage.buckets (id, name, public) values ('mdn-gifts', 'mdn-gifts', true)
on conflict (id) do nothing;

drop policy if exists "admin manage mdn gifts" on storage.objects;
create policy "admin manage mdn gifts" on storage.objects for all to authenticated
  using (bucket_id = 'mdn-gifts' and public.has_role(auth.uid(), 'admin'))
  with check (bucket_id = 'mdn-gifts' and public.has_role(auth.uid(), 'admin'));
