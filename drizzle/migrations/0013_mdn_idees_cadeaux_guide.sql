-- CHARGEMENT DU GUIDE « Idées cadeaux pour homme et femme · 0 à 5 000 FCFA » (56 entrées).
-- À exécuter APRÈS 0011 et 0012. Sans danger si tu le lances deux fois : une idée déjà présente
-- (même titre, même public, même catégorie) n'est pas ajoutée une seconde fois.
-- Les photos sont à ajouter ensuite, idée par idée, dans /admin/idees-cadeaux.
-- Coups de cœur (⭐) : bracelet fantaisie, brume parfumée, petit coffret beauté (pour elle) ;
-- portefeuille, bracelet pour homme, kit de soins (pour lui). Tu peux les changer dans l'admin.

with v(n, title, audience, category, kind, price_min, price_max, price_approx, is_favorite) as (
values
  (1, 'Bracelet fantaisie', 'femme', 'Bijoux et accessoires', 'idee', 500, 5000, false, true),
  (2, 'Collier délicat', 'femme', 'Bijoux et accessoires', 'idee', 500, 5000, false, false),
  (3, 'Boucles d’oreilles', 'femme', 'Bijoux et accessoires', 'idee', 500, 5000, false, false),
  (4, 'Bague fantaisie', 'femme', 'Bijoux et accessoires', 'idee', 500, 5000, false, false),
  (5, 'Chevillère', 'femme', 'Bijoux et accessoires', 'idee', 500, 5000, false, false),
  (6, 'Gloss à lèvres', 'femme', 'Beauté et soins', 'idee', 500, 5000, false, false),
  (7, 'Baume à lèvres', 'femme', 'Beauté et soins', 'idee', 500, 5000, false, false),
  (8, 'Brume parfumée', 'femme', 'Beauté et soins', 'idee', 500, 5000, false, true),
  (9, 'Crème pour les mains', 'femme', 'Beauté et soins', 'idee', 500, 5000, false, false),
  (10, 'Masque pour le visage', 'femme', 'Beauté et soins', 'idee', 500, 5000, false, false),
  (11, 'Chouchous en satin', 'femme', 'Accessoires', 'idee', 500, 3500, false, false),
  (12, 'Pince à cheveux', 'femme', 'Accessoires', 'idee', 500, 3500, false, false),
  (13, 'Petit miroir de poche', 'femme', 'Accessoires', 'idee', 500, 3500, false, false),
  (14, 'Porte-clés mignon', 'femme', 'Accessoires', 'idee', 500, 3500, false, false),
  (15, 'Bandeau pour cheveux', 'femme', 'Accessoires', 'idee', 500, 3500, false, false),
  (16, 'Carnet personnalisé', 'femme', 'Lifestyle', 'idee', 1000, 5000, false, false),
  (17, 'Stylo élégant', 'femme', 'Lifestyle', 'idee', 1000, 5000, false, false),
  (18, 'Petite bougie parfumée', 'femme', 'Lifestyle', 'idee', 1000, 5000, false, false),
  (19, 'Tasse originale', 'femme', 'Lifestyle', 'idee', 1000, 5000, false, false),
  (20, 'Mini cadre photo', 'femme', 'Lifestyle', 'idee', 1000, 5000, false, false),
  (21, 'Bracelet pour homme', 'homme', 'Bijoux et accessoires', 'idee', 1000, 5000, false, true),
  (22, 'Chaîne discrète', 'homme', 'Bijoux et accessoires', 'idee', 1000, 5000, false, false),
  (23, 'Bague masculine', 'homme', 'Bijoux et accessoires', 'idee', 1000, 5000, false, false),
  (24, 'Porte-clés élégant', 'homme', 'Bijoux et accessoires', 'idee', 1000, 5000, false, false),
  (25, 'Déodorant', 'homme', 'Hygiène et soins', 'idee', 1000, 5000, false, false),
  (26, 'Gel douche', 'homme', 'Hygiène et soins', 'idee', 1000, 5000, false, false),
  (27, 'Parfum de poche', 'homme', 'Hygiène et soins', 'idee', 1000, 5000, false, false),
  (28, 'Baume à lèvres', 'homme', 'Hygiène et soins', 'idee', 1000, 5000, false, false),
  (29, 'Crème hydratante', 'homme', 'Hygiène et soins', 'idee', 1000, 5000, false, false),
  (30, 'Portefeuille', 'homme', 'Mode', 'idee', 1500, 5000, false, true),
  (31, 'Lunettes de soleil', 'homme', 'Mode', 'idee', 1500, 5000, false, false),
  (32, 'Ceinture simple', 'homme', 'Mode', 'idee', 1500, 5000, false, false),
  (33, 'Casquette', 'homme', 'Mode', 'idee', 1500, 5000, false, false),
  (34, 'Chaussettes stylées', 'homme', 'Mode', 'idee', 1500, 5000, false, false),
  (35, 'Carnet de notes', 'homme', 'Lifestyle', 'idee', 1000, 5000, false, false),
  (36, 'Stylo élégant', 'homme', 'Lifestyle', 'idee', 1000, 5000, false, false),
  (37, 'Mug personnalisé', 'homme', 'Lifestyle', 'idee', 1000, 5000, false, false),
  (38, 'Petit support de téléphone', 'homme', 'Lifestyle', 'idee', 1000, 5000, false, false),
  (39, 'Porte-cartes', 'homme', 'Lifestyle', 'idee', 1000, 5000, false, false),
  (40, 'Mug personnalisé', 'mixte', null, 'idee', 2000, 4000, false, false),
  (41, 'Porte-clés', 'mixte', null, 'idee', 500, 2000, false, false),
  (42, 'Bougie parfumée', 'mixte', null, 'idee', 1500, 4000, false, false),
  (43, 'Cadre photo', 'mixte', null, 'idee', 1500, 4000, false, false),
  (44, 'Petit coffret chocolat', 'mixte', null, 'idee', 2000, 5000, false, false),
  (45, 'Carnet et stylo', 'mixte', null, 'idee', 1500, 3500, false, false),
  (46, 'Diffuseur de parfum', 'mixte', null, 'idee', 4500, 4500, true, false),
  (47, 'Mini box de gourmandises', 'mixte', null, 'idee', 2500, 5000, false, false),
  (48, 'Bracelet + petite carte', 'mixte', null, 'combinaison', 3000, 3000, true, false),
  (49, 'Gloss + chouchou + miroir', 'mixte', null, 'combinaison', 4000, 4000, true, false),
  (50, 'Déodorant + porte-clés', 'mixte', null, 'combinaison', 3500, 3500, true, false),
  (51, 'Mug + chocolat', 'mixte', null, 'combinaison', 4500, 4500, true, false),
  (52, 'Carnet + stylo + bonbon', 'mixte', null, 'combinaison', 3000, 3000, true, false),
  (53, 'Bracelet homme + chocolat', 'mixte', null, 'combinaison', 4500, 4500, true, false),
  (54, 'Bougie + carte personnalisée', 'mixte', null, 'combinaison', 3500, 3500, true, false),
  (55, 'Petit coffret beauté', 'femme', 'Beauté et soins', 'idee', null, null, false, true),
  (56, 'Kit de soins', 'homme', 'Hygiène et soins', 'idee', null, null, false, true)
),
base as (select coalesce(max(sort_order), -1) as m from public.mdn_gift_ideas)
insert into public.mdn_gift_ideas (title, audience, category, kind, price_min, price_max, price_approx, is_favorite, visible, sort_order)
select v.title, v.audience, v.category, v.kind, v.price_min, v.price_max, v.price_approx, v.is_favorite, true, base.m + v.n
from v, base
where not exists (
  select 1 from public.mdn_gift_ideas i
  where lower(i.title) = lower(v.title) and i.audience = v.audience
    and coalesce(lower(i.category), '') = coalesce(lower(v.category), '') and i.kind = v.kind
);
