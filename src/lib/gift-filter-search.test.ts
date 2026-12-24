import { describe, expect, it } from "vitest";
import { GIFT_NO_FILTER } from "./gift-filters";
import { giftFilterFromSearch, giftFilterToSearch, giftSearchSchema } from "./gift-filter-search";

describe("filtres dans l’adresse", () => {
  it("conserve les filtres après rechargement et retire les valeurs par défaut à la réinitialisation", () => {
    const selected = { ...GIFT_NO_FILTER, tab: "femme" as const, category: "Beauté et soins", maxBudget: 1500, query: "baume", onlyFavorites: true, sort: "prix_asc" as const };
    expect(giftFilterFromSearch(giftSearchSchema.parse(giftFilterToSearch(selected)))).toEqual(selected);
    expect(giftFilterToSearch(GIFT_NO_FILTER)).toEqual({});
  });
  it("garde une adresse sans filtres et tolère les valeurs inconnues", () => {
    expect(giftFilterFromSearch({})).toEqual(GIFT_NO_FILTER);
    expect(giftFilterFromSearch({ giftTab: "inconnu", giftSort: "inconnu", giftBudget: -500 })).toEqual({ ...GIFT_NO_FILTER, maxBudget: 0 });
  });
});