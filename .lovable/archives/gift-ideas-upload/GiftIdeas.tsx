import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  BUDGET_STEPS,
  DEFAULT_WHATSAPP_NUMBER,
  NO_FILTER,
  buildGiftMessage,
  categoriesOf,
  filterIdeas,
  formatPrice,
  formatPriceRange,
  groupByCategory,
  tabsFor,
  whatsappLink,
  type GiftFilter,
  type GiftIdea,
  type GiftTab,
} from "@/lib/mdn-gifts-core";
import { GIFTS_KEY, fetchVisibleIdeas, fetchWhatsAppNumber } from "@/lib/mdn-gifts";

type Props = {
  /** Si la personne est connectée au jeu, son nom et sa classe sont ajoutés au message WhatsApp. */
  participant?: { name: string; className?: string | null } | null;
  /** Titre de la section ; mettre false pour le masquer (si la page a déjà son propre titre). */
  heading?: boolean;
};

const LAV = "#d8c0fa";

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
 * Galerie des idées cadeaux, visible par tout le monde, rangée comme le guide : pour elle / pour lui / pour tous /
 * combinaisons, catégories, budget, coups de cœur et recherche. À placer dans la page /marche-de-noel :
 *   <GiftIdeas participant={me ? { name: me.full_name, className: me.class_name } : null} />
 */
export function GiftIdeas({ participant, heading = true }: Props) {
  const ideas = useQuery({ queryKey: [...GIFTS_KEY, "visible"], queryFn: fetchVisibleIdeas });
  const number = useQuery({ queryKey: [...GIFTS_KEY, "number"], queryFn: fetchWhatsAppNumber, staleTime: 60_000 });
  const wa = number.data ?? DEFAULT_WHATSAPP_NUMBER;
  const [filter, setFilter] = useState<GiftFilter>(NO_FILTER);
  const all = ideas.data ?? [];

  const tabs = useMemo(() => tabsFor(all), [all]);
  // Les catégories proposées dépendent de l'onglet choisi.
  const inTab = useMemo(() => filterIdeas(all, { ...NO_FILTER, tab: filter.tab }), [all, filter.tab]);
  const categories = useMemo(() => categoriesOf(inTab), [inTab]);
  const results = useMemo(() => filterIdeas(all, filter), [all, filter]);
  const groups = useMemo(() => groupByCategory(results), [results]);
  const hasFavorites = all.some((i) => i.is_favorite);
  const filtered = filter.category !== null || filter.maxBudget !== null || filter.query.trim() !== "" || filter.onlyFavorites || filter.tab !== "tous";

  const set = (patch: Partial<GiftFilter>) => setFilter((f) => ({ ...f, ...patch }));
  const setTab = (tab: GiftTab) => set({ tab, category: null });

  return (
    <section aria-labelledby="mdn-gifts-title" className="w-full text-white">
      {heading && (
        <div className="mb-4 text-center">
          <h2 id="mdn-gifts-title" className="text-3xl font-black uppercase leading-tight">
            🎁 Idées <span style={{ color: LAV }}>cadeaux</span>
          </h2>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-snug opacity-85">
            Pas d’inspiration ? Choisis pour qui, ton budget, et appuie sur « Je suis intéressé(e) » pour nous écrire sur WhatsApp.
          </p>
        </div>
      )}

      {ideas.isLoading ? (
        <div className="grid grid-cols-2 gap-3" aria-busy="true">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-60 animate-pulse rounded-2xl bg-white/10" />
          ))}
        </div>
      ) : ideas.error ? (
        <div className="rounded-2xl bg-black/25 p-4 text-center text-sm">
          Impossible de charger les idées pour le moment.{" "}
          <button className="font-bold underline" onClick={() => ideas.refetch()}>
            Réessayer
          </button>
        </div>
      ) : !all.length ? (
        <p className="rounded-2xl bg-black/25 p-4 text-center text-sm opacity-90">Les idées cadeaux arrivent bientôt.</p>
      ) : (
        <div className="space-y-3">
          <input
            type="search"
            value={filter.query}
            onChange={(e) => set({ query: e.target.value })}
            placeholder="Chercher une idée (bracelet, mug, chocolat…)"
            aria-label="Chercher une idée cadeau"
            className="w-full rounded-xl border border-white/30 bg-white/10 px-4 py-3 text-sm text-white outline-none placeholder:text-white/55 focus:border-[#d8c0fa]"
          />

          {tabs.length > 1 && (
            <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Pour qui ?">
              <Chip active={filter.tab === "tous"} onClick={() => setTab("tous")}>
                Tout ({all.length})
              </Chip>
              {tabs.map((t) => (
                <Chip key={t.tab} active={filter.tab === t.tab} onClick={() => setTab(t.tab)}>
                  {t.label} ({t.count})
                </Chip>
              ))}
            </div>
          )}

          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" aria-label="Budget">
            <Chip active={filter.maxBudget === null} onClick={() => set({ maxBudget: null })}>
              Tous budgets
            </Chip>
            {BUDGET_STEPS.map((b) => (
              <Chip key={b} active={filter.maxBudget === b} onClick={() => set({ maxBudget: filter.maxBudget === b ? null : b })}>
                Jusqu’à {formatPrice(b)}
              </Chip>
            ))}
            {hasFavorites && (
              <Chip active={filter.onlyFavorites} onClick={() => set({ onlyFavorites: !filter.onlyFavorites })}>
                ⭐ Coups de cœur
              </Chip>
            )}
          </div>

          {categories.length > 1 && (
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

          <p className="text-xs opacity-75" aria-live="polite">
            {results.length} idée{results.length > 1 ? "s" : ""}
            {filtered && (
              <>
                {" · "}
                <button className="font-bold underline" onClick={() => setFilter(NO_FILTER)}>
                  tout afficher
                </button>
              </>
            )}
          </p>

          {!results.length ? (
            <p className="rounded-2xl bg-black/25 p-4 text-center text-sm">
              Aucune idée ne correspond.{" "}
              <button className="font-bold underline" onClick={() => setFilter(NO_FILTER)}>
                Réinitialiser les filtres
              </button>
            </p>
          ) : (
            <div className="space-y-5">
              {groups.map((g) => (
                <div key={g.category ?? "_"} className="space-y-2">
                  {g.category && <h3 className="text-sm font-extrabold uppercase tracking-wide" style={{ color: LAV }}>{g.category}</h3>}
                  <ul className="grid grid-cols-2 gap-3">
                    {g.items.map((idea) => (
                      <IdeaCard key={idea.id} idea={idea} whatsapp={wa} participant={participant} />
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function IdeaCard({ idea, whatsapp, participant }: { idea: GiftIdea; whatsapp: string; participant: Props["participant"] }) {
  const message = buildGiftMessage({
    title: idea.title,
    price_min: idea.price_min,
    price_max: idea.price_max,
    price_approx: idea.price_approx,
    participantName: participant?.name,
    participantClass: participant?.className,
  });
  const price = formatPriceRange(idea.price_min, idea.price_max, idea.price_approx);
  const combo = idea.kind === "combinaison";
  return (
    <li className="flex flex-col overflow-hidden rounded-2xl border border-white/25 bg-white/10">
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-gradient-to-br from-[#f6c1d0] to-[#e79ab4]">
        {idea.photo_url ? (
          <img src={idea.photo_url} alt={idea.title} loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-5xl" aria-hidden>
            {combo ? "🎀" : "🎁"}
          </div>
        )}
        {idea.is_favorite && (
          <span className="absolute left-2 top-2 rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase" style={{ background: "#ffd84d", color: "#111" }}>
            ⭐ Coup de cœur
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-3">
        <p className="text-sm font-extrabold leading-tight">{idea.title}</p>
        {idea.description && <p className="text-xs leading-snug opacity-80">{idea.description}</p>}
        <div className="flex flex-wrap items-center gap-1.5">
          {price && (
            <span className="rounded-full px-2.5 py-0.5 text-[11px] font-bold" style={{ background: "#2d6a1f" }}>
              {price}
            </span>
          )}
          {combo && <span className="text-[11px] opacity-75">Budget indicatif</span>}
          {idea.stand && <span className="text-[11px] opacity-75">Stand : {idea.stand}</span>}
        </div>
        <a
          href={whatsappLink(whatsapp, message)}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-auto block rounded-xl px-2 py-2.5 text-center text-[13px] font-extrabold active:scale-95"
          style={{ background: LAV, color: "#111" }}
        >
          Je suis intéressé(e)
        </a>
      </div>
    </li>
  );
}
