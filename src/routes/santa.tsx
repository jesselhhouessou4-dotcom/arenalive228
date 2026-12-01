import { createFileRoute } from "@tanstack/react-router";
import { SantaStudentApp } from "@/components/StudentApp";

export const Route = createFileRoute("/santa")({
  head: () => ({
    meta: [
      { title: "You Are Santa — Père Noël secret" },
      { name: "description", content: "Connecte-toi avec ta classe et découvre à qui tu offres un cadeau." },
      { property: "og:title", content: "You Are Santa" },
      { property: "og:description", content: "Le jeu du Père Noël secret de ta classe." },
    ],
  }),
  component: SantaStudentApp,
});
