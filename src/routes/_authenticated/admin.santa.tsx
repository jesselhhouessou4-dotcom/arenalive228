import { createFileRoute } from "@tanstack/react-router";
import { AdminGate } from "@/components/admin-ui";
import { SantaAdminApp } from "@/components/AdminApp";

export const Route = createFileRoute("/_authenticated/admin/santa")({
  head: () => ({ meta: [{ title: "Admin — You Are Santa" }, { name: "description", content: "Classes, calendrier et tirages du Père Noël secret." }] }),
  component: () => (
    <AdminGate>
      <SantaAdminApp />
    </AdminGate>
  ),
});
