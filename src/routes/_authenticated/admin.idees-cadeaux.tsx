import { createFileRoute } from "@tanstack/react-router";
import { AdminGate, BackLink } from "@/components/admin-ui";
import { giftSearchValidator } from "@/lib/gift-filter-search";
import { GiftIdeasAdmin } from "@/components/GiftIdeasAdmin";

export const Route = createFileRoute("/_authenticated/admin/idees-cadeaux")({
  validateSearch: giftSearchValidator,
  head: () => ({ meta: [
    { title: "Admin — idées cadeaux" },
    { name: "description", content: "Gestion et classement des idées cadeaux du Marché de Noël." },
    { property: "og:title", content: "Admin — idées cadeaux" },
    { property: "og:description", content: "Gestion et classement des idées cadeaux du Marché de Noël." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: () => (
    <AdminGate>
      <div className="space-y-4">
        <BackLink to="/admin">Espace admin</BackLink>
        <GiftIdeasAdmin />
      </div>
    </AdminGate>
  ),
});
