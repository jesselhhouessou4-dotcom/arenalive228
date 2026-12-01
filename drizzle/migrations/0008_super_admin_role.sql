-- ÉTAPE 1/2 — nouveau rôle « super_admin » (l'admin des admins).
-- À exécuter SEUL, une fois, dans Supabase > SQL Editor.
-- (PostgreSQL interdit d'utiliser une nouvelle valeur d'enum dans la même transaction que celle qui l'ajoute.)
-- Ensuite exécute 0009_evenements_super_admin.sql, puis nomme ton super admin (voir la fin du fichier 0009).

alter type public.app_role add value if not exists 'super_admin';
