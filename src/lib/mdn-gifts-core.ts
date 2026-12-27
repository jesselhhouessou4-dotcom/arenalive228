// IDÉES CADEAUX du « Tirage du Marché de Noël » — logique pure (sans écran ni base de données).
// Les tables sont créées par drizzle/migrations/0011_mdn_idees_cadeaux.sql.

export type GiftIdea = {
  id: string;
  title: string;
  description: string;
  price_fcfa: number | null;
  audience?: "femme" | "homme" | "mixte" | null;
  category?: string | null;
  kind?: "idee" | "combinaison" | null;
  price_min?: number | null;
  price_max?: number | null;
  is_favorite?: boolean | null;
  stand: string | null;
  photo_url: string | null;
  visible: boolean;
  sort_order: number;
  created_at: string;
};

/** Numéro WhatsApp utilisé tant que l'admin n'en a pas choisi un autre : +228 99 84 85 22. */
export const DEFAULT_WHATSAPP_NUMBER = "22899848522";
export const TOGO_COUNTRY_CODE = "228";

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

/** 1500 → « 1 500 FCFA » ; null → « » (prix non indiqué). */
export function formatPrice(price: number | null | undefined): string {
  if (price == null) return "";
  return `${Math.round(price).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ")} FCFA`;
}

export type GiftMessageInput = {
  title: string;
  price_fcfa: number | null;
  /** Renseignés seulement si la personne est connectée au jeu. */
  participantName?: string | null;
  participantClass?: string | null;
};

/**
 * Message WhatsApp pré-écrit. Il ne mentionne JAMAIS la personne tirée au sort : seulement l'idée choisie
 * et, si on les connaît, le nom et la classe de la personne qui écrit.
 */
export function buildGiftMessage(g: GiftMessageInput): string {
  const price = formatPrice(g.price_fcfa);
  let text = `Bonjour ! Je suis intéressé(e) par l’idée cadeau « ${g.title.trim()} »${price ? ` (${price})` : ""} vue sur le Marché de Noël LeMAG LBS × Vioum.`;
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

export type GiftFormValues = { title: string; description: string; price: string; stand: string };

/** Vérifie le formulaire d'une idée ; renvoie un message d'erreur en français, ou null. */
export function validateGiftForm(v: GiftFormValues): string | null {
  const title = v.title.trim();
  if (title.length < 2) return "Le titre doit contenir au moins 2 caractères.";
  if (title.length > 80) return "Le titre est trop long (80 caractères maximum).";
  if (v.description.trim().length > 300) return "La description est trop longue (300 caractères maximum).";
  if (v.stand.trim().length > 60) return "Le nom du stand est trop long (60 caractères maximum).";
  if (v.price.trim() !== "") {
    const n = Number(v.price.replace(/\s/g, ""));
    if (!Number.isInteger(n) || n < 0 || n > 10_000_000) return "Le prix doit être un nombre entier de FCFA (ou laissé vide).";
  }
  return null;
}

/** Prix saisi → nombre, ou null s'il est vide. */
export function parsePrice(value: string): number | null {
  const t = value.replace(/\s/g, "");
  return t === "" ? null : Number(t);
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
  return m?.[1] ? decodeURIComponent(m[1]) : null;
}

/** Idées visibles, dans l'ordre choisi puis de la plus récente à la plus ancienne. */
export function sortIdeas<T extends Pick<GiftIdea, "sort_order" | "created_at">>(list: T[]): T[] {
  return [...list].sort((a, b) => a.sort_order - b.sort_order || +new Date(b.created_at) - +new Date(a.created_at));
}
