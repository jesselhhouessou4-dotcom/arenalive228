import { createFileRoute } from "@tanstack/react-router";
import { AdminGate } from "@/components/admin-ui";
import { AdminConvaincre } from "@/components/AdminConvaincre";

export const Route = createFileRoute("/_authenticated/admin/convaincre")({
  head: () => ({
    meta: [
      { title: "Admin — Convaincre la majorité" },
      { name: "description", content: "Pilotage de la partie, questions et réglages." },
    ],
  }),
  component: () => (
    <AdminGate>
      <AdminConvaincre />
    </AdminGate>
  ),
});
