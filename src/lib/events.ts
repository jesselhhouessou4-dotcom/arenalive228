/**
 * Logique pure des événements (sans écran ni base de données) : phases, thème de couleurs,
 * règles d'inscription et conversions de dates. Testée dans events.test.ts.
 */

import type { CSSProperties } from "react";

export type EventStatus = "brouillon" | "publie" | "archive";
export type EventKind = "standard" | "santa" | "marche_noel" | "convaincre";
export type EventPhase = "a_venir" | "en_cours" | "termine";

export type EventLike = {
  starts_at: string;
  ends_at: string | null;
};

export type EventThemeLike = {
  color_primary: string;
  color_secondary: string;
  color_background: string;
};

export const EVENT_STATUS_LABEL: Record<EventStatus, string> = {
  brouillon: "Brouillon",
  publie: "Publié",
  archive: "Archivé",
};

export const EVENT_PHASE_LABEL: Record<EventPhase, string> = {
  a_venir: "À venir",
  en_cours: "En cours",
  termine: "Terminé",
};

/** Palette Vioum par défaut (lavande / violet sur fond sombre). */
export const DEFAULT_EVENT_COLORS = {
  color_primary: "#8c79d3",
  color_secondary: "#d8c0fa",
  color_background: "#1a1b1d",
} as const;

/** Un événement sans date de fin dure 24 h (identique à join_event en base). */
export const DEFAULT_EVENT_DURATION_MS = 24 * 60 * 60 * 1000;

export function eventEnd(ev: EventLike): Date {
  return ev.ends_at ? new Date(ev.ends_at) : new Date(new Date(ev.starts_at).getTime() + DEFAULT_EVENT_DURATION_MS);
}

export function eventPhase(ev: EventLike, now: Date = new Date()): EventPhase {
  if (now < new Date(ev.starts_at)) return "a_venir";
  if (now <= eventEnd(ev)) return "en_cours";
  return "termine";
}

/** Range les événements : en cours (le plus proche de finir d'abord), à venir (le plus proche d'abord), terminés (le plus récent d'abord). */
export function splitEvents<T extends EventLike>(list: T[], now: Date = new Date()) {
  const enCours = list.filter((e) => eventPhase(e, now) === "en_cours").sort((a, b) => +eventEnd(a) - +eventEnd(b));
  const aVenir = list.filter((e) => eventPhase(e, now) === "a_venir").sort((a, b) => +new Date(a.starts_at) - +new Date(b.starts_at));
  const termines = list.filter((e) => eventPhase(e, now) === "termine").sort((a, b) => +eventEnd(b) - +eventEnd(a));
  return { enCours, aVenir, termines };
}

export function isHexColor(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value);
}

/** Renvoie la couleur si elle est valide, sinon la valeur de secours. */
export function safeColor(value: string | null | undefined, fallback: string): string {
  return value && isHexColor(value) ? value : fallback;
}

/** Texte noir ou blanc, selon ce qui se lit le mieux sur la couleur donnée. */
export function readableTextColor(hex: string): "#111111" | "#ffffff" {
  const h = isHexColor(hex) ? hex : "#000000";
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const luminance = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return luminance > 0.4 ? "#111111" : "#ffffff";
}

export type ThemeStyle = CSSProperties & Record<string, string>;

/** Variables de style (couleurs de l'événement) à poser sur un conteneur. */
export function eventThemeStyle(ev: EventThemeLike): ThemeStyle {
  const primary = safeColor(ev.color_primary, DEFAULT_EVENT_COLORS.color_primary);
  const secondary = safeColor(ev.color_secondary, DEFAULT_EVENT_COLORS.color_secondary);
  const background = safeColor(ev.color_background, DEFAULT_EVENT_COLORS.color_background);
  return {
    "--ev-primary": primary,
    "--ev-secondary": secondary,
    "--ev-bg": background,
    "--ev-on-primary": readableTextColor(primary),
    "--ev-on-bg": readableTextColor(background),
  } as ThemeStyle;
}

export type JoinState = { canJoin: boolean; reason: string | null };

/** Un utilisateur peut-il s'inscrire ? (mêmes règles que join_event en base ; la base reste l'arbitre final.) */
export function joinState(
  ev: EventLike & { kind: EventKind; registration_enabled: boolean; max_participants: number | null },
  participants: number,
  opts: { loggedIn: boolean; blocked: boolean; alreadyRegistered: boolean },
  now: Date = new Date(),
): JoinState {
  if (ev.kind !== "standard") return { canJoin: false, reason: "Ce jeu se joue sur sa propre page." };
  if (opts.alreadyRegistered) return { canJoin: false, reason: "Tu es déjà inscrit." };
  if (!opts.loggedIn) return { canJoin: false, reason: "Connecte-toi pour participer." };
  if (opts.blocked) return { canJoin: false, reason: "Ton compte est bloqué." };
  if (!ev.registration_enabled) return { canJoin: false, reason: "Les inscriptions sont fermées." };
  if (eventPhase(ev, now) === "termine") return { canJoin: false, reason: "Cet événement est terminé." };
  if (ev.max_participants != null && participants >= ev.max_participants) return { canJoin: false, reason: "Cet événement est complet." };
  return { canJoin: true, reason: null };
}

/** Date ISO → valeur d'un champ « datetime-local » (heure locale de l'appareil). */
export function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(+d)) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Valeur d'un champ « datetime-local » → date ISO (null si vide ou invalide). */
export function fromLocalInput(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(+d) ? null : d.toISOString();
}

export type EventFormValues = {
  title: string;
  starts_at: string; // valeur datetime-local
  ends_at: string; // valeur datetime-local (peut être vide)
  color_primary: string;
  color_secondary: string;
  color_background: string;
  max_participants: string; // texte (peut être vide)
};

/** Vérifie le formulaire de création / modification ; renvoie un message d'erreur ou null. */
export function validateEventForm(v: EventFormValues): string | null {
  if (v.title.trim().length < 2) return "Le titre doit contenir au moins 2 caractères.";
  if (v.title.trim().length > 100) return "Le titre est trop long (100 caractères maximum).";
  const start = fromLocalInput(v.starts_at);
  if (!start) return "Choisis une date de début.";
  if (v.ends_at) {
    const end = fromLocalInput(v.ends_at);
    if (!end) return "La date de fin est invalide.";
    if (new Date(end) < new Date(start)) return "La fin doit être après le début.";
  }
  for (const c of [v.color_primary, v.color_secondary, v.color_background]) {
    if (!isHexColor(c)) return "Une des couleurs est invalide.";
  }
  if (v.max_participants.trim() !== "") {
    const n = Number(v.max_participants);
    if (!Number.isInteger(n) || n < 1) return "Le nombre maximum de participants doit être un entier positif.";
  }
  return null;
}

/** Types d'image acceptés pour un logo (pas de SVG : il peut contenir du code). */
export const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
export const LOGO_MAX_BYTES = 2 * 1024 * 1024;

export function validateLogoFile(file: { type: string; size: number }): string | null {
  if (!(LOGO_TYPES as readonly string[]).includes(file.type)) return "Le logo doit être une image PNG, JPEG ou WebP.";
  if (file.size > LOGO_MAX_BYTES) return "Le logo est trop lourd (2 Mo maximum).";
  return null;
}

/** Chemin du fichier dans le stockage à partir de son URL publique (null si l'URL n'est pas celle d'un logo). */
export function logoPathFromUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const m = url.match(/\/event-logos\/([^?#]+)/);
  return m?.[1] ? decodeURIComponent(m[1]) : null;
}
