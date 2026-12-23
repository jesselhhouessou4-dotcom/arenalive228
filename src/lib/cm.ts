// CONVAINCRE LA MAJORITÉ — types et fonctions pures (sans réseau, testables seules). Testé dans cm.test.ts.
// Les tables « cm_* » et les fonctions SQL sont créées par drizzle/migrations/0015_convaincre_majorite.sql.

export const CM_EVENT_PATH = "/convaincre-la-majorite";
export const CM_TITLE = "Convaincre la majorité";
/** Couleurs de l'événement : Vioum uniquement (lavande, violet, fond sombre). */
export const CM_COLORS = { lavender: "#d8c0fa", violet: "#8c79d3", dark: "#1a1b1d" } as const;
export const CM_IMAGE_BUCKET = "cm-images";
export const CM_POLL_MS = 4000;
export const CM_PAGE_SIZE = 25;
export const CM_IMPORT_MAX = 500;

export type CmStep =
  "aucune" | "attente" | "vote1" | "revele1" | "defense" | "vote2" | "verdict" | "fin";
export type CmChoice = "a" | "b";
export type CmTag = "tout_public" | "18plus";
export type CmMajority = CmChoice | "egalite" | "unanime";
export type CmOutcome = "unanime" | "inverse" | "tient" | "egalite_depart" | "egalite_finale";

export type CmQuestionView = {
  title: string;
  option_a: string;
  option_b: string;
  tag: CmTag;
  image_url: string | null;
  image_a_url: string | null;
  image_b_url: string | null;
};
export type CmResults1 = {
  a: number;
  b: number;
  majority: CmMajority;
  voters_a: string[];
  voters_b: string[];
};
export type CmResults2 = { a: number; b: number; voters_a: string[]; voters_b: string[] };

/** Réponse de cm_state : les résultats n'y figurent qu'une fois révélés. */
export type CmState = {
  pseudo: string;
  step: CmStep;
  now: string;
  rev?: number;
  debate_ends_at?: string | null;
  debate_seconds?: number;
  round_no?: number;
  question?: CmQuestionView;
  my_vote1?: CmChoice | null;
  my_vote2?: CmChoice | null;
  votes_done?: number;
  votes_expected?: number;
  results1?: CmResults1;
  results2?: CmResults2;
  outcome?: CmOutcome | null;
};

export type CmQuestion = {
  id: string;
  title: string;
  option_a: string;
  option_b: string;
  tag: CmTag;
  image_url: string | null;
  image_a_url: string | null;
  image_b_url: string | null;
  sort_order: number;
  created_at: string;
};
export type CmRound = {
  id: string;
  session_id: string;
  question_id: string | null;
  round_no: number;
  title: string;
  majority1: CmMajority | null;
  outcome: CmOutcome | null;
  v1_a: number | null;
  v1_b: number | null;
  v2_a: number | null;
  v2_b: number | null;
};
export type CmSettings = {
  adult_enabled: boolean;
  debate_seconds: number;
  join_code: string;
  auto_mode: boolean;
  auto_vote_seconds: number;
  auto_reveal_seconds: number;
  auto_verdict_seconds: number;
};
export type CmScore = { pseudo: string; points: number; defenses: number; conversions: number };
export type CmTick = { auto: boolean; next_at: string | null; now: string };
/** Barème : défenseur qui fait inverser = 3 ; converti vers la minorité gagnante = 1 ; résistant d'une majorité qui tient = 1. */
export const SCORE_RULES = [
  "Défendre sa minorité jusqu'à faire inverser la tendance : 3 points",
  "Se laisser convaincre par la minorité qui l'emporte : 1 point",
  "Rester dans la majorité quand elle tient : 1 point",
];
/** Rang avec ex æquo (1, 2, 2, 4…), pour l'affichage du classement. */
export function rankScores(list: CmScore[]): (CmScore & { rank: number })[] {
  const sorted = [...list].sort(
    (x, y) => y.points - x.points || x.pseudo.localeCompare(y.pseudo, "fr"),
  );
  return sorted
    .map((s, i) => ({ ...s, rank: i > 0 && sorted[i - 1]!.points === s.points ? 0 : i + 1 }))
    .map((s, i, arr) => ({ ...s, rank: s.rank || arr[i - 1]!.rank }));
}
export type CmSession = {
  id: string;
  status: "active" | "archived";
  step: Exclude<CmStep, "aucune">;
  current_round_id: string | null;
  order_ids: string[];
  excluded_ids: string[];
  debate_ends_at: string | null;
  created_at: string;
};
export type CmPlayer = { id: string; pseudo: string; joined_at: string; last_seen: string };
export type CmLive = {
  session_id: string | null;
  step: CmStep;
  round_id: string | null;
  rev: number;
  votes_done: number;
  votes_expected: number;
};

// ───────────────────────────── Résultats ─────────────────────────────
/** Pourcentages entiers dont la somme fait 100 (0 / 0 si personne n'a voté). */
export function percentages(a: number, b: number): { a: number; b: number } {
  const total = a + b;
  if (total <= 0) return { a: 0, b: 0 };
  const pa = Math.round((a / total) * 100);
  return { a: pa, b: 100 - pa };
}

export const otherSide = (c: CmChoice): CmChoice => (c === "a" ? "b" : "a");

/** Camp minoritaire du 1er vote ; null s'il y a égalité ou unanimité. */
export function minoritySide(majority: CmMajority | null | undefined): CmChoice | null {
  return majority === "a" ? "b" : majority === "b" ? "a" : null;
}
export const majoritySide = (majority: CmMajority | null | undefined): CmChoice | null =>
  majority === "a" || majority === "b" ? majority : null;

/** Le joueur est-il dans le camp de la minorité / de la majorité du 1er vote ? */
export function myCamp(
  myVote: CmChoice | null | undefined,
  majority: CmMajority | null | undefined,
): "majorite" | "minorite" | "egalite" | "unanime" | null {
  if (!myVote || !majority) return null;
  if (majority === "egalite") return "egalite";
  if (majority === "unanime") return "unanime";
  return myVote === majority ? "majorite" : "minorite";
}

/** Même règle que la base : l'ancienne minorité doit passer STRICTEMENT devant pour que « la tendance s'inverse ». */
export function computeOutcome(majority1: CmMajority, a2: number, b2: number): CmOutcome {
  if (majority1 === "unanime") return "unanime";
  if (majority1 === "egalite") return "egalite_depart";
  const min = minoritySide(majority1)!;
  if ((min === "a" && a2 > b2) || (min === "b" && b2 > a2)) return "inverse";
  return a2 === b2 ? "egalite_finale" : "tient";
}

export const UNANIME_MESSAGES = [
  "Unanimité totale ! Vous êtes décidément très (trop ?) d'accord. 😄",
  "100 % d'accord : même vos mamans n'y croiraient pas !",
  "Cette fois, il n'y a rien à débattre… Question suivante !",
];
export const unanimeMessage = (roundNo: number) =>
  UNANIME_MESSAGES[Math.abs(roundNo) % UNANIME_MESSAGES.length]!;

export function outcomeText(o: CmOutcome | null | undefined): { title: string; text: string } {
  switch (o) {
    case "inverse":
      return {
        title: "La minorité a convaincu la majorité !",
        text: "La tendance s'est inversée : bravo à celles et ceux qui ont défendu leur choix.",
      };
    case "tient":
      return {
        title: "La majorité n'a pas flanché",
        text: "Malgré le débat, la majorité garde le cap. Question suivante !",
      };
    case "egalite_finale":
      return {
        title: "Égalité parfaite",
        text: "La majorité a perdu du terrain, mais personne ne l'emporte : le débat continue autour d'un verre.",
      };
    case "egalite_depart":
      return {
        title: "Départ à égalité, arrivée disputée",
        text: "Chaque camp a pu plaider sa cause : voici le résultat du second vote.",
      };
    case "unanime":
      return { title: "Unanimité !", text: "" };
    default:
      return { title: "", text: "" };
  }
}

// ───────────────────────────── Minuteur de débat ─────────────────────────────
export function remainingSeconds(endsAt: string | null | undefined, now: Date): number | null {
  if (!endsAt) return null;
  const ms = +new Date(endsAt) - +now;
  if (!Number.isFinite(ms)) return null;
  return Math.max(0, Math.ceil(ms / 1000));
}
export const formatTimer = (secs: number) =>
  `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
export function clockOffsetMs(serverNowIso: string, deviceNow: Date = new Date()): number {
  const t = +new Date(serverNowIso);
  return Number.isFinite(t) ? t - +deviceNow : 0;
}

// ───────────────────────────── Étapes (pour l'admin) ─────────────────────────────
export const STEP_LABELS: Record<CmStep, string> = {
  aucune: "Aucune partie",
  attente: "En attente de la 1re question",
  vote1: "1er vote en cours",
  revele1: "Résultats révélés",
  defense: "Débat en cours",
  vote2: "2e vote en cours",
  verdict: "Verdict",
  fin: "Partie terminée",
};

export type AdminAction = "next" | "close_vote" | "start_debate" | "start_vote2" | "none";
/** Boutons proposés à l'animateur selon l'étape (la base impose le même ordre). */
export function adminActions(step: CmStep): AdminAction[] {
  switch (step) {
    case "attente":
    case "verdict":
    case "fin":
      return ["next"];
    case "vote1":
    case "vote2":
      return ["close_vote"];
    case "revele1":
      return ["start_debate", "start_vote2"];
    case "defense":
      return ["start_vote2"];
    default:
      return [];
  }
}

// ───────────────────────────── Questions : validation, filtres, pagination ─────────────────────────────
export const normalizeTag = (raw: string | null | undefined): CmTag | null => {
  const t = (raw ?? "").trim().toLowerCase().replace(/\s+/g, "_");
  if (t === "" || t === "tout_public" || t === "tous_publics" || t === "tout" || t === "public")
    return "tout_public";
  if (t === "18plus" || t === "18+" || t === "18_plus" || t === "adulte" || t === "+18")
    return "18plus";
  return null;
};

export const cleanSpaces = (s: string) => s.replace(/\s+/g, " ").trim();
const isHttps = (u: string) => /^https:\/\//.test(u) && u.length <= 600;

export type QuestionInput = {
  title: string;
  option_a: string;
  option_b: string;
  tag: CmTag;
  image_url?: string | null;
  image_a_url?: string | null;
  image_b_url?: string | null;
};

export function validateQuestion(q: {
  title: string;
  option_a: string;
  option_b: string;
  tag?: string | null | undefined;
  image_url?: string | null;
  image_a_url?: string | null;
  image_b_url?: string | null;
}): string | null {
  const t = cleanSpaces(q.title);
  if (t.length < 5 || t.length > 300) return "Intitulé : 5 à 300 caractères.";
  const a = cleanSpaces(q.option_a);
  if (a.length < 1 || a.length > 200) return "Option A : 1 à 200 caractères.";
  const b = cleanSpaces(q.option_b);
  if (b.length < 1 || b.length > 200) return "Option B : 1 à 200 caractères.";
  if (normalizeTag(q.tag) === null) return "Catégorie inconnue (tout public ou 18+).";
  for (const u of [q.image_url, q.image_a_url, q.image_b_url])
    if (u && !isHttps(u) && !(u.startsWith("/") && u.length <= 600))
      return "URL d'image invalide (https:// requis).";
  return null;
}

export type ImportLine = {
  line: number;
  item?: QuestionInput;
  error?: string;
  duplicate?: boolean;
};

/** Découpe une ligne CSV (guillemets pris en charge). */
export function splitCsvLine(line: string, delim: string): string[] {
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i]!;
    if (q) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === delim) {
      out.push(cur);
      cur = "";
    } else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

const HEADER_ALIASES: Record<string, keyof QuestionInput> = {
  title: "title",
  intitule: "title",
  question: "title",
  dilemme: "title",
  option_a: "option_a",
  a: "option_a",
  optiona: "option_a",
  choix_a: "option_a",
  option_b: "option_b",
  b: "option_b",
  optionb: "option_b",
  choix_b: "option_b",
  tag: "tag",
  categorie: "tag",
  category: "tag",
  type: "tag",
  image: "image_url",
  image_url: "image_url",
  url_image: "image_url",
};
const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "");

function toItem(raw: {
  title?: string | undefined;
  option_a?: string | undefined;
  option_b?: string | undefined;
  tag?: string | undefined;
  image_url?: string | undefined;
}): { item?: QuestionInput; error?: string } {
  const err = validateQuestion({
    title: raw.title ?? "",
    option_a: raw.option_a ?? "",
    option_b: raw.option_b ?? "",
    tag: raw.tag,
    image_url: raw.image_url || null,
  });
  if (err) return { error: err };
  return {
    item: {
      title: cleanSpaces(raw.title!),
      option_a: cleanSpaces(raw.option_a!),
      option_b: cleanSpaces(raw.option_b!),
      tag: normalizeTag(raw.tag)!,
      image_url: raw.image_url ? raw.image_url.trim() : null,
    },
  };
}

/**
 * Lit un texte collé ou un fichier : JSON (liste d'objets), CSV avec ligne d'en-tête, ou une question par ligne
 * « Intitulé | Option A | Option B | catégorie (facultative) ». Ne plante jamais : renvoie une erreur par ligne invalide.
 */
export function parseImport(text: string): {
  lines: ImportLine[];
  format: "json" | "csv" | "texte" | "vide";
} {
  const src = text.replace(/^\uFEFF/, "").trim();
  if (!src) return { lines: [], format: "vide" };

  if (src.startsWith("[") || src.startsWith("{")) {
    try {
      const data = JSON.parse(src) as unknown;
      const arr = Array.isArray(data)
        ? data
        : Array.isArray((data as { questions?: unknown }).questions)
          ? (data as { questions: unknown[] }).questions
          : [data];
      return {
        format: "json",
        lines: arr.map((o, i) => {
          if (typeof o !== "object" || o === null)
            return { line: i + 1, error: "Élément invalide." };
          const r = o as Record<string, unknown>;
          const get = (...keys: string[]) => {
            for (const k of keys) if (typeof r[k] === "string") return r[k] as string;
            return undefined;
          };
          return {
            line: i + 1,
            ...toItem({
              title: get("title", "intitule", "question"),
              option_a: get("option_a", "a"),
              option_b: get("option_b", "b"),
              tag: get("tag", "categorie", "category"),
              image_url: get("image_url", "image"),
            }),
          };
        }),
      };
    } catch {
      return { format: "json", lines: [{ line: 1, error: "JSON invalide." }] };
    }
  }

  const rows = src
    .split(/\r?\n/)
    .map((l, i) => ({ l, n: i + 1 }))
    .filter((r) => r.l.trim() !== "");
  const first = rows[0]!.l;
  const delim = (first.match(/;/g)?.length ?? 0) > (first.match(/,/g)?.length ?? 0) ? ";" : ",";
  const headerCells = splitCsvLine(first, delim).map(norm);
  const hasHeader =
    headerCells.includes("title") ||
    headerCells.includes("intitule") ||
    headerCells.includes("question") ||
    headerCells.includes("option_a");
  if (hasHeader) {
    const cols = headerCells.map((h) => HEADER_ALIASES[h]);
    return {
      format: "csv",
      lines: rows.slice(1).map(({ l, n }) => {
        const cells = splitCsvLine(l, delim);
        const raw: Record<string, string> = {};
        cols.forEach((c, i) => {
          if (c && cells[i] !== undefined) raw[c] = cells[i]!;
        });
        return { line: n, ...toItem(raw) };
      }),
    };
  }
  return {
    format: "texte",
    lines: rows.map(({ l, n }) => {
      const sep = l.includes("|") ? "|" : l.includes(";") ? ";" : "\t";
      const cells = l.split(sep).map((s) => s.trim());
      if (cells.length < 3)
        return { line: n, error: "Format attendu : Intitulé | Option A | Option B | catégorie." };
      return {
        line: n,
        ...toItem({
          title: cells[0],
          option_a: cells[1],
          option_b: cells[2],
          tag: cells[3],
          image_url: cells[4],
        }),
      };
    }),
  };
}

const titleKey = (t: string) => cleanSpaces(t).toLowerCase();

/** Marque les doublons : déjà présents dans la banque, ou répétés dans le fichier (le premier est gardé). */
export function markDuplicates(lines: ImportLine[], existingTitles: string[]): ImportLine[] {
  const seen = new Set(existingTitles.map(titleKey));
  return lines.map((l) => {
    if (!l.item) return l;
    const k = titleKey(l.item.title);
    if (seen.has(k)) return { ...l, duplicate: true };
    seen.add(k);
    return l;
  });
}

export const importableItems = (lines: ImportLine[]) =>
  lines.filter((l) => l.item && !l.duplicate).map((l) => l.item!);

export type QuestionStatus = "toutes" | "jouee" | "a_jouer";
export type QuestionFilters = { search: string; tag: "tous" | CmTag; status: QuestionStatus };

/** Recherche (sans accents ni casse), catégorie, et statut « déjà jouée / à jouer » d'après le journal de la partie en cours. */
export function filterQuestions<
  T extends { id: string; title: string; option_a: string; option_b: string; tag: CmTag },
>(list: T[], f: QuestionFilters, playedIds: Set<string>): T[] {
  const strip = (s: string) =>
    s
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  const needle = strip(f.search.trim());
  return list.filter((q) => {
    if (f.tag !== "tous" && q.tag !== f.tag) return false;
    if (f.status === "jouee" && !playedIds.has(q.id)) return false;
    if (f.status === "a_jouer" && playedIds.has(q.id)) return false;
    return !needle || strip(`${q.title} ${q.option_a} ${q.option_b}`).includes(needle);
  });
}

export function paginate<T>(
  list: T[],
  page: number,
  size: number = CM_PAGE_SIZE,
): { items: T[]; page: number; pages: number; total: number } {
  const pages = Math.max(1, Math.ceil(list.length / size));
  const p = Math.min(Math.max(1, page), pages);
  return { items: list.slice((p - 1) * size, p * size), page: p, pages, total: list.length };
}

/** Déplace un élément (flèches haut / bas) et renvoie le nouvel ordre. */
export function moveItem<T>(arr: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= arr.length || to >= arr.length) return arr;
  const copy = arr.slice();
  const [x] = copy.splice(from, 1);
  copy.splice(to, 0, x!);
  return copy;
}

// ───────────────────────────── Session de l'appareil ─────────────────────────────
const SESSION_KEY = "vioum.cm.session.v1";
export type CmSession_ = { token: string; pseudo: string };
export function loadSession(): CmSession_ | null {
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as CmSession_) : null;
  } catch {
    return null;
  }
}
export function saveSession(s: CmSession_) {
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

/** Phrases claires pour les erreurs techniques (les messages de la base sont déjà en français). */
export function cmErr(e: unknown): string {
  const m =
    typeof e === "object" && e !== null && "message" in e
      ? String((e as { message: unknown }).message)
      : String(e);
  if (m.includes("row-level security") || m.includes("permission denied"))
    return "Action non autorisée.";
  if (m.includes("Could not find the function") || m.includes("does not exist"))
    return "Le module n'est pas installé : exécute d'abord 0015_convaincre_majorite.sql dans Supabase.";
  if (m.includes("Failed to fetch") || m.includes("NetworkError"))
    return "Pas de connexion. Vérifie ton réseau et réessaie.";
  return m;
}
export const isSessionError = (e: unknown) => cmErr(e).includes("Session expirée");
