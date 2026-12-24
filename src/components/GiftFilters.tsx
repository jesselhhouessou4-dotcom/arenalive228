import { useCallback, useMemo } from "react";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { giftFilterFromSearch, giftFilterToSearch } from "@/lib/gift-filter-search";
import {
  GIFT_NO_FILTER,
  GIFT_SORT_LABEL,
  filterGiftIdeas,
  giftBudgetBounds,
  giftCategories,
  giftFavorites,
  giftPrice,
  giftTabs,
  groupGiftsByCategory,
  isGiftFiltered,
  type FilterableIdea,
  type GiftFilterState,
  type GiftGroup,
  type GiftSort,
  type GiftTab,
} from "@/lib/gift-filters";

const LAV = "#d8c0fa";

/**
 * Hook des filtres : donne la liste filtrée (results), les groupes par catégorie (groups) et tout ce qu'il faut pour
 * afficher la barre de filtres. À utiliser dans ta galerie existante, sans changer tes cartes :
 *
 *   const f = useGiftFilters(ideas.data ?? []);
 *   <GiftFilterBar f={f} />
 *   {f.groups.map((g) => ( …tes cartes avec g.items… ))}
 */
export function useGiftFilters<T extends FilterableIdea>(ideas: T[], from: "/idees-cadeaux" | "/admin/idees-cadeaux" = "/idees-cadeaux") {
  const search = useSearch({ strict: false });
  const navigate = useNavigate({ from });
  const filter = useMemo(() => giftFilterFromSearch(search), [search]);
  const setFilter = useCallback((next: GiftFilterState) => {
    void navigate({
      to: ".",
      replace: true,
      resetScroll: false,
      search: (previous) => {
        const { giftTab, giftCategory, giftBudget, giftQuery, giftFavorites, giftSort, ...other } = previous;
        return { ...other, ...giftFilterToSearch(next) };
      },
    });
  }, [navigate]);
  const set = useCallback((patch: Partial<GiftFilterState>) => setFilter({ ...filter, ...patch }), [filter, setFilter]);
  const reset = useCallback(() => setFilter(GIFT_NO_FILTER), [setFilter]);
  const setTab = useCallback((tab: GiftTab) => setFilter({ ...filter, tab, category: null }), [filter, setFilter]);

  const tabs = useMemo(() => giftTabs(ideas), [ideas]);
  // Les catégories proposées dépendent de l'onglet choisi.
  const inTab = useMemo(() => filterGiftIdeas(ideas, { ...GIFT_NO_FILTER, tab: filter.tab }), [ideas, filter.tab]);
  const categories = useMemo(() => giftCategories(inTab), [inTab]);
  const results = useMemo(() => filterGiftIdeas(ideas, filter), [ideas, filter]);
  const groups: GiftGroup<T>[] = useMemo(() => groupGiftsByCategory(results), [results]);
  const bounds = useMemo(() => giftBudgetBounds(ideas), [ideas]);
  const favorites = useMemo(
    () => (filter.tab === "combinaison" ? [] : giftFavorites(filterGiftIdeas(ideas, { ...GIFT_NO_FILTER, tab: filter.tab, maxBudget: filter.maxBudget }))),
    [ideas, filter.tab, filter.maxBudget],
  );
  const hasFavorites = useMemo(() => ideas.some((i) => i.is_favorite), [ideas]);

  return { filter, set, setTab, reset, tabs, categories, results, groups, bounds, favorites, hasFavorites, total: ideas.length, filtered: isGiftFiltered(filter) };
}

export type GiftFilters<T extends FilterableIdea = FilterableIdea> = ReturnType<typeof useGiftFilters<T>>;

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className="shrink-0 rounded-full border px-3.5 py-1.5 text-[13px] font-bold transition active:scale-95"
      style={active ? { background: LAV, color: "#111", borderColor: LAV } : { background: "transparent", color: "#fff", borderColor: "#ffffff55" }}
    >
      {children}
    </button>
  );
}

/**
 * Barre de filtres du guide : recherche, onglets (pour elle / lui / tous / combinaisons), budget, coups de cœur,
 * catégories, suggestions préférées, tri par prix et compteur. Couleurs en dur pour le fond rouge de l'événement.
 */
export function GiftFilterBar<T extends FilterableIdea>({ f }: { f: GiftFilters<T> }) {
  const { filter, set, setTab, reset, tabs, categories, results, bounds, favorites, hasFavorites, total, filtered } = f;
  if (total === 0) return null;

  return (
    <div className="space-y-3 text-white">
      <input
        type="search"
        value={filter.query}
        onChange={(e) => set({ query: e.target.value })}
        placeholder="Chercher une idée (bracelet, mug, chocolat…)"
        aria-label="Chercher une idée cadeau"
        className="w-full rounded-xl border border-white/30 bg-white/10 px-4 py-3 text-sm text-white outline-none placeholder:text-white/55 focus:border-[#d8c0fa]"
      />

      {tabs.length > 0 && (
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label="Pour qui ?">
          <Chip active={filter.tab === "tous"} onClick={() => setTab("tous")}>
            Tout ({total})
          </Chip>
          {tabs.map((t) => (
            <Chip key={t.tab} active={filter.tab === t.tab} onClick={() => setTab(t.tab)}>
              {t.label} ({t.count})
            </Chip>
          ))}
        </div>
      )}

      <div className="rounded-xl border border-white/25 bg-white/10 px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="gift-budget" className="text-[13px] font-bold">
            Mon budget
          </label>
          <span className="text-[13px] font-extrabold" style={{ color: LAV }}>
            {filter.maxBudget === null ? `Tous budgets (jusqu’à ${giftPrice(bounds.max)})` : `Jusqu’à ${giftPrice(filter.maxBudget)}`}
          </span>
        </div>
        <input
          id="gift-budget"
          type="range"
          min={bounds.min}
          max={bounds.max}
          step={bounds.step}
          value={filter.maxBudget ?? bounds.max}
          onChange={(e) => {
            const v = Number(e.target.value);
            set({ maxBudget: v >= bounds.max ? null : v });
          }}
          className="mt-2 w-full accent-[#d8c0fa]"
          aria-label="Budget maximum en FCFA"
        />
        <div className="flex justify-between text-[11px] opacity-70">
          <span>{giftPrice(bounds.min)}</span>
          <span>{giftPrice(bounds.max)}</span>
        </div>
      </div>

      {hasFavorites && (
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          <Chip active={filter.onlyFavorites} onClick={() => set({ onlyFavorites: !filter.onlyFavorites })}>
            ⭐ Coups de cœur seulement
          </Chip>
        </div>
      )}

      {categories.length > 0 && (
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" aria-label="Catégories">
          <Chip active={filter.category === null} onClick={() => set({ category: null })}>
            Toutes catégories
          </Chip>
          {categories.map((c) => (
            <Chip key={c} active={filter.category === c} onClick={() => set({ category: filter.category === c ? null : c })}>
              {c}
            </Chip>
          ))}
        </div>
      )}

      {favorites.length > 0 && !filter.onlyFavorites && filter.query.trim() === "" && (
        <div className="rounded-xl border border-[#ffd84d]/60 bg-[#ffd84d]/10 p-3">
          <p className="mb-2 text-[13px] font-extrabold" style={{ color: "#ffd84d" }}>
            ⭐ Nos suggestions préférées
          </p>
          <div className="flex flex-wrap gap-2">
            {favorites.map((x) => (
              <button
                key={x.id}
                type="button"
                onClick={() => set({ query: x.title, category: null })}
                className="rounded-full border border-white/40 px-3 py-1 text-xs font-bold active:scale-95"
              >
                {x.title}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="flex items-center justify-between gap-2">
        <p className="text-xs opacity-75" aria-live="polite">
          {results.length} idée{results.length > 1 ? "s" : ""}
          {filtered && (
            <>
              {" · "}
              <button type="button" className="font-bold underline" onClick={reset}>
                tout afficher
              </button>
            </>
          )}
        </p>
        <label className="flex items-center gap-1.5 text-xs">
          <span className="opacity-75">Trier</span>
          <select
            value={filter.sort}
            onChange={(e) => set({ sort: e.target.value as GiftSort })}
            className="rounded-lg border border-white/30 bg-[#5e080c] px-2 py-1 text-xs font-bold text-white"
            aria-label="Trier les idées"
          >
            {(Object.keys(GIFT_SORT_LABEL) as GiftSort[]).map((k) => (
              <option key={k} value={k}>
                {GIFT_SORT_LABEL[k]}
              </option>
            ))}
          </select>
        </label>
      </div>

      {results.length === 0 && (
        <p className="rounded-2xl bg-black/25 p-4 text-center text-sm">
          Aucune idée ne correspond.{" "}
          <button type="button" className="font-bold underline" onClick={reset}>
            Réinitialiser les filtres
          </button>
        </p>
      )}
    </div>
  );
}
