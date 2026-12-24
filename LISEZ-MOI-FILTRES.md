# Système de filtres des idées cadeaux — SEULEMENT les filtres

## Ce que ce zip ne touche PAS
- **Aucun fichier SQL** : tes idées, tes photos, tes prix et tes modifications dans la base ne bougent pas.
- **Aucun de tes fichiers existants n'est remplacé** : ce sont 4 fichiers NOUVEAUX, qui s'ajoutent.
- Tes cartes d'idées gardent leur apparence : les filtres se placent AU-DESSUS de ta liste actuelle.

## Les fichiers (nouveaux)
- `src/lib/gift-filters.ts` : la logique des filtres (autonome, ne dépend d'aucun autre fichier).
- `src/lib/gift-filters.test.ts` : ses tests.
- `src/components/GiftFilters.tsx` : la barre de filtres + le hook `useGiftFilters`.

## Les filtres (comme dans le guide Word)
- **Recherche** par mot (sans tenir compte des accents)
- **Onglets** : Pour elle / Pour lui / Pour tous / Combinaisons (seulement ceux qui ont des idées)
- **Budget** : curseur de 500 en 500 jusqu'à 5 000 FCFA (« budget de 0 à 5 000 FCFA ») ; une idée sans prix reste visible
- **Catégories** (selon l'onglet) : Bijoux et accessoires, Beauté et soins, Mode…
- **⭐ Coups de cœur seulement** + encadré **Nos suggestions préférées**
- **Tri** par prix (croissant / décroissant) et compteur « X idées · tout afficher »

## Installation (3 minutes)
1. **Vérifie que ta base a les colonnes des filtres** (Supabase > SQL Editor, cette requête ne modifie rien) :
   ```sql
   select column_name from information_schema.columns
   where table_schema = 'public' and table_name = 'mdn_gift_ideas'
     and column_name in ('audience','category','kind','price_min','price_max','is_favorite')
   order by 1;
   ```
   Tu dois voir **6 lignes**. Si ce n'est pas le cas, lance le fichier `0012_mdn_idees_cadeaux_filtres.sql` de l'ancien zip
   (il ajoute seulement les colonnes manquantes, sans effacer tes idées).
2. **Ajoute les 3 fichiers** dans ton dépôt, à leurs emplacements (`src/lib/` et `src/components/`).
3. **Branche-les dans ta galerie** (le fichier qui affiche tes idées, par exemple `src/components/GiftIdeas.tsx`) :
   ```tsx
   import { useMemo } from "react";
   import { GiftFilterBar, useGiftFilters } from "@/components/GiftFilters";

   // dans ton composant, une fois la liste des idées chargée :
   const list = useMemo(() => ideas.data ?? [], [ideas.data]);
   const f = useGiftFilters(list);

   // dans l'affichage, à la place de ta boucle actuelle sur toutes les idées :
   <GiftFilterBar f={f} />
   {f.groups.map((g) => (
     <div key={g.category ?? "_"} className="space-y-2">
       {g.category && <h3 className="text-sm font-extrabold uppercase">{g.category}</h3>}
       <ul className="grid grid-cols-2 gap-3">
         {g.items.map((idea) => (
           /* ta carte actuelle, inchangée */ <TaCarte key={idea.id} idea={idea} />
         ))}
       </ul>
     </div>
   ))}
   ```
   `f.results` donne la liste à plat si tu n'as pas besoin des catégories.

## Idées déjà ajoutées sans public ni catégorie
Elles ne sont ni modifiées ni cachées : elles apparaissent dans l'onglet « Pour tous » et sans titre de catégorie.
Pour les ranger, utilise le formulaire de modification dans ton espace admin (champs « Pour qui » et « Catégorie »).

## Si Lovable doit faire le branchement (prompt)
« Dans la galerie des idées cadeaux, affiche au-dessus de la liste le composant GiftFilterBar du fichier
src/components/GiftFilters.tsx et remplace la liste affichée par f.groups, avec const f = useGiftFilters(ideas).
Ne modifie ni les cartes, ni les données, ni la base de données. »

## Limites
- Je n'ai pas pu lancer le site ici : la logique est testée (10 tests), l'affichage reste à vérifier chez toi.
- Couleurs écrites en dur (lavande sur fond rouge) pour la page du Marché de Noël.
