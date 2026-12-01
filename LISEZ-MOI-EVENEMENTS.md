# Événements + super admin + blocage — installation

## Ce que ça ajoute
- **Page « Événements »** pour tout le monde (`/evenements`) : en cours, à venir, terminés. Fiche détaillée avec description, logo, couleurs et bouton **Participer**.
- **YOU ARE SANTA est un événement** (couleurs lavande/violet). Son bouton « Participer » ouvre le jeu (`/santa`).
- **Espace admin > Événements** : créer, modifier, publier/masquer, supprimer ; logo, couleurs, dates, nombre de places ; liste des inscrits.
- **Rôle super admin** : fait tout, bloque n'importe qui, ne peut être ni bloqué ni retiré depuis le site.
- **Admins** : nomment des marqueurs et bloquent des comptes simples. Seul le super admin crée des admins.
- **Blocage** : le compte perd ses droits et voit un écran « Compte bloqué ».

## Ordre d'installation (important)
1. **Sauvegarde** ta base Supabase.
2. **SQL Editor** : exécute `drizzle/migrations/0008_super_admin_role.sql` **seul**.
3. Puis exécute `drizzle/migrations/0009_evenements_super_admin.sql`.
4. **Nomme ton super admin** (sinon plus personne ne pourra créer d'admin) : en bas de 0009, la requête est en commentaire. Mets ton e-mail, enlève les `--` et exécute-la.
5. **Code** : copie les dossiers `src/` et `drizzle/` de ce zip à la racine du dépôt (ils remplacent les fichiers du même nom). Commit + push. Ne touche pas à `routeTree.gen.ts` : il se régénère tout seul.
6. Teste (voir ci-dessous).

## À tester
- Visiteur non connecté : `/evenements` affiche YOU ARE SANTA ; « Participer » ouvre `/santa`.
- Compte simple : peut s'inscrire à un événement standard publié ; ne voit pas l'espace admin.
- Admin : crée un événement (logo + couleurs), le publie, le voit apparaître côté public.
- Admin non super : ne peut pas donner le rôle admin, ne peut pas bloquer un admin.
- Super admin : bloque un compte test ; ce compte voit « Compte bloqué » ; on peut le débloquer.
- Super admin : aucun bouton « Bloquer » à côté de son nom.

## Limites honnêtes
- Les fonctions SQL et les écrans n'ont pas été exécutés ici (pas d'accès à Supabase ni à l'application) ; la logique pure (`events.ts`, 13 tests) a été testée.
- Un événement standard : inscription avec compte e-mail. YOU ARE SANTA garde son propre système (code de classe + code personnel).
- Pas d'envoi d'e-mail ni de notification automatique aux inscrits.
- Les logos acceptent PNG, JPEG, WebP (2 Mo max), pas le SVG (il peut contenir du code).
- Le tirage de Santa reste géré dans « You Are Santa » (admin) ; cet ajout ne modifie pas ses règles.
