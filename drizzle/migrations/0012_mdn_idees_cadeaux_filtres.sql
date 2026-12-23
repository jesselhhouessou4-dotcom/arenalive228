-- IDÉES CADEAUX — rangement « comme dans le guide » : public (elle / lui / tous), catégorie,
-- fourchette de prix, « environ », combinaisons, coups de cœur.
-- À exécuter APRÈS 0011_mdn_idees_cadeaux.sql, dans Supabase > SQL Editor. Sans danger si lancé deux fois.

alter table public.mdn_gift_ideas
  add column if not exists audience text not null default 'mixte',
  add column if not exists category text,
  add column if not exists kind text not null default 'idee',
  add column if not exists price_min integer,
  add column if not exists price_max integer,
  add column if not exists price_approx boolean not null default false,
  add column if not exists is_favorite boolean not null default false;

-- Les idées déjà créées avec un prix unique gardent leur prix (price_fcfa n'est plus utilisé ensuite).
update public.mdn_gift_ideas
   set price_min = price_fcfa, price_max = price_fcfa
 where price_min is null and price_max is null and price_fcfa is not null;

do $$ begin
  alter table public.mdn_gift_ideas add constraint mdn_gift_audience_chk check (audience in ('femme', 'homme', 'mixte'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.mdn_gift_ideas add constraint mdn_gift_kind_chk check (kind in ('idee', 'combinaison'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.mdn_gift_ideas add constraint mdn_gift_category_chk check (category is null or length(category) <= 60);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.mdn_gift_ideas add constraint mdn_gift_prices_chk check (
    (price_min is null or (price_min >= 0 and price_min <= 10000000))
    and (price_max is null or (price_max >= 0 and price_max <= 10000000))
    and (price_min is null or price_max is null or price_min <= price_max));
exception when duplicate_object then null; end $$;

create index if not exists mdn_gift_ideas_audience_idx on public.mdn_gift_ideas (audience, kind);
