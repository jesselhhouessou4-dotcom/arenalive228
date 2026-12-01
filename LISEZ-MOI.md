# YOU ARE SANTA — installation (3 étapes)

1. **Base de données** : ouvre Supabase → SQL Editor → colle tout le contenu de
   `drizzle/migrations/0007_you_are_santa.sql` (après la 0006) → Run.
2. **Code** : copie les dossiers `src/` et `drizzle/` à la racine de ton dépôt GitHub
   (les 2 fichiers `AppShell.tsx` et `admin.index.tsx` REMPLACENT les anciens ; ils ne changent que quelques lignes).
   Ne touche pas à `routeTree.gen.ts` : il se régénère tout seul. Commit + push → Lovable se synchronise.
3. **Utilisation** : connecte-toi admin → « You Are Santa » : génère le calendrier (dernier jour de cours),
   crée les classes, colle les listes, clique « Calculer les tirages », envoie le « Message » WhatsApp à chaque classe.
   Les élèves jouent sur `/santa`.

Limites honnêtes : non exécuté dans Lovable ici (seuls la base et la logique pure ont été testés) ; pas de lecture
automatique de capture d'écran (colle la liste) ; un appareil par élève ; un admin ayant accès direct à Supabase
pourrait techniquement voir les tirages. Ne partage jamais le fichier `.env`.
