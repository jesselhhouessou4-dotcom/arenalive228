// LE TIRAGE DU MARCHÉ DE NOËL — types et fonctions pures (sans réseau, testables seules). Testé dans mdn.test.ts.
// Les tables « mdn_* » et les fonctions SQL sont créées par drizzle/migrations/0014_marche_de_noel.sql.

export const MDN_EVENT_PATH = "/marche-de-noel";
export const MDN_TITLE = "Le tirage du Marché de Noël";
/** Couleurs de l'événement (mêmes valeurs que la ligne « events »). */
export const MDN_COLORS = { green: "#2d6a1f", lavender: "#d8c0fa", red: "#8a0f14" } as const;
/** Clôture par défaut : mercredi 16 décembre 2026, 22h00 à Lomé (UTC+0). */
export const MDN_DEFAULT_CLOSES_AT = "2026-12-16T22:00:00Z";
export const MDN_PHOTO_BUCKET = "mdn-photos";
export const MDN_POLL_MS = 30_000;
export const MDN_MIN_PLAYERS = 3;

export const NAME_MIN = 2;
export const NAME_MAX = 80;
export const CLASS_MIN = 2;
export const CLASS_MAX = 40;
export const DESC_MIN = 10;
export const DESC_MAX = 200;

// ───────────────────────────── Types ─────────────────────────────
export type MdnPhase = "ouvert" | "ferme" | "tirage_fait";
export type HintCount = 0 | 1 | 2 | 3;

export type MdnStatus = { phase: MdnPhase; closes_at: string; count: number; now: string };

export type MdnMe = {
  full_name: string;
  class_name: string;
  description: string;
  has_photo: boolean;
  photo_consent: boolean;
  created_at: string;
  phase: MdnPhase;
  closes_at: string;
  hints_unlocked: HintCount;
  in_draw: boolean;
  now: string;
};

/** Réponse de mdn_my_target : les indices verrouillés en sont ABSENTS (le serveur ne les envoie pas). */
export type MdnTarget = {
  draw_done: boolean;
  assigned: boolean;
  hints_unlocked: HintCount;
  hint1_unlocked_at: string | null;
  hint2_unlocked_at: string | null;
  hint3_unlocked_at: string | null;
  hint1?: { description: string; class_name: string };
  hint2?: { full_name: string };
  now: string;
};

export type MdnLoginResult =
  | { ok: true; token: string; full_name: string; class_name: string }
  | {
      ok: false;
      error: "pin_format" | "introuvable" | "pin" | "verrouille";
      remaining?: number;
      until?: string | null;
    };

export type MdnSettings = {
  registration_opens_at: string;
  registration_closes_at: string;
  draw_done_at: string | null;
  hints_unlocked: HintCount;
  hint1_unlocked_at: string | null;
  hint2_unlocked_at: string | null;
  hint3_unlocked_at: string | null;
};

export type MdnParticipantAdmin = {
  id: string;
  full_name: string;
  class_name: string;
  description: string;
  photo_path: string | null;
  photo_consent: boolean;
  created_at: string;
};
export type MdnAssignment = { id: string; giver_id: string; receiver_id: string };

// ───────────────────────────── Phase et compte à rebours ─────────────────────────────
/** Même règle que mdn_phase() en base : tirage fait > ouvert (ouverture ≤ maintenant < clôture) > fermé. */
export function mdnPhase(
  s: { registration_opens_at: string; registration_closes_at: string; draw_done_at: string | null },
  now: Date = new Date(),
): MdnPhase {
  if (s.draw_done_at) return "tirage_fait";
  const t = +now;
  if (t >= +new Date(s.registration_opens_at) && t < +new Date(s.registration_closes_at))
    return "ouvert";
  return "ferme";
}

export type Countdown = {
  done: boolean;
  totalMs: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
};

export function countdownTo(target: string | Date, now: Date = new Date()): Countdown {
  const diff = +new Date(target) - +now;
  if (!Number.isFinite(diff) || diff <= 0)
    return { done: true, totalMs: 0, days: 0, hours: 0, minutes: 0, seconds: 0 };
  const total = Math.floor(diff / 1000);
  return {
    done: false,
    totalMs: diff,
    days: Math.floor(total / 86400),
    hours: Math.floor((total % 86400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  };
}

const p2 = (n: number) => String(n).padStart(2, "0");

/** « 2 j 05 h 03 min 09 s » (les jours n'apparaissent que s'il en reste). */
export function formatCountdown(c: Countdown): string {
  if (c.done) return "Terminé";
  return `${c.days > 0 ? `${c.days} j ` : ""}${p2(c.hours)} h ${p2(c.minutes)} min ${p2(c.seconds)} s`;
}

/** Écart entre l'horloge du serveur et celle de l'appareil, pour que le compte à rebours soit juste même si l'heure du téléphone est fausse. */
export function clockOffsetMs(serverNowIso: string, deviceNow: Date = new Date()): number {
  const t = +new Date(serverNowIso);
  return Number.isFinite(t) ? t - +deviceNow : 0;
}

// ───────────────────────────── Nom dans la description ─────────────────────────────
/** Minuscules sans accents (œ → oe, æ → ae, ß → ss), comme mdn_norm() en base. */
export function normalizeText(s: string): string {
  return s
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .replace(/ß/g, "ss")
    .replace(/[đ]/g, "d")
    .replace(/[ħ]/g, "h")
    .replace(/[ł]/g, "l")
    .replace(/[ø]/g, "o")
    .replace(/[ŧ]/g, "t")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

function words(s: string): string[] {
  return normalizeText(s)
    .split(/[^a-z]+/)
    .filter(Boolean);
}

/** Premier mot du nom (3 lettres ou plus, sans casse ni accents) qui apparaît dans la description ; null s'il n'y en a pas. */
export function findNameInDescription(fullName: string, description: string): string | null {
  const desc = new Set(words(description));
  for (const w of words(fullName)) if (w.length >= 3 && desc.has(w)) return w;
  return null;
}

export const descriptionContainsName = (fullName: string, description: string) =>
  findNameInDescription(fullName, description) !== null;

/** Espaces superflus retirés (comme en base). */
export const cleanSpaces = (s: string) => s.replace(/\s+/g, " ").trim();

// ───────────────────────────── Validation du formulaire ─────────────────────────────
export const isValidPin = (pin: string) => /^[0-9]{4,6}$/.test(pin);

export type RegistrationInput = {
  full_name: string;
  class_name: string;
  description: string;
  pin: string;
  consent: boolean;
  hasPhoto: boolean;
};

/** Message d'erreur en français, ou null si tout est bon. La base refait ces contrôles (elle reste l'arbitre). */
export function validateRegistration(v: RegistrationInput): string | null {
  const name = cleanSpaces(v.full_name);
  const cls = cleanSpaces(v.class_name);
  const desc = cleanSpaces(v.description);
  if (name.length < NAME_MIN || name.length > NAME_MAX)
    return `Ton nom complet doit contenir entre ${NAME_MIN} et ${NAME_MAX} caractères.`;
  if (cls.length < CLASS_MIN || cls.length > CLASS_MAX)
    return `Ta classe doit contenir entre ${CLASS_MIN} et ${CLASS_MAX} caractères.`;
  if (!isValidPin(v.pin)) return "Ton code personnel doit contenir 4 à 6 chiffres.";
  if (desc.length < DESC_MIN || desc.length > DESC_MAX)
    return `Ta description doit contenir entre ${DESC_MIN} et ${DESC_MAX} caractères.`;
  const bad = findNameInDescription(name, desc);
  if (bad) return `Ta description contient ton nom (« ${bad} »). Décris-toi sans écrire ton nom.`;
  if (!v.hasPhoto) return "Ajoute ta photo : c'est l'indice 3.";
  if (!v.consent)
    return "Tu dois accepter que ta photo soit montrée à la personne qui te tire au sort.";
  return null;
}

/** Contrôle de la modification des indices (classe + description). */
export function validateHintsUpdate(
  fullName: string,
  className: string,
  description: string,
): string | null {
  const cls = cleanSpaces(className);
  const desc = cleanSpaces(description);
  if (cls.length < CLASS_MIN || cls.length > CLASS_MAX)
    return `Ta classe doit contenir entre ${CLASS_MIN} et ${CLASS_MAX} caractères.`;
  if (desc.length < DESC_MIN || desc.length > DESC_MAX)
    return `Ta description doit contenir entre ${DESC_MIN} et ${DESC_MAX} caractères.`;
  const bad = findNameInDescription(fullName, desc);
  if (bad) return `Ta description contient ton nom (« ${bad} »). Décris-toi sans écrire ton nom.`;
  return null;
}

// ───────────────────────────── Connexion ─────────────────────────────
export function loginErrorMessage(
  r: Extract<MdnLoginResult, { ok: false }>,
  now: Date = new Date(),
): string {
  switch (r.error) {
    case "pin_format":
      return "Ton code personnel doit contenir 4 à 6 chiffres.";
    case "introuvable":
      return "Nom introuvable. Écris ton nom complet comme à l'inscription.";
    case "pin":
      return r.remaining
        ? `Code incorrect. Il te reste ${r.remaining} essai${r.remaining > 1 ? "s" : ""}.`
        : "Code incorrect. Trop d'essais : réessaie dans 15 minutes.";
    case "verrouille": {
      const left = r.until ? Math.max(1, Math.ceil((+new Date(r.until) - +now) / 60000)) : 15;
      return `Trop d'essais. Réessaie dans ${left} minute${left > 1 ? "s" : ""}.`;
    }
  }
}

/** Traduit les erreurs techniques en phrases claires (les messages de la base sont déjà en français). */
export function mdnErr(e: unknown): string {
  const m =
    typeof e === "object" && e !== null && "message" in e
      ? String((e as { message: unknown }).message)
      : String(e);
  if (m.includes("row-level security") || m.includes("permission denied"))
    return "Action non autorisée.";
  if (m.includes("Could not find the function") || m.includes("does not exist"))
    return "Le module n'est pas installé : exécute d'abord le fichier SQL 0014_marche_de_noel.sql dans Supabase.";
  if (m.includes("Failed to fetch") || m.includes("NetworkError"))
    return "Pas de connexion. Vérifie ton réseau et réessaie.";
  return m;
}

export const isSessionError = (e: unknown) => mdnErr(e).includes("Session expirée");

// ───────────────────────────── Indices ─────────────────────────────
export type AdminHintState = "debloque" | "pret" | "verrouille";

/** État des 3 cartes côté admin : débloqué, prêt (le suivant), verrouillé. Rien n'est « prêt » avant le tirage. */
export function adminHintStates(
  hintsUnlocked: number,
  drawDone: boolean,
): [AdminHintState, AdminHintState, AdminHintState] {
  const state = (n: 1 | 2 | 3): AdminHintState =>
    hintsUnlocked >= n ? "debloque" : drawDone && hintsUnlocked === n - 1 ? "pret" : "verrouille";
  return [state(1), state(2), state(3)];
}

export type PlayerHintState = "debloque" | "verrouille";
export const playerHintStates = (
  hintsUnlocked: number,
): [PlayerHintState, PlayerHintState, PlayerHintState] => [
  hintsUnlocked >= 1 ? "debloque" : "verrouille",
  hintsUnlocked >= 2 ? "debloque" : "verrouille",
  hintsUnlocked >= 3 ? "debloque" : "verrouille",
];

/** Segments de la barre de progression (3 segments). */
export const progressSegments = (hintsUnlocked: number): [boolean, boolean, boolean] => [
  hintsUnlocked >= 1,
  hintsUnlocked >= 2,
  hintsUnlocked >= 3,
];

export const HINT_TITLES = [
  "Indice 1 · description et classe",
  "Indice 2 · nom",
  "Indice 3 · photo",
] as const;

// ───────────────────────────── Tirage (aperçu côté admin) ─────────────────────────────
export const isComplete = (p: { photo_path: string | null }) => !!p.photo_path;

/** Inscrits complets (photo présente) : seuls ceux-là entrent dans le tirage. */
export const completeParticipants = <T extends { photo_path: string | null }>(list: T[]) =>
  list.filter(isComplete);

export const canRunDraw = (completeCount: number, drawDone: boolean) =>
  !drawDone && completeCount >= MDN_MIN_PLAYERS;

/** Les paires forment-elles UN SEUL cycle (chacun donne une fois, reçoit une fois, personne ne se tire) ? Sert de contrôle d'affichage. */
export function isSingleCycle(pairs: { giver_id: string; receiver_id: string }[]): boolean {
  if (pairs.length < 2) return false;
  const next = new Map<string, string>();
  for (const p of pairs) {
    if (p.giver_id === p.receiver_id || next.has(p.giver_id)) return false;
    next.set(p.giver_id, p.receiver_id);
  }
  if (new Set(next.values()).size !== pairs.length) return false;
  const start = pairs[0]!.giver_id;
  let cur = start;
  let steps = 0;
  do {
    const n = next.get(cur);
    if (!n) return false;
    cur = n;
    steps++;
  } while (cur !== start && steps <= pairs.length);
  return steps === pairs.length;
}

/** Lignes du tableau « Qui doit retrouver qui », triées par nom du donneur. */
export function whoFindsWhom<T extends { id: string; full_name: string; class_name: string }>(
  participants: T[],
  assignments: { giver_id: string; receiver_id: string }[],
) {
  const byId = new Map(participants.map((p) => [p.id, p]));
  return assignments
    .map((a) => ({ giver: byId.get(a.giver_id), receiver: byId.get(a.receiver_id) }))
    .filter((r): r is { giver: T; receiver: T } => !!r.giver && !!r.receiver)
    .sort((a, b) => a.giver.full_name.localeCompare(b.giver.full_name, "fr"));
}

// ───────────────────────────── Photo ─────────────────────────────
export const PHOTO_MAX_SIDE = 900;
export const PHOTO_MAX_BYTES = 1.5 * 1024 * 1024;
export const photoPathFor = (participantId: string) => `participants/${participantId}.jpg`;

/** Dimensions après réduction : le plus grand côté ne dépasse pas `max`, jamais d'agrandissement. */
export function fitWithin(
  width: number,
  height: number,
  max: number = PHOTO_MAX_SIDE,
): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (!(longest > 0)) return { width: 0, height: 0 };
  if (longest <= max) return { width, height };
  const k = max / longest;
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) };
}

// ───────────────────────────── Session de l'appareil ─────────────────────────────
const SESSION_KEY = "belbs.mdn.session.v1";
const INTRO_KEY = "belbs.mdn.intro.v1";
export type MdnSession = { token: string; full_name: string; class_name: string };

export function loadSession(): MdnSession | null {
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as MdnSession) : null;
  } catch {
    return null;
  }
}
export function saveSession(s: MdnSession) {
  try {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(s));
  } catch {
    /* navigation privée : on continue sans mémoriser */
  }
}
export function clearSession() {
  try {
    window.localStorage.removeItem(SESSION_KEY);
  } catch {
    /* ignore */
  }
}
/** L'écran d'ouverture n'est montré qu'une fois par session (onglet). */
export const introSeen = () => {
  try {
    return window.sessionStorage.getItem(INTRO_KEY) === "1";
  } catch {
    return false;
  }
};
export const markIntroSeen = () => {
  try {
    window.sessionStorage.setItem(INTRO_KEY, "1");
  } catch {
    /* ignore */
  }
};

// ───────────────────────────── Dates (heure de Lomé = UTC+0, pas d'heure d'été) ─────────────────────────────
export const LOME_TZ = "Africa/Lome";

/** « mercredi 16 décembre à 22 h 00 » (heure de Lomé). */
export function formatLomeLong(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(+d)) return "";
  const date = new Intl.DateTimeFormat("fr-FR", {
    timeZone: LOME_TZ,
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(d);
  const time = new Intl.DateTimeFormat("fr-FR", {
    timeZone: LOME_TZ,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(d);
  return `${date} à ${time.replace(":", " h ")}`;
}

/** « 17 déc., 08:30 » (heure de Lomé). */
export function formatLomeShort(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(+d)) return "";
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: LOME_TZ,
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(d);
}

/** Date ISO → valeur d'un champ « datetime-local » exprimée en heure de Lomé (UTC+0). */
export function toLomeInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(+d) ? "" : d.toISOString().slice(0, 16);
}

/** Valeur d'un champ « datetime-local » (heure de Lomé) → date ISO ; null si vide ou invalide. */
export function fromLomeInput(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const d = new Date(`${value}:00Z`);
  return Number.isNaN(+d) ? null : d.toISOString();
}
