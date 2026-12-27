import { useMemo, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { GiftFilterBar, useGiftFilters } from "@/components/GiftFilters";
import { useQuery } from "@tanstack/react-query";
import {
  buildGiftMessage,
  formatPrice,
  whatsappLink,
  DEFAULT_WHATSAPP_NUMBER,
  type GiftIdea,
} from "@/lib/mdn-gifts-core";
import { GIFTS_KEY, fetchVisibleIdeas, fetchWhatsAppNumber } from "@/lib/mdn-gifts";

type Props = {
  /** Si la personne est connectée au jeu, son nom et sa classe sont ajoutés au message WhatsApp. */
  participant?: { name: string; className?: string | null } | null;
  /** Titre de la section ; mettre false pour le masquer (si la page a déjà son propre titre). */
  heading?: boolean;
};

/**
 * Galerie des idées cadeaux, visible par tout le monde. À placer dans la page /marche-de-noel :
 *   <GiftIdeas participant={me ? { name: me.full_name, className: me.class_name } : null} />
 * Couleurs en dur (rouge / vert / lavande) pour s'afficher correctement sur le fond rouge de l'événement.
 */
export function GiftIdeas({ participant, heading = true }: Props) {
  const ideas = useQuery({ queryKey: [...GIFTS_KEY, "visible"], queryFn: fetchVisibleIdeas });
  const number = useQuery({
    queryKey: [...GIFTS_KEY, "number"],
    queryFn: fetchWhatsAppNumber,
    staleTime: 60_000,
  });
  const wa = number.data ?? DEFAULT_WHATSAPP_NUMBER;
  const all = useMemo(() => ideas.data ?? [], [ideas.data]);
  const f = useGiftFilters(all);

  return (
    <section aria-labelledby="mdn-gifts-title" className="w-full text-white">
      {heading && (
        <div className="mb-5 text-center">
          <h2 id="mdn-gifts-title" className="text-3xl font-black uppercase leading-tight">
            🎁 Idées <span style={{ color: "#d8c0fa" }}>cadeaux</span>
          </h2>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-snug opacity-85">
            Pas d’inspiration ? Voici quelques idées. Appuie sur « Je suis intéressé(e) » pour nous
            écrire sur WhatsApp.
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
      ) : !ideas.data?.length ? (
        <p className="rounded-2xl bg-black/25 p-4 text-center text-sm opacity-90">
          Les idées cadeaux arrivent bientôt.
        </p>
      ) : (
        <div className="min-w-0 space-y-5">
          <GiftFilterBar f={f} />
          {f.groups.map((group) => (
            <div key={group.category ?? "_"} className="space-y-2">
              {group.category && (
                <h3
                  className="text-sm font-extrabold uppercase tracking-wide"
                  style={{ color: "#d8c0fa" }}
                >
                  {group.category}
                </h3>
              )}
              <ul className="grid grid-cols-2 gap-3">
                {group.items.map((idea) => (
                  <IdeaCard key={idea.id} idea={idea} whatsapp={wa} participant={participant} />
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function IdeaCard({
  idea,
  whatsapp,
  participant,
}: {
  idea: GiftIdea;
  whatsapp: string;
  participant: Props["participant"];
}) {
  const message = buildGiftMessage({
    title: idea.title,
    price_fcfa: idea.price_fcfa,
    participantName: participant?.name ?? null,
    participantClass: participant?.className ?? null,
  });
  const price = formatPrice(idea.price_fcfa);
  const [open, setOpen] = useState(false);
  return (
    <li className="flex flex-col overflow-hidden rounded-2xl border border-white/25 bg-white/10">
      <div className="aspect-[4/3] w-full overflow-hidden bg-gradient-to-br from-[#f6c1d0] to-[#e79ab4]">
        {idea.photo_url ? (
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label={`Voir la photo de ${idea.title} en entier`}
            className="block h-full w-full cursor-zoom-in"
          >
            <img
              src={idea.photo_url}
              alt={idea.title}
              loading="lazy"
              className="h-full w-full object-cover"
            />
          </button>
        ) : (
          <div className="flex h-full w-full items-center justify-center text-5xl" aria-hidden>
            🎁
          </div>
        )}
      </div>
      {idea.photo_url && (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent className="max-h-[92dvh] w-[calc(100vw-1.5rem)] max-w-xl gap-3 overflow-y-auto border-white/25 bg-[#5e080c] p-3 text-white">
            <DialogTitle className="pr-8 text-base font-extrabold">{idea.title}</DialogTitle>
            <DialogDescription className="sr-only">
              Photo de l’idée cadeau en taille réelle
            </DialogDescription>
            <img
              src={idea.photo_url}
              alt={idea.title}
              className="max-h-[70dvh] w-full rounded-xl object-contain"
            />
            <a
              href={whatsappLink(whatsapp, message)}
              target="_blank"
              rel="noopener noreferrer"
              className="block rounded-xl px-2 py-3 text-center text-sm font-extrabold active:scale-95"
              style={{ background: "#d8c0fa", color: "#111" }}
            >
              Je suis intéressé(e)
            </a>
          </DialogContent>
        </Dialog>
      )}
      <div className="flex flex-1 flex-col gap-1.5 p-3">
        <p className="text-sm font-extrabold leading-tight">{idea.title}</p>
        {idea.description && <p className="text-xs leading-snug opacity-80">{idea.description}</p>}
        <div className="flex flex-wrap items-center gap-1.5">
          {price && (
            <span
              className="rounded-full px-2.5 py-0.5 text-[11px] font-bold"
              style={{ background: "#2d6a1f" }}
            >
              {price}
            </span>
          )}
          {idea.stand && <span className="text-[11px] opacity-75">Stand : {idea.stand}</span>}
        </div>
        <a
          href={whatsappLink(whatsapp, message)}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-auto block rounded-xl px-2 py-2.5 text-center text-[13px] font-extrabold active:scale-95"
          style={{ background: "#d8c0fa", color: "#111" }}
        >
          Je suis intéressé(e)
        </a>
      </div>
    </li>
  );
}
