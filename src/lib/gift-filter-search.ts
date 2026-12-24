import { z } from "zod";
import { fallback, zodValidator } from "@tanstack/zod-adapter";
import { GIFT_NO_FILTER, type GiftFilterState, type GiftSort, type GiftTab } from "./gift-filters";

export const giftSearchSchema = z.object({
  giftTab: fallback(z.string(), "tous").optional(),
  giftCategory: fallback(z.string(), "").optional(),
  giftBudget: fallback(z.number(), 5000).optional(),
  giftQuery: fallback(z.string(), "").optional(),
  giftFavorites: fallback(z.boolean(), false).optional(),
  giftSort: fallback(z.string(), "guide").optional(),
});
export const giftSearchValidator = zodValidator(giftSearchSchema);

export function giftFilterFromSearch(search: z.infer<typeof giftSearchSchema>): GiftFilterState {
  const tabs: GiftTab[] = ["tous", "femme", "homme", "mixte", "combinaison"];
  const sorts: GiftSort[] = ["guide", "prix_asc", "prix_desc"];
  return {
    tab: tabs.find((tab) => tab === search.giftTab) ?? "tous",
    category: search.giftCategory || null,
    maxBudget: search.giftBudget == null || !Number.isFinite(search.giftBudget) ? null : Math.max(0, search.giftBudget),
    query: search.giftQuery ?? "",
    onlyFavorites: search.giftFavorites ?? false,
    sort: sorts.find((sort) => sort === search.giftSort) ?? "guide",
  };
}

export function giftFilterToSearch(filter: GiftFilterState) {
  return {
    ...(filter.tab !== GIFT_NO_FILTER.tab ? { giftTab: filter.tab } : {}),
    ...(filter.category ? { giftCategory: filter.category } : {}),
    ...(filter.maxBudget !== null ? { giftBudget: filter.maxBudget } : {}),
    ...(filter.query ? { giftQuery: filter.query } : {}),
    ...(filter.onlyFavorites ? { giftFavorites: true } : {}),
    ...(filter.sort !== GIFT_NO_FILTER.sort ? { giftSort: filter.sort } : {}),
  };
}