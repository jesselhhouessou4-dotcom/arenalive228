-- Logos d'équipes publics : dossier de stockage « team-logos ».
-- Lecture ouverte à tous (même sans compte) ; envoi / remplacement / suppression réservés aux admins
-- (has_role accepte aussi le super admin). Sans danger si relancé plusieurs fois.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('team-logos', 'team-logos', true, 2097152, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
  set public = true, file_size_limit = 2097152, allowed_mime_types = array['image/jpeg','image/png','image/webp'];

drop policy if exists "team logos read" on storage.objects;
create policy "team logos read" on storage.objects for select to anon, authenticated
  using (bucket_id = 'team-logos');

drop policy if exists "admin manage team logos" on storage.objects;
create policy "admin manage team logos" on storage.objects for all to authenticated
  using (bucket_id = 'team-logos' and public.has_role(auth.uid(), 'admin'))
  with check (bucket_id = 'team-logos' and public.has_role(auth.uid(), 'admin'));
