# Correctif — logos d'équipes publics

1. **Supabase** → SQL Editor → colle et lance `drizzle/migrations/0008_logos_publics.sql` (une seule fois).
2. **Dépôt GitHub** : ajoute `src/lib/logo-upload.ts` (nouveau fichier) et remplace
   `src/routes/_authenticated/admin.tournois.$id.tsx` par la version fournie
   (seules 2 lignes changent : l'import `uploadLogo` et l'appel dans `pickLogo`). Commit + push.
3. **Logos déjà envoyés** : ils continuent de s'afficher (lien signé valable 10 ans) mais ne sont pas publics.
   Pour les rendre publics : Admin → Tournoi → équipe → « Choisir un logo » → renvoie l'image.

Ce qui change : les nouveaux logos vont dans un dossier public « team-logos » (2 Mo max, jpeg/png/webp) avec
un lien permanent ; seuls les admins peuvent en ajouter, remplacer ou supprimer. Les photos de joueurs restent privées.
