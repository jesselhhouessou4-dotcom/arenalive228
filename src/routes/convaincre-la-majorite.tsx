import { createFileRoute } from "@tanstack/react-router";
import { ConvaincreMajoriteApp } from "@/components/ConvaincreMajorite";

export const Route = createFileRoute("/convaincre-la-majorite")({
  head: () => ({
    meta: [
      { title: "Convaincre la majorité" },
      {
        name: "description",
        content:
          "Tu préfères ? Vote en secret, défends ton camp et essaie de convaincre la majorité.",
      },
      { property: "og:title", content: "Convaincre la majorité" },
      { property: "og:description", content: "Le jeu des dilemmes entre amis." },
      { name: "theme-color", content: "#1a1b1d" },
    ],
  }),
  component: ConvaincreMajoriteApp,
});
