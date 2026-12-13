# Le tirage du Marché de Noël — installation

## Ordre d'installation
1. **Sauvegarde** ta base Supabase.
2. **SQL Editor** : exécute `drizzle/migrations/0014_marche_de_noel.sql` (après la 0013). Sans danger si relancé.
   Il crée les tables `mdn_*`, les fonctions, le stockage privé `mdn-photos`, élargit `events.kind` à `marche_noel`
   et ajoute l'événement « Le tirage du Marché de Noël » (publié, visible dans /evenements).
   Inscriptions : ouvertes à l'exécution, closes le 2026-12-16T22:00:00Z (mercredi 22h00, Lomé).
3. **Logo BeLBS** : dépose ton fichier dans `public/belbs-logo.png` (il n'était pas dans le zip ; en attendant, l'écran d'ouverture affiche « BeLBS » en lettres).
4. **Code** : copie `src/` et `drizzle/` à la racine du dépôt. `routeTree.gen.ts` est déjà régénéré.
5. **Variable serveur** : les photos passent par des fonctions serveur qui utilisent `SUPABASE_SERVICE_ROLE_KEY` (déjà fournie par Lovable Cloud ; à vérifier si tu héberges ailleurs).

## Pages
- Joueurs : `/marche-de-noel` (cadre propre, sans la navigation du site).
- Admin : `/admin/marche-de-noel` (administrateurs seulement, lien dans `/admin` et dans Admin > Événements).

## Ce qui a été modifié dans l'existant (minimum)
- `src/lib/events.ts` : type `marche_noel` ; `joinState` renvoie « Ce jeu se joue sur sa propre page » pour tout jeu.
- `src/components/AppShell.tsx` : pas de navigation du site sur `/marche-de-noel` (comme `/santa`).
- `src/routes/evenement.$id.tsx`, `admin.evenements.tsx`, `admin.index.tsx` : une ligne d'aide / un lien pour le nouvel événement.
- YOU ARE SANTA et les tables `santa_*` ne sont pas touchés.

## Sécurité (tout est vérifié dans la base)
- RLS partout ; `anon` n'a aucun accès direct aux tables `mdn_*`. Les admins lisent (jamais `pin_hash` / `token_hash`) ; toute écriture passe par une fonction.
- Joueurs : fonctions `SECURITY DEFINER` à `search_path` fixé. `mdn_login` renvoie les erreurs (5 essais ratés = blocage 15 min).
- `mdn_my_target` ne renvoie jamais un indice verrouillé. La photo de l'indice 3 : lien signé de 5 min, seulement si `hints_unlocked = 3`, uniquement pour SA personne.
- `mdn_run_draw()` : admin, verrouillée, une seule fois, un seul cycle, minimum 3 inscrits avec photo.
- `mdn_unlock_next_hint()` / `mdn_relock_last_hint()` : admin, ordre 1 → 2 → 3 imposé aussi par des contraintes de table.

## À tester
- Inscription avec photo ; description contenant le nom (refusée) ; code faux 5 fois (blocage).
- Admin : tirage avec moins de 3 inscrits complets (refusé), puis tirage, puis déblocage 1 → 2 → 3 ; côté joueur, le nouvel indice apparaît en ≤ 30 s.
- Suppression de toutes les données avec le mot SUPPRIMER.

## Limites honnêtes
- Les fonctions SQL ont été testées sur un vrai moteur Postgres (PGlite) avec des rôles simulés ; pas sur ton Supabase. L'envoi de photo et les liens signés (stockage) n'ont pas été exécutés ici.
- Un joueur connecté sur un second appareil déconnecte le premier (un seul jeton par joueur, comme YOU ARE SANTA).
