import { createFileRoute } from "@tanstack/react-router";
import { AdminGate, BackLink } from "@/components/admin-ui";
import { GiftIdeasAdmin } from "@/components/GiftIdeasAdmin";

export const Route = createFileRoute("/_authenticated/admin/idees-cadeaux")({
  head: () => ({ meta: [{ title: "Admin — idées cadeaux" }, { name: "description", content: "Gestion des idées cadeaux du Marché de Noël." }] }),
  component: () => (
    <AdminGate>
      <div className="space-y-4">
        <BackLink to="/admin">Espace admin</BackLink>
        <GiftIdeasAdmin />
      </div>
    </AdminGate>
  ),
});
