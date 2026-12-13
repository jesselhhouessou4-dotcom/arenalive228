// YOU ARE SANTA (Vioum) — types et fonctions pures (sans appel réseau, testables seules).
export const MAX_CLASS_SIZE = 70;
export const DEFAULT_BUDGET_FCFA = 500;
/** Heure locale de Lomé = UTC (pas d'heure d'été au Togo). */
export const LOME_TZ = "Africa/Lome";

// ───────────────────────────── Types ─────────────────────────────
export type RoundKind = "semaine" | "noel";
export type RoundState = "a_venir" | "ouvert" | "tire" | "pas_pret";

export type SantaClass = { id: string; name: string; join_code: string; created_at: string };
export type SantaStudent = { id: string; class_id: string; full_name: string; active: boolean; claimed_at: string | null; invite_code?: string | null };
export type SantaRound = {
  id: string;
  label: string;
  kind: RoundKind;
  opens_at: string;
  gift_on: string | null;
  budget_fcfa: number | null;
};
export type RoundDraft = Omit<SantaRound, "id">;

export type MyRound = SantaRound & { state: RoundState; recipient: string | null };
export type MyDashboard = {
  student: { id: string; full_name: string; class_name: string };
  rounds: MyRound[];
  now: string;
};
export type RevealResult = { round_id: string; label: string; kind: RoundKind; budget_fcfa: number | null; gift_on: string | null; recipient: string };
export type RosterEntry = { id: string; full_name: string; claimed: boolean };
export type LoginResult =
  | { ok: true; token: string; student_id: string; full_name: string; class_id: string; class_name: string; first_login: boolean }
  | { ok: false; error: "pin_format" | "code_classe" | "code_invitation" | "introuvable" | "pin" | "verrouille"; remaining?: number; until?: string };

// ───────────────────────── Erreurs lisibles ─────────────────────────
export function santaErr(e: unknown): string {
  const m = typeof e === "object" && e !== null && "message" in e ? String((e as { message: unknown }).message) : String(e);
  if (m.includes("row-level security") || m.includes("permission denied")) return "Action non autorisée.";
  if (m.includes("santa_classes_name_uq")) return "Une classe porte déjà ce nom.";
  if (m.includes("santa_students_class_name_uq")) return "Un de ces noms existe déjà dans la classe.";
  if (m.includes("Could not find the function") || m.includes("does not exist"))
    return "Le module n'est pas installé : exécute d'abord le fichier SQL 0007_you_are_santa.sql dans Supabase.";
  return m;
}

export function loginErrorMessage(r: Extract<LoginResult, { ok: false }>): string {
  switch (r.error) {
    case "pin_format":
      return "Ton code personnel doit contenir 4 à 6 chiffres.";
    case "code_invitation":
      return "Code d'invitation incorrect. Demande le tien à ton admin.";
    case "code_classe":
      return "Le code de classe est incorrect.";
    case "introuvable":
      return "Nom introuvable. Préviens ton admin.";
    case "pin":
      return r.remaining ? `Code incorrect. Il te reste ${r.remaining} essai${r.remaining > 1 ? "s" : ""}.` : "Code incorrect. Trop d'essais : réessaie dans 10 minutes.";
    case "verrouille":
      return "Trop d'essais. Réessaie dans quelques minutes (ou demande à ton admin de réinitialiser ton code).";
  }
}

// ───────────────────────── Lecture d'une liste de classe ─────────────────────────
/** Nettoie une liste collée (une personne par ligne) : numéros, puces, espaces, doublons. */
export function parseRoster(text: string): { names: string[]; duplicates: string[]; ignored: number } {
  const seen = new Set<string>();
  const names: string[] = [];
  const duplicates: string[] = [];
  let ignored = 0;
  for (const rawLine of text.split(/\r?\n|;/)) {
    let line = rawLine
      .replace(/\t+/g, " ")
      .replace(/^\s*(?:\d+\s*[.)\-–:]|[-•*·▪●])\s*/, "") // « 12. », « 12) », « - », « • »
      .replace(/^\s*\d+\s+(?=\D)/, "") // « 12 Nom Prénom » (numéro seul en tête)
      .replace(/[,\s]+$/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!line) continue;
    if (line.length < 2 || line.length > 80 || /^\d+$/.test(line)) {
      ignored++;
      continue;
    }
    const key = line.normalize("NFC").toLowerCase();
    if (seen.has(key)) {
      duplicates.push(line);
      continue;
    }
    seen.add(key);
    names.push(line);
  }
  return { names, duplicates, ignored };
}

// ───────────────────────── Calendrier des tours ─────────────────────────
const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const parseYmd = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1));
};

/** Prochain jour de cours (lundi–vendredi) strictement après la date donnée. */
export function nextSchoolDay(date: string): string {
  const d = parseYmd(date);
  do d.setUTCDate(d.getUTCDate() + 1);
  while (d.getUTCDay() === 0 || d.getUTCDay() === 6);
  return ymd(d);
}

const DAY_FMT = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
export function longDate(date: string): string {
  return DAY_FMT.format(parseYmd(date));
}
export function shortWhen(iso: string): string {
  return new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: LOME_TZ }).format(new Date(iso));
}

export type CalendarInput = {
  start: string; // YYYY-MM-DD (premier jour possible)
  end: string; // dernier jour de cours
  weekdays: number[]; // 1 = lundi … 5 = vendredi
  time: string; // HH:MM (heure de Lomé) d'ouverture du tirage
  budget: number;
  noel?: { date: string; opensOn: string; time: string } | null; // tirage spécial Noël (budget libre)
};

export function buildRounds(input: CalendarInput): RoundDraft[] {
  const out: RoundDraft[] = [];
  if (!input.start || !input.end || input.end < input.start) return out;
  const stop = parseYmd(input.end);
  for (let d = parseYmd(input.start); d <= stop; d.setUTCDate(d.getUTCDate() + 1)) {
    if (!input.weekdays.includes(d.getUTCDay())) continue;
    const date = ymd(d);
    out.push({
      label: `Tirage du ${longDate(date)}`,
      kind: "semaine",
      opens_at: `${date}T${input.time}:00+00:00`,
      gift_on: nextSchoolDay(date),
      budget_fcfa: input.budget,
    });
  }
  if (input.noel) {
    out.push({
      label: "Cadeau de Noël",
      kind: "noel",
      opens_at: `${input.noel.opensOn}T${input.noel.time}:00+00:00`,
      gift_on: input.noel.date,
      budget_fcfa: null, // budget libre
    });
  }
  return out;
}

export function budgetLabel(budget: number | null): string {
  return budget == null ? "Budget libre" : `${budget.toLocaleString("fr-FR")} F max`;
}

/** Code de classe lisible : 8 caractères hexadécimaux en majuscules (même format que la base). */
export function randomJoinCode(): string {
  const a = new Uint8Array(4);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
}

/** Message prêt à coller dans le groupe WhatsApp d'une classe. */
export function shareMessage(className: string, code: string, origin: string): string {
  return [
    `🎅 YOU ARE SANTA — ${className}`,
    ``,
    `Le jeu de Noël de Vioum commence ! Chaque lundi, mercredi et vendredi, tu tires le nom d'un camarade de ta classe et tu lui offres une petite attention (500 F max).`,
    ``,
    `1️⃣ Ouvre : ${origin}/santa`,
    `2️⃣ Choisis ta classe et entre le code de classe : ${code}`,
    `3️⃣ Choisis ton nom et crée ton code personnel (4 à 6 chiffres)`,
    ``,
    `Garde ton tirage secret ! 🤫`,
  ].join("\n");
}
