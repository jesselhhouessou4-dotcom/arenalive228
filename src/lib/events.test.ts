import { describe, expect, it } from "vitest";
import {
  eventPhase,
  eventThemeStyle,
  fromLocalInput,
  joinState,
  logoPathFromUrl,
  readableTextColor,
  splitEvents,
  toLocalInput,
  validateEventForm,
  validateLogoFile,
} from "./events";

const NOW = new Date("2026-12-10T12:00:00Z");
const ev = (starts_at: string, ends_at: string | null) => ({ starts_at, ends_at });

describe("phases d'un événement", () => {
  it("à venir, en cours, terminé", () => {
    expect(eventPhase(ev("2026-12-20T00:00:00Z", null), NOW)).toBe("a_venir");
    expect(eventPhase(ev("2026-12-01T00:00:00Z", "2026-12-25T23:59:59Z"), NOW)).toBe("en_cours");
    expect(eventPhase(ev("2026-11-01T00:00:00Z", "2026-11-02T00:00:00Z"), NOW)).toBe("termine");
  });
  it("sans date de fin, l'événement dure 24 h", () => {
    expect(eventPhase(ev("2026-12-10T08:00:00Z", null), NOW)).toBe("en_cours");
    expect(eventPhase(ev("2026-12-08T08:00:00Z", null), NOW)).toBe("termine");
  });
  it("splitEvents range chaque groupe dans le bon ordre", () => {
    const list = [
      ev("2026-12-30T00:00:00Z", null),
      ev("2026-12-15T00:00:00Z", null),
      ev("2026-12-01T00:00:00Z", "2026-12-25T00:00:00Z"),
      ev("2026-11-01T00:00:00Z", "2026-11-03T00:00:00Z"),
      ev("2026-11-10T00:00:00Z", "2026-11-12T00:00:00Z"),
    ];
    const r = splitEvents(list, NOW);
    expect(r.enCours).toHaveLength(1);
    expect(r.aVenir.map((e) => e.starts_at)).toEqual(["2026-12-15T00:00:00Z", "2026-12-30T00:00:00Z"]);
    expect(r.termines.map((e) => e.starts_at)).toEqual(["2026-11-10T00:00:00Z", "2026-11-01T00:00:00Z"]);
  });
});

describe("couleurs", () => {
  it("texte lisible sur fond clair ou sombre", () => {
    expect(readableTextColor("#d8c0fa")).toBe("#111111");
    expect(readableTextColor("#1a1b1d")).toBe("#ffffff");
  });
  it("une couleur invalide retombe sur la palette Vioum", () => {
    const t = eventThemeStyle({ color_primary: "rouge", color_secondary: "#d8c0fa", color_background: "#1a1b1d" });
    expect(t["--ev-primary"]).toBe("#8c79d3");
    expect(t["--ev-secondary"]).toBe("#d8c0fa");
  });
});

describe("inscription", () => {
  const base = { ...ev("2026-12-20T00:00:00Z", null), kind: "standard" as const, registration_enabled: true, max_participants: 2 };
  const ok = { loggedIn: true, blocked: false, alreadyRegistered: false };
  it("autorisée quand tout est bon", () => {
    expect(joinState(base, 1, ok, NOW).canJoin).toBe(true);
  });
  it("refusée : non connecté, bloqué, fermé, complet, terminé, déjà inscrit", () => {
    expect(joinState(base, 0, { ...ok, loggedIn: false }, NOW).canJoin).toBe(false);
    expect(joinState(base, 0, { ...ok, blocked: true }, NOW).reason).toBe("Ton compte est bloqué.");
    expect(joinState({ ...base, registration_enabled: false }, 0, ok, NOW).reason).toBe("Les inscriptions sont fermées.");
    expect(joinState(base, 2, ok, NOW).reason).toBe("Cet événement est complet.");
    expect(joinState({ ...base, ...ev("2026-11-01T00:00:00Z", "2026-11-02T00:00:00Z") }, 0, ok, NOW).reason).toBe("Cet événement est terminé.");
    expect(joinState(base, 0, { ...ok, alreadyRegistered: true }, NOW).canJoin).toBe(false);
  });
  it("YOU ARE SANTA se joue sur sa propre page", () => {
    expect(joinState({ ...base, kind: "santa" }, 0, ok, NOW).canJoin).toBe(false);
  });
});

describe("formulaire et logo", () => {
  const good = {
    title: "Soirée jeux",
    starts_at: "2026-12-20T18:00",
    ends_at: "2026-12-20T22:00",
    color_primary: "#8c79d3",
    color_secondary: "#d8c0fa",
    color_background: "#1a1b1d",
    max_participants: "",
  };
  it("accepte un formulaire correct", () => {
    expect(validateEventForm(good)).toBeNull();
  });
  it("refuse les erreurs courantes", () => {
    expect(validateEventForm({ ...good, title: " a " })).not.toBeNull();
    expect(validateEventForm({ ...good, starts_at: "" })).not.toBeNull();
    expect(validateEventForm({ ...good, ends_at: "2026-12-20T10:00" })).toBe("La fin doit être après le début.");
    expect(validateEventForm({ ...good, color_primary: "violet" })).toBe("Une des couleurs est invalide.");
    expect(validateEventForm({ ...good, max_participants: "0" })).not.toBeNull();
    expect(validateEventForm({ ...good, max_participants: "12" })).toBeNull();
  });
  it("conversion de dates aller-retour", () => {
    const iso = fromLocalInput("2026-12-20T18:30");
    expect(iso).not.toBeNull();
    expect(toLocalInput(iso)).toBe("2026-12-20T18:30");
    expect(fromLocalInput("")).toBeNull();
  });
  it("logo : types et taille", () => {
    expect(validateLogoFile({ type: "image/png", size: 1000 })).toBeNull();
    expect(validateLogoFile({ type: "image/svg+xml", size: 1000 })).not.toBeNull();
    expect(validateLogoFile({ type: "image/png", size: 3 * 1024 * 1024 })).not.toBeNull();
  });
  it("chemin du logo à partir de son URL publique", () => {
    expect(logoPathFromUrl("https://x.supabase.co/storage/v1/object/public/event-logos/a%20b/c.png")).toBe("a b/c.png");
    expect(logoPathFromUrl("https://autre.site/logo.png")).toBeNull();
    expect(logoPathFromUrl(null)).toBeNull();
  });
});
