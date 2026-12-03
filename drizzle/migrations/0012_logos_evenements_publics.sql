-- Correctif logos d'événements. Sans danger si relancé plusieurs fois.
-- 1) S'assure que l'espace « event-logos » existe ET qu'il est public (sinon l'envoi échoue ou l'image ne s'affiche pas).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('event-logos', 'event-logos', true, 2097152, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
  set public = true, file_size_limit = 2097152, allowed_mime_types = array['image/jpeg','image/png','image/webp'];

-- 2) Lecture ouverte à tous, même sans compte.
drop policy if exists "event logos read" on storage.objects;
create policy "event logos read" on storage.objects for select to anon, authenticated
  using (bucket_id = 'event-logos');

-- 3) Logo de l'événement YOU ARE SANTA (fichier public/santa-logo.png du dépôt) : seulement s'il n'en a pas déjà un.
update public.events set logo_url = '/santa-logo.png'
 where kind = 'santa' and (logo_url is null or logo_url = '');
