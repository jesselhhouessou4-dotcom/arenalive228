# Idées cadeaux du Tirage du Marché de Noël — installation

## Ce que ça fait
- **Galerie publique** (visible par tout le monde, même sans compte), rangée comme ton guide :
  onglets **Pour elle / Pour lui / Pour tous / Combinaisons**, **catégories** (Bijoux et accessoires, Beauté et soins…),
  filtres de **budget** (jusqu'à 1 000 / 2 500 / 5 000 FCFA), **⭐ coups de cœur** et **recherche**.
- **Fourchettes de prix** comme dans le guide : « 500 à 5 000 FCFA », « environ 4 500 FCFA », budget indicatif des combinaisons.
- **Bouton « Je suis intéressé(e) »** : ouvre WhatsApp vers le **+228 99 84 85 22** avec le message déjà écrit
  (idée + prix ; si la personne est connectée au jeu, son nom et sa classe). Il ne dit JAMAIS qui elle a tiré.
- **Espace admin** `/admin/idees-cadeaux` : ajouter / modifier / masquer / supprimer, photos, ordre, coups de cœur,
  numéro WhatsApp modifiable, **« Importer une liste »** (colle ton guide, il range tout seul).
- **Ton guide est déjà prêt à charger** : 56 idées (20 pour elle, 19 pour lui, 8 pour tous, 7 combinaisons + 2 coups de cœur ajoutés).

## Installation (dans cet ordre)
1. **Sauvegarde** ta base, puis dans Supabase > SQL Editor, exécute **un par un** :
   1. `0011_mdn_idees_cadeaux.sql` (si tu ne l'as pas déjà fait),
   2. `0012_mdn_idees_cadeaux_filtres.sql`,
   3. `0013_mdn_idees_cadeaux_guide.sql` (charge ton guide ; sans danger si lancé deux fois).
2. **Code** : copie les dossiers `src/` et `drizzle/` à la racine du dépôt (si tu as déjà installé la version précédente,
   accepte de remplacer `mdn-gifts-core.ts`, `mdn-gifts.ts`, `GiftIdeas.tsx`, `GiftIdeasAdmin.tsx` et le fichier de test).
   Commit + push. Ne touche pas à `routeTree.gen.ts`.
3. **Galerie dans la page du tirage** (`/marche-de-noel`) : ajoute
   `import { GiftIdeas } from "@/components/GiftIdeas";` puis, à l'endroit voulu :
   `<GiftIdeas participant={me ? { name: me.full_name, className: me.class_name } : null} />`
   (sinon `<GiftIdeas />`). Variante : un lien vers `/idees-cadeaux` (page autonome).
4. **Lien dans l'espace admin** (facultatif), dans `admin.index.tsx` :
   ```tsx
   <Link to="/admin/idees-cadeaux" className="flex items-center gap-3 rounded-2xl border bg-card p-4">
     <Gift className="h-5 w-5 text-primary" />
     <span className="flex-1 font-semibold">Idées cadeaux (Marché de Noël)</span>
     <ChevronRight className="h-5 w-5 text-muted-foreground" />
   </Link>
   ```

## Ajouter une grande liste plus tard (Importer une liste)
Colle du texte de ce genre (une idée par ligne, avec son prix) :
```
1. Idées de cadeaux pour femme
Bijoux et accessoires
- Bracelet fantaisie — 500 à 5 000 FCFA ⭐
2. Idées de cadeaux pour homme
Mode
- Portefeuille — 1 500 à 5 000 FCFA
3. Cadeaux mixtes
- Diffuseur de parfum — environ 4 500 FCFA
4. Combinaisons de cadeaux
Bracelet + petite carte    3 000 FCFA
```
Les titres « pour femme / pour homme / mixtes / combinaisons » règlent le public ; une ligne sans prix devient une catégorie ;
⭐ en fin de ligne = coup de cœur. L'écran te montre ce qu'il a compris **avant** d'importer, signale les lignes qu'il ne comprend pas,
et n'ajoute pas deux fois la même idée.

## À tester
- Déconnecté : `/idees-cadeaux` s'affiche ; onglets, budget, catégories et recherche filtrent ; « Je suis intéressé(e) » ouvre WhatsApp.
- Admin : importer une petite liste, ajouter une photo à une idée, masquer une idée, changer le numéro WhatsApp.
- Compte non admin : ne peut pas ouvrir `/admin/idees-cadeaux` ni modifier les idées.

## Limites honnêtes
- Le lien WhatsApp n'envoie rien tout seul (il faut appuyer sur « Envoyer ») et le numéro est visible dans le lien.
- Pas de suivi des clics ni de liste des intéressés.
- Je n'ai pas pu exécuter le SQL ni lancer le site ici. La logique pure (prix, message, filtres, import) est testée (24 tests), et
  l'import a été vérifié sur ton vrai guide : 54 idées reconnues, aucune ligne ignorée.
- « Petit coffret beauté » et « Kit de soins » viennent de la section « suggestions préférées » du guide (sans prix) : ce ne sont pas des lignes de la liste principale.
