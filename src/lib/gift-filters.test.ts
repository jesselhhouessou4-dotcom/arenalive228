import { describe, expect, it } from "vitest";
import {
  GIFT_NO_FILTER,
  filterGiftIdeas,
  giftBudgetBounds,
  giftCategories,
  giftFavorites,
  giftNormalize,
  giftPrice,
  giftTabs,
  groupGiftsByCategory,
  isGiftFiltered,
  type FilterableIdea,
} from "./gift-filters";

const idea = (o: Partial<FilterableIdea> & { id: string; title: string }): FilterableIdea => ({ ...o });
const list = [
  idea({ id: "1", title: "Bracelet fantaisie", audience: "femme", category: "Bijoux et accessoires", price_min: 500, price_max: 5000, is_favorite: true }),
  idea({ id: "2", title: "Gloss à lèvres", audience: "femme", category: "Beauté et soins", price_min: 500, price_max: 5000 }),
  idea({ id: "3", title: "Portefeuille", audience: "homme", category: "Mode", price_min: 1500, price_max: 5000 }),
  idea({ id: "4", title: "Coffret chocolat", audience: "mixte", price_min: 2000, price_max: 5000 }),
  idea({ id: "5", title: "Mug + chocolat", audience: "mixte", kind: "combinaison", price_min: 4500, price_max: 4500, is_favorite: true }),
  idea({ id: "6", title: "Surprise sans prix", audience: "femme", category: "Mode" }),
  idea({ id: "7", title: "Ancienne idée sans public ni catégorie" }), // idées créées avant les filtres : champs vides
];
const ids = (l: FilterableIdea[]) => l.map((i) => i.id);

describe("onglets : pour elle / pour lui / pour tous / combinaisons", () => {
  it("chaque onglet montre le bon public ; les combinaisons sont à part", () => {
    expect(ids(filterGiftIdeas(list, { ...GIFT_NO_FILTER, tab: "femme" }))).toEqual(["1", "2", "6"]);
    expect(ids(filterGiftIdeas(list, { ...GIFT_NO_FILTER, tab: "homme" }))).toEqual(["3"]);
    expect(ids(filterGiftIdeas(list, { ...GIFT_NO_FILTER, tab: "combinaison" }))).toEqual(["5"]);
    expect(filterGiftIdeas(list, GIFT_NO_FILTER)).toHaveLength(7);
  });
  it("une ancienne idée sans public est rangée dans « Pour tous », rien n'est perdu", () => {
    expect(ids(filterGiftIdeas(list, { ...GIFT_NO_FILTER, tab: "mixte" }))).toEqual(["4", "7"]);
  });
  it("seuls les onglets non vides sont proposés", () => {
    expect(giftTabs(list).map((t) => `${t.tab}:${t.count}`)).toEqual(["femme:3", "homme:1", "mixte:2", "combinaison:1"]);
    expect(giftTabs(list.filter((i) => i.audience === "homme")).map((t) => t.tab)).toEqual(["homme"]);
  });
});

describe("budget, catégories, coups de cœur, recherche", () => {
  it("budget : on garde ce qu'on peut payer, et les idées sans prix", () => {
    expect(ids(filterGiftIdeas(list, { ...GIFT_NO_FILTER, maxBudget: 1000 }))).toEqual(["1", "2", "6", "7"]);
    expect(ids(filterGiftIdeas(list, { ...GIFT_NO_FILTER, maxBudget: 2000 }))).toEqual(["1", "2", "3", "4", "6", "7"]);
  });
  it("utilise aussi le prix unique des anciennes idées, sans réécrire leurs données", () => {
    const legacy = [{ id: "old", title: "Ancienne idée", price_fcfa: 1500 }, { id: "range", title: "Fourchette", price_fcfa: 5000, price_min: 500, price_max: 5000 }];
    expect(ids(filterGiftIdeas(legacy, { ...GIFT_NO_FILTER, maxBudget: 1000 }))).toEqual(["range"]);
    expect(ids(filterGiftIdeas(legacy, { ...GIFT_NO_FILTER, sort: "prix_asc" }))).toEqual(["range", "old"]);
    expect(legacy[0]?.price_fcfa).toBe(1500);
  });
  it("catégorie, coups de cœur, recherche sans accents", () => {
    expect(ids(filterGiftIdeas(list, { ...GIFT_NO_FILTER, tab: "femme", category: "Mode" }))).toEqual(["6"]);
    expect(ids(filterGiftIdeas(list, { ...GIFT_NO_FILTER, onlyFavorites: true }))).toEqual(["1", "5"]);
    expect(ids(filterGiftIdeas(list, { ...GIFT_NO_FILTER, query: "BEAUTE" }))).toEqual(["2"]);
    expect(ids(filterGiftIdeas(list, { ...GIFT_NO_FILTER, query: "chocolat" }))).toEqual(["4", "5"]);
  });
  it("catégories et groupes dans l'ordre d'apparition", () => {
    expect(giftCategories(list)).toEqual(["Bijoux et accessoires", "Beauté et soins", "Mode"]);
    expect(groupGiftsByCategory(list.filter((i) => i.audience === "femme")).map((g) => g.category)).toEqual(["Bijoux et accessoires", "Beauté et soins", "Mode"]);
    expect(groupGiftsByCategory(list.filter((i) => !i.category)).map((g) => g.category)).toEqual([null]);
  });
  it("suggestions préférées : les coups de cœur, sans les combinaisons", () => {
    expect(ids(giftFavorites(list))).toEqual(["1"]);
  });
});

describe("tri et curseur de budget", () => {
  it("tri par prix : les idées sans prix restent à la fin dans les deux sens", () => {
    expect(ids(filterGiftIdeas(list, { ...GIFT_NO_FILTER, sort: "prix_asc" }))).toEqual(["1", "2", "3", "4", "5", "6", "7"]);
    expect(ids(filterGiftIdeas(list, { ...GIFT_NO_FILTER, sort: "prix_desc" }))).toEqual(["5", "4", "3", "1", "2", "6", "7"]);
  });
  it("curseur : de 500 en 500, jusqu'à 5 000 au moins", () => {
    expect(giftBudgetBounds(list)).toEqual({ min: 500, max: 5000, step: 500 });
    expect(giftBudgetBounds([{ price_min: 7200 }]).max).toBe(7500);
    expect(giftBudgetBounds([]).max).toBe(5000);
  });
  it("outils", () => {
    expect(giftPrice(1500)).toBe("1 500 FCFA");
    expect(giftNormalize("  Éloïse  ")).toBe("eloise");
    expect(isGiftFiltered(GIFT_NO_FILTER)).toBe(false);
    expect(isGiftFiltered({ ...GIFT_NO_FILTER, maxBudget: 1000 })).toBe(true);
  });
});
