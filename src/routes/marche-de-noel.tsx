import { createFileRoute } from "@tanstack/react-router";
import { MarcheDeNoelApp } from "@/components/MarcheDeNoel";

export const Route = createFileRoute("/marche-de-noel")({
  head: () => ({
    meta: [
      { title: "Le tirage du Marché de Noël" },
      {
        name: "description",
        content: "Inscris-toi, prépare tes 3 indices et retrouve ta personne mystère.",
      },
      { property: "og:title", content: "Le tirage du Marché de Noël" },
      {
        property: "og:description",
        content: "Inscris-toi et retrouve ta personne mystère grâce à 3 indices.",
      },
      { name: "theme-color", content: "#8a0f14" },
    ],
  }),
  component: MarcheDeNoelApp,
});
