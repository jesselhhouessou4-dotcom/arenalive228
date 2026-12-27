import { createFileRoute, Link } from "@tanstack/react-router";
import { giftSearchValidator } from "@/lib/gift-filter-search";
import { GiftIdeas } from "@/components/GiftIdeas";

export const Route = createFileRoute("/idees-cadeaux")({
  validateSearch: giftSearchValidator,
  head: () => ({
    meta: [
      { title: "Idées cadeaux — Tirage du Marché de Noël" },
      { name: "description", content: "Des idées de cadeaux pour le tirage du Marché de Noël LeMAG LBS × Vioum." },
      { property: "og:title", content: "Idées cadeaux — Marché de Noël" },
      { property: "og:description", content: "Des idées de cadeaux pour le tirage du Marché de Noël." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: GiftIdeasPage,
});

/** Page publique autonome (utile si la galerie n'est pas encore intégrée à /marche-de-noel). */
function GiftIdeasPage() {
  return (
    <div className="rounded-3xl px-4 py-6" style={{ background: "linear-gradient(180deg,#8a0f14,#5e080c)" }}>
      <GiftIdeas />
      <div className="mt-6 text-center">
        <Link to="/marche-de-noel" className="text-sm font-bold underline" style={{ color: "#d8c0fa" }}>
          ← Retour au tirage du Marché de Noël
        </Link>
      </div>
    </div>
  );
}
