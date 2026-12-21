# Idées cadeaux du Tirage du Marché de Noël — installation

## Ce que ça ajoute
- **Galerie publique** : tout le monde (même sans compte) voit les idées « visibles » : photo, titre, description, prix, stand.
- **Bouton « Je suis intéressé(e) »** : ouvre WhatsApp avec un message déjà écrit, vers le **+228 99 84 85 22**.
  Message : « Bonjour ! Je suis intéressé(e) par l'idée cadeau « … » (… FCFA) vue sur le Marché de Noël BeLBS × Vioum. »
  Si la personne est connectée au jeu, « Mon nom : … — classe » est ajouté. Le message ne dit JAMAIS qui elle a tiré.
- **Espace admin** `/admin/idees-cadeaux` : ajouter, modifier, masquer, supprimer, remettre dans l'ordre, changer le numéro WhatsApp, changer les photos.
- **Page autonome** `/idees-cadeaux` (utile si tu ne veux pas modifier tout de suite la page du tirage).

## Installation (dans cet ordre)
1. **Base de données** : Supabase > SQL Editor > colle tout `drizzle/migrations/0011_mdn_idees_cadeaux.sql` > Run. (Sauvegarde avant.)
2. **Code** : copie les dossiers `src/` et `drizzle/` de ce zip à la racine du dépôt (ils s'ajoutent, aucun fichier existant n'est remplacé). Commit + push. Ne touche pas à `routeTree.gen.ts`.
3. **Intégrer la galerie dans la page du tirage** (`/marche-de-noel`) : dans le fichier de cette page, ajoute en haut
   `import { GiftIdeas } from "@/components/GiftIdeas";`
   puis à l'endroit voulu (sous le formulaire, par exemple) :
   `<GiftIdeas participant={me ? { name: me.full_name, className: me.class_name } : null} />`
   (`me` = la personne connectée au jeu, si ta page en a une ; sinon écris simplement `<GiftIdeas />`.)
   Variante sans toucher à la page : ajoute un lien vers `/idees-cadeaux`.
4. **Lien dans l'espace admin** (facultatif) : dans `src/routes/_authenticated/admin.index.tsx`, à côté des autres liens :
   ```tsx
   <Link to="/admin/idees-cadeaux" className="flex items-center gap-3 rounded-2xl border bg-card p-4">
     <Gift className="h-5 w-5 text-primary" />
     <span className="flex-1 font-semibold">Idées cadeaux (Marché de Noël)</span>
     <ChevronRight className="h-5 w-5 text-muted-foreground" />
   </Link>
   ```
   (sinon, ouvre directement `/admin/idees-cadeaux`.)

## À tester
- Déconnecté : `/idees-cadeaux` s'affiche ; « Je suis intéressé(e) » ouvre WhatsApp avec le message.
- Admin : ajoute une idée avec photo, masque-la (elle disparaît côté public), change le numéro, supprime-la.
- Compte non admin : ne peut pas ouvrir `/admin/idees-cadeaux` ni modifier les idées.

## Limites honnêtes
- Le lien WhatsApp n'envoie rien tout seul : la personne doit appuyer sur « Envoyer ». Le numéro est visible dans le lien.
- Il n'y a pas de suivi des clics ni de liste des intéressés.
- Je n'ai pas pu exécuter le SQL ni lancer le site ici : la logique pure (numéro, message, prix, formulaire) a été testée (15 tests).
