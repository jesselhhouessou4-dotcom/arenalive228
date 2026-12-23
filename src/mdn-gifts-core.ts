// IDÉES CADEAUX du « Tirage du Marché de Noël » — logique pure (sans écran ni base de données).
// Les tables sont créées par drizzle/migrations/0011_… puis 0012_… (voir LISEZ-MOI-IDEES-CADEAUX.md).

export type GiftAudience = "femme" | "homme" | "mixte";
export type GiftKind = "idee" | "combinaison";

export type GiftIdea = {
  id: string;
  title: string;
  description: string;
  /** Ancien champ « prix unique » (migré vers price_min / price_max, plus utilisé). */
  price_fcfa: number | null;
  price_min: number | null;
  price_max: number | null;
  /** « environ 4 500 FCFA » */
  price_approx: boolean;
  audience: GiftAudience;
  category: string | null;
  kind: GiftKind;
  /** Coup de cœur / suggestion préférée. */
  is_favorite: boolean;
  stand: string | null;
  photo_url: string | null;
  visible: boolean;
  sort_order: number;
  created_at: string;
};

export const AUDIENCE_LABEL: Record<GiftAudience, string> = { femme: "Pour elle", homme: "Pour lui", mixte: "Pour tous" };
export const KIND_LABEL: Record<GiftKind, string> = { idee: "Idée", combinaison: "Combinaison" };

/** Numéro WhatsApp utilisé tant que l'admin n'en a pas choisi un autre : +228 99 84 85 22. */
export const DEFAULT_WHATSAPP_NUMBER = "22899848522";
export const TOGO_COUNTRY_CODE = "228";

/** Minuscules, sans accents, espaces simples : sert à comparer des textes. */
export function normalizeKey(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Transforme ce que l'admin tape (« 99 84 85 22 », « +228 99 84 85 22 », « 00228… ») en numéro international
 * sans signe ni espace, ou null s'il est invalide. Un numéro de 8 chiffres est considéré comme togolais.
 */
export function normalizeWhatsAppNumber(input: string): string | null {
  let digits = input.replace(/[^\d+]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  else if (digits.startsWith("00")) digits = digits.slice(2);
  digits = digits.replace(/\D/g, "");
  if (digits.length === 8) digits = TOGO_COUNTRY_CODE + digits;
  return /^[1-9]\d{9,14}$/.test(digits) ? digits : null;
}

/** 22899848522 → « +228 99 84 85 22 » (les autres pays : « +<numéro> »). */
export function formatWhatsAppDisplay(number: string): string {
  if (number.startsWith(TOGO_COUNTRY_CODE) && number.length === 11) {
    const local = number.slice(3);
    return `+228 ${local.replace(/(\d{2})(?=\d)/g, "$1 ").trim()}`;
  }
  return `+${number}`;
}

function groupDigits(n: number): string {
  return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

/** 1500 → « 1 500 FCFA » ; null → « » (prix non indiqué). */
export function formatPrice(price: number | null | undefined): string {
  return price == null ? "" : `${groupDigits(price)} FCFA`;
}

/**
 * 500 / 5000 → « 500 à 5 000 FCFA » ; 4500 + approx → « environ 4 500 FCFA » ;
 * seulement un minimum → « dès 500 FCFA » ; seulement un maximum → « jusqu'à 5 000 FCFA ».
 */
export function formatPriceRange(min: number | null | undefined, max: number | null | undefined, approx = false): string {
  const a = min ?? null;
  const b = max ?? null;
  if (a == null && b == null) return "";
  if (a != null && b != null && a !== b) return `${groupDigits(a)} à ${formatPrice(b)}`;
  if (a != null && b == null) return `dès ${formatPrice(a)}`;
  if (a == null && b != null) return `jusqu’à ${formatPrice(b)}`;
  const v = (a ?? b) as number;
  return approx ? `environ ${formatPrice(v)}` : formatPrice(v);
}

/** Le prix le plus bas qu'on peut payer pour cette idée (null si inconnu). */
export function ideaMinPrice(i: Pick<GiftIdea, "price_min" | "price_max">): number | null {
  return i.price_min ?? i.price_max ?? null;
}

export type GiftMessageInput = {
  title: string;
  price_min?: number | null;
  price_max?: number | null;
  price_approx?: boolean;
  /** Renseignés seulement si la personne est connectée au jeu. */
  participantName?: string | null;
  participantClass?: string | null;
};

/**
 * Message WhatsApp pré-écrit. Il ne mentionne JAMAIS la personne tirée au sort : seulement l'idée choisie
 * et, si on les connaît, le nom et la classe de la personne qui écrit.
 */
export function buildGiftMessage(g: GiftMessageInput): string {
  const price = formatPriceRange(g.price_min, g.price_max, g.price_approx);
  let text = `Bonjour ! Je suis intéressé(e) par l’idée cadeau « ${g.title.trim()} »${price ? ` (${price})` : ""} vue sur le Marché de Noël BeLBS × Vioum.`;
  const name = g.participantName?.trim();
  if (name) {
    const cls = g.participantClass?.trim();
    text += `\n\nMon nom : ${name}${cls ? ` — ${cls}` : ""}.`;
  }
  return text;
}

/** Lien qui ouvre WhatsApp avec le message déjà écrit (la personne n'a plus qu'à appuyer sur Envoyer). */
export function whatsappLink(number: string, message: string): string {
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}

// ===================== Formulaire d'une idée =====================

export type GiftFormValues = {
  title: string;
  description: string;
  priceMin: string;
  priceMax: string;
  stand: string;
  category: string;
};

function parseMoney(value: string): number | null | "invalide" {
  const t = value.replace(/[\s\u00a0\u202f]/g, "");
  if (t === "") return null;
  const n = Number(t);
  return Number.isInteger(n) && n >= 0 && n <= 10_000_000 ? n : "invalide";
}

/** Prix saisi → nombre, ou null s'il est vide ou invalide. */
export function parsePrice(value: string): number | null {
  const n = parseMoney(value);
  return n === "invalide" ? null : n;
}

/** Vérifie le formulaire d'une idée ; renvoie un message d'erreur en français, ou null. */
export function validateGiftForm(v: GiftFormValues): string | null {
  const title = v.title.trim();
  if (title.length < 2) return "Le titre doit contenir au moins 2 caractères.";
  if (title.length > 80) return "Le titre est trop long (80 caractères maximum).";
  if (v.description.trim().length > 300) return "La description est trop longue (300 caractères maximum).";
  if (v.stand.trim().length > 60) return "Le nom du stand est trop long (60 caractères maximum).";
  if (v.category.trim().length > 60) return "La catégorie est trop longue (60 caractères maximum).";
  const min = parseMoney(v.priceMin);
  const max = parseMoney(v.priceMax);
  if (min === "invalide" || max === "invalide") return "Les prix doivent être des nombres entiers de FCFA (ou laissés vides).";
  if (min != null && max != null && min > max) return "Le prix minimum ne peut pas dépasser le prix maximum.";
  return null;
}

export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const PHOTO_MAX_BYTES = 8 * 1024 * 1024; // avant réduction automatique

export function validateGiftPhoto(file: { type: string; size: number }): string | null {
  if (!(PHOTO_TYPES as readonly string[]).includes(file.type)) return "La photo doit être au format JPEG, PNG ou WebP.";
  if (file.size > PHOTO_MAX_BYTES) return "Cette photo est trop lourde (8 Mo maximum).";
  return null;
}

/** Chemin du fichier dans le stockage à partir de son adresse publique (null si ce n'est pas une photo d'idée). */
export function giftPhotoPathFromUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const m = url.match(/\/mdn-gifts\/([^?#]+)/);
  return m ? decodeURIComponent(m[1]) : null;
}

/** Ordre choisi par l'admin, puis de la plus récente à la plus ancienne. */
export function sortIdeas<T extends Pick<GiftIdea, "sort_order" | "created_at">>(list: T[]): T[] {
  return [...list].sort((a, b) => a.sort_order - b.sort_order || +new Date(b.created_at) - +new Date(a.created_at));
}

// ===================== Se retrouver facilement : onglets, catégories, budget, recherche =====================

export type GiftTab = "tous" | GiftAudience | "combinaison";

export type GiftFilter = {
  tab: GiftTab;
  category: string | null;
  /** Budget maximum : on garde les idées dont le prix le plus bas n'est pas au-dessus (prix inconnu = gardé). */
  maxBudget: number | null;
  query: string;
  onlyFavorites: boolean;
};

export const NO_FILTER: GiftFilter = { tab: "tous", category: null, maxBudget: null, query: "", onlyFavorites: false };

export const BUDGET_STEPS = [1000, 2500, 5000] as const;

export function filterIdeas<T extends GiftIdea>(list: T[], f: GiftFilter): T[] {
  const q = normalizeKey(f.query);
  return list.filter((i) => {
    if (f.tab === "combinaison") {
      if (i.kind !== "combinaison") return false;
    } else if (f.tab !== "tous") {
      if (i.kind === "combinaison" || i.audience !== f.tab) return false;
    }
    if (f.category && (i.category ?? "") !== f.category) return false;
    if (f.maxBudget != null) {
      const m = ideaMinPrice(i);
      if (m != null && m > f.maxBudget) return false;
    }
    if (f.onlyFavorites && !i.is_favorite) return false;
    if (q && !normalizeKey(`${i.title} ${i.category ?? ""} ${i.description}`).includes(q)) return false;
    return true;
  });
}

/** Les catégories présentes (dans l'ordre d'apparition). */
export function categoriesOf(list: Pick<GiftIdea, "category">[]): string[] {
  const seen: string[] = [];
  for (const i of list) if (i.category && !seen.includes(i.category)) seen.push(i.category);
  return seen;
}

export type GiftGroup<T> = { category: string | null; items: T[] };

/** Regroupe par catégorie, dans l'ordre d'apparition (les idées sans catégorie forment un groupe à titre nul). */
export function groupByCategory<T extends Pick<GiftIdea, "category">>(list: T[]): GiftGroup<T>[] {
  const groups: GiftGroup<T>[] = [];
  for (const item of list) {
    const key = item.category ?? null;
    let g = groups.find((x) => x.category === key);
    if (!g) groups.push((g = { category: key, items: [] }));
    g.items.push(item);
  }
  return groups;
}

/** Onglets à afficher (ceux qui contiennent au moins une idée), avec leur nombre. */
export function tabsFor(list: GiftIdea[]): { tab: GiftTab; label: string; count: number }[] {
  const defs: { tab: GiftTab; label: string }[] = [
    { tab: "femme", label: AUDIENCE_LABEL.femme },
    { tab: "homme", label: AUDIENCE_LABEL.homme },
    { tab: "mixte", label: AUDIENCE_LABEL.mixte },
    { tab: "combinaison", label: "Combinaisons" },
  ];
  return defs
    .map((d) => ({ ...d, count: filterIdeas(list, { ...NO_FILTER, tab: d.tab }).length }))
    .filter((d) => d.count > 0);
}

// ===================== Importer une liste (collée depuis Word, WhatsApp, etc.) =====================

export type ParsedIdea = {
  title: string;
  audience: GiftAudience;
  category: string | null;
  kind: GiftKind;
  price_min: number | null;
  price_max: number | null;
  price_approx: boolean;
  is_favorite: boolean;
};

export type ParseResult = { items: ParsedIdea[]; warnings: string[] };

const NUM = "\\d[\\d\\s.\\u00a0\\u202f]*";
const PRICE_RE = new RegExp(`(?:(environ|env\\.?|~|≈)\\s*)?(${NUM})(?:\\s*(?:à|a|-|–|—)\\s*(${NUM}))?\\s*(?:F\\s*CFA|FCFA|XOF|CFA)(?![A-Za-z])`, "i");

function digitsToInt(s: string | undefined): number | null {
  const d = (s ?? "").replace(/\D/g, "");
  return d === "" ? null : Number(d);
}

function stripListMarks(line: string): string {
  return line
    .replace(/[*_`#]+/g, "")
    .replace(/^\s*(?:[-–—•·▪●○◦➤>]+|\d+[.)])\s+/, "")
    .replace(/^\s*(?:[-–—•·▪●○◦➤>]+)\s*/, "")
    .trim();
}

type Section = { audience: GiftAudience; kind: GiftKind } | "ignore";

function sectionOf(line: string): Section | null {
  const n = normalizeKey(line);
  // Ces deux titres peuvent contenir un prix (« Combinaisons … à moins de 5 000 FCFA »).
  if (/combinaisons?/.test(n)) return { audience: "mixte", kind: "combinaison" };
  if (/suggestions?\s+pref|coups?\s+de\s+coeur|nos\s+favoris/.test(n)) return "ignore";
  if (/\d\s*(?:fcfa|cfa)\b/.test(n)) return null; // une autre ligne avec un prix n'est pas un titre de section
  if (!/(cadeaux?|idees?)/.test(n)) return null;
  const hasF = /\bfemmes?\b/.test(n);
  const hasH = /\bhommes?\b/.test(n);
  if (/\bmixtes?\b/.test(n) || (hasF && hasH)) return { audience: "mixte", kind: "idee" };
  if (hasF) return { audience: "femme", kind: "idee" };
  if (hasH) return { audience: "homme", kind: "idee" };
  return null;
}

/**
 * Analyse une liste collée au format du guide : titres de sections (« Idées de cadeaux pour femme », « Cadeaux mixtes »,
 * « Combinaisons… »), catégories (« Bijoux et accessoires »), puis une idée par ligne avec son prix
 * (« Bracelet fantaisie — 500 à 5 000 FCFA », « Diffuseur — environ 4 500 FCFA »).
 * Ajoute ⭐ en fin de ligne pour marquer un coup de cœur. Les lignes non comprises sont signalées, jamais perdues en silence.
 */
export function parseGiftList(text: string, defaultAudience: GiftAudience = "mixte"): ParseResult {
  const lines = text.replace(/\r/g, "").split("\n");
  const hasSections = lines.some((l) => sectionOf(stripListMarks(l)) !== null);
  let section: Section | null = hasSections ? null : { audience: defaultAudience, kind: "idee" };
  let category: string | null = null;
  const items: ParsedIdea[] = [];
  const warnings: string[] = [];

  for (const raw of lines) {
    if (/^[\s\-=_|+]*$/.test(raw)) continue; // lignes vides ou filets de tableau
    const line = stripListMarks(raw);
    if (!line) continue;

    const sec = sectionOf(line);
    if (sec) {
      section = sec;
      category = null;
      continue;
    }
    if (section === null || section === "ignore") continue; // introduction avant la première section, ou section ignorée

    if (/^composition\b/i.test(normalizeKey(line))) continue; // en-tête de tableau des combinaisons

    const m = PRICE_RE.exec(line);
    if (m && m.index !== undefined) {
      const hadStar = /[⭐★]|\(coup de c[œo]eur\)/i.test(line);
      let title = line
        .slice(0, m.index)
        .replace(/[⭐★]|\(coup de c[œo]eur\)/gi, "")
        .replace(/[\s—–\-:|·•(]+$/g, "")
        .replace(/\s{2,}/g, " ")
        .trim();
      const a = digitsToInt(m[2]);
      const b = digitsToInt(m[3]);
      if (!title) {
        warnings.push(`Ligne sans nom ignorée : « ${raw.trim()} »`);
        continue;
      }
      const min = a;
      const max = b != null ? b : a;
      items.push({
        title,
        audience: section.audience,
        category: section.kind === "combinaison" ? null : category,
        kind: section.kind,
        price_min: min,
        price_max: max,
        price_approx: !!m[1] || (section.kind === "combinaison" && b == null),
        is_favorite: hadStar,
      });
      continue;
    }

    // Une ligne sans prix : catégorie (courte, sans phrase) ou ligne à signaler.
    const clean = line.replace(/[⭐★]/g, "").replace(/[:：]\s*$/, "").trim();
    if (section.kind === "idee" && clean.length >= 2 && clean.length <= 60 && !/[.!?]$/.test(clean)) {
      category = clean;
    } else if (clean) {
      warnings.push(`Ligne non comprise (ignorée) : « ${clean.slice(0, 80)} »`);
    }
  }
  return { items, warnings };
}

/** Clé qui identifie une idée (pour ne pas importer deux fois la même). */
export function ideaKey(i: Pick<GiftIdea, "title" | "audience" | "category" | "kind">): string {
  return [normalizeKey(i.title), i.audience, normalizeKey(i.category ?? ""), i.kind].join("|");
}
