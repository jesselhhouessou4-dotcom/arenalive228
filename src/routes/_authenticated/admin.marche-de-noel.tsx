import { createFileRoute } from "@tanstack/react-router";
import { AdminGate } from "@/components/admin-ui";
import { AdminMarcheDeNoel } from "@/components/AdminMarcheDeNoel";

export const Route = createFileRoute("/_authenticated/admin/marche-de-noel")({
  head: () => ({
    meta: [
      { title: "Admin — Le tirage du Marché de Noël" },
      { name: "description", content: "Inscrits, tirage et déblocage des indices." },
    ],
  }),
  component: () => (
    <AdminGate>
      <AdminMarcheDeNoel />
    </AdminGate>
  ),
});
