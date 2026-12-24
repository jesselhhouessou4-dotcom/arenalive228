// SYSTÈME DE FILTRES des idées cadeaux (logique pure, autonome).
// Il ne dépend d'aucun autre fichier du projet et ne modifie aucune donnée : il lit seulement les colonnes
// audience / category / kind / price_min / price_max / is_favorite des idées déjà présentes.

export type FilterableIdea = {
  id: string;
  title: string;
  description?: string | null;
  category?: string | null;
  /** 'femme' | 'homme' | 'mixte' (vide = mixte) */
  audience?: string | null;
  /** 'idee' | 'combinaison' (vide = idee) */
  kind?: string | null;
  price_fcfa?: number | null;
  price_min?: number | null;
  price_max?: number | null;
  is_favorite?: boolean | null;
};

export type GiftTab = "tous" | "femme" | "homme" | "mixte" | "combinaison";
export type GiftSort = "guide" | "prix_asc" | "prix_desc";

export type GiftFilterState = {
  tab: GiftTab;
  category: string | null;
  /** Budget maximum (null = tous budgets). Une idée sans prix est toujours gardée. */
  maxBudget: number | null;
  query: string;
  onlyFavorites: boolean;
  sort: GiftSort;
};

export const GIFT_NO_FILTER: GiftFilterState = { tab: "tous", category: null, maxBudget: null, query: "", onlyFavorites: false, sort: "guide" };

export const GIFT_TAB_LABEL: Record<Exclude<GiftTab, "tous">, string> = {
  femme: "Pour elle",
  homme: "Pour lui",
  mixte: "Pour tous",
  combinaison: "Combinaisons",
};
export const GIFT_SORT_LABEL: Record<GiftSort, string> = { guide: "Ordre du guide", prix_asc: "Prix croissant", prix_desc: "Prix décroissant" };

/** Le guide parle d'un « budget de 0 à 5 000 FCFA » : curseur de 500 en 500, jusqu'à 5 000 (ou plus si une idée coûte plus cher). */
export const GIFT_BUDGET_STEP = 500;
export const GIFT_BUDGET_DEFAULT_MAX = 5000;

/** Minuscules, sans accents, espaces simples : sert à comparer des textes. */
export function giftNormalize(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** 1500 → « 1 500 FCFA » */
export function giftPrice(n: number): string {
  return `${Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ")} FCFA`;
}

const audienceOf = (i: FilterableIdea) => (i.audience === "femme" || i.audience === "homme" ? i.audience : "mixte");
const isCombo = (i: FilterableIdea) => i.kind === "combinaison";

/** Le prix le plus bas qu'on peut payer pour cette idée (null si inconnu). */
export function giftMinPrice(i: Pick<FilterableIdea, "price_min" | "price_max" | "price_fcfa">): number | null {
  return i.price_min ?? i.price_max ?? i.price_fcfa ?? null;
}

export function filterGiftIdeas<T extends FilterableIdea>(list: T[], f: GiftFilterState): T[] {
  const q = giftNormalize(f.query);
  const kept = list.filter((i) => {
    if (f.tab === "combinaison") {
      if (!isCombo(i)) return false;
    } else if (f.tab !== "tous") {
      if (isCombo(i) || audienceOf(i) !== f.tab) return false;
    }
    if (f.category && (i.category ?? "") !== f.category) return false;
    if (f.maxBudget != null) {
      const m = giftMinPrice(i);
      if (m != null && m > f.maxBudget) return false;
    }
    if (f.onlyFavorites && !i.is_favorite) return false;
    if (q && !giftNormalize(`${i.title} ${i.category ?? ""} ${i.description ?? ""}`).includes(q)) return false;
    return true;
  });
  if (f.sort === "guide") return kept;
  const dir = f.sort === "prix_asc" ? 1 : -1;
  return [...kept].sort((a, b) => {
    const pa = giftMinPrice(a);
    const pb = giftMinPrice(b);
    if (pa == null && pb == null) return 0;
    if (pa == null) return 1;
    if (pb == null) return -1;
    return (pa - pb) * dir;
  });
}

/** Les catégories présentes (dans l'ordre d'apparition). */
export function giftCategories(list: Pick<FilterableIdea, "category">[]): string[] {
  const seen: string[] = [];
  for (const i of list) if (i.category && !seen.includes(i.category)) seen.push(i.category);
  return seen;
}

export type GiftGroup<T> = { category: string | null; items: T[] };

/** Regroupe par catégorie, dans l'ordre d'apparition (les idées sans catégorie forment un groupe à titre nul). */
export function groupGiftsByCategory<T extends Pick<FilterableIdea, "category">>(list: T[]): GiftGroup<T>[] {
  const groups: GiftGroup<T>[] = [];
  for (const item of list) {
    const key = item.category ?? null;
    let g = groups.find((x) => x.category === key);
    if (!g) groups.push((g = { category: key, items: [] }));
    g.items.push(item);
  }
  return groups;
}

/** Onglets à afficher : seulement ceux qui contiennent au moins une idée, avec leur nombre. */
export function giftTabs(list: FilterableIdea[]): { tab: Exclude<GiftTab, "tous">; label: string; count: number }[] {
  const order = ["femme", "homme", "mixte", "combinaison"] as const;
  return order
    .map((tab) => ({ tab, label: GIFT_TAB_LABEL[tab], count: filterGiftIdeas(list, { ...GIFT_NO_FILTER, tab }).length }))
    .filter((t) => t.count > 0);
}

/** « Nos suggestions préférées » : les coups de cœur (hors combinaisons). */
export function giftFavorites<T extends FilterableIdea>(list: T[]): T[] {
  return list.filter((i) => i.is_favorite && !isCombo(i));
}

export function giftBudgetBounds(list: Pick<FilterableIdea, "price_min" | "price_max" | "price_fcfa">[]): { min: number; max: number; step: number } {
  const top = list.reduce((m, i) => Math.max(m, giftMinPrice(i) ?? 0), 0);
  return {
    min: GIFT_BUDGET_STEP,
    max: Math.max(GIFT_BUDGET_DEFAULT_MAX, Math.ceil(top / GIFT_BUDGET_STEP) * GIFT_BUDGET_STEP),
    step: GIFT_BUDGET_STEP,
  };
}

/** Un filtre est-il actif ? (sert à afficher « tout afficher ») */
export function isGiftFiltered(f: GiftFilterState): boolean {
  return f.category !== null || f.maxBudget !== null || f.query.trim() !== "" || f.onlyFavorites || f.tab !== "tous" || f.sort !== "guide";
}
