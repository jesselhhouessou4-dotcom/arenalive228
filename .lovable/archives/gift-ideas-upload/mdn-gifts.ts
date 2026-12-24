// Accès aux données des idées cadeaux (tables mdn_gift_*). Même méthode que le module Santa : client non typé,
// car ces tables ne figurent pas dans src/integrations/supabase/types.ts (fichier généré automatiquement).
import { supabase } from "@/integrations/supabase/client";
import {
  DEFAULT_WHATSAPP_NUMBER,
  giftPhotoPathFromUrl,
  ideaKey,
  sortIdeas,
  validateGiftPhoto,
  type GiftAudience,
  type GiftIdea,
  type GiftKind,
  type ParsedIdea,
} from "@/lib/mdn-gifts-core";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

export const GIFTS_KEY = ["mdn-gifts"] as const;

/** Idées visibles par tout le monde (même sans compte). */
export async function fetchVisibleIdeas(): Promise<GiftIdea[]> {
  const { data, error } = await db.from("mdn_gift_ideas").select("*").eq("visible", true);
  if (error) throw error;
  return sortIdeas((data ?? []) as GiftIdea[]);
}

/** Toutes les idées, y compris les masquées (les règles de la base ne l'autorisent qu'aux admins). */
export async function fetchAllIdeas(): Promise<GiftIdea[]> {
  const { data, error } = await db.from("mdn_gift_ideas").select("*");
  if (error) throw error;
  return sortIdeas((data ?? []) as GiftIdea[]);
}

export async function fetchWhatsAppNumber(): Promise<string> {
  const { data, error } = await db.from("mdn_gift_settings").select("whatsapp_number").eq("id", true).maybeSingle();
  if (error) throw error;
  return (data?.whatsapp_number as string | undefined) ?? DEFAULT_WHATSAPP_NUMBER;
}

export async function saveWhatsAppNumber(number: string): Promise<void> {
  const { error } = await db.from("mdn_gift_settings").update({ whatsapp_number: number, updated_at: new Date().toISOString() }).eq("id", true);
  if (error) throw error;
}

export type GiftIdeaInput = {
  title: string;
  description: string;
  audience: GiftAudience;
  category: string | null;
  kind: GiftKind;
  price_min: number | null;
  price_max: number | null;
  price_approx: boolean;
  is_favorite: boolean;
  stand: string | null;
  photo_url: string | null;
  visible: boolean;
};

async function nextSortOrder(): Promise<number> {
  const { data } = await db.from("mdn_gift_ideas").select("sort_order").order("sort_order", { ascending: false }).limit(1);
  return ((data?.[0]?.sort_order as number | undefined) ?? -1) + 1;
}

export async function createIdea(input: GiftIdeaInput): Promise<void> {
  // La nouvelle idée passe en dernier de la liste.
  const { error } = await db.from("mdn_gift_ideas").insert({ ...input, sort_order: await nextSortOrder() });
  if (error) throw error;
}

/**
 * Importe une liste analysée par parseGiftList. Les idées déjà présentes (même titre, public, catégorie, type)
 * sont ignorées : on peut donc réimporter sans risque. Renvoie le nombre d'idées ajoutées et ignorées.
 */
export async function importIdeas(items: ParsedIdea[], existing: GiftIdea[]): Promise<{ added: number; skipped: number }> {
  const known = new Set(existing.map(ideaKey));
  const fresh: ParsedIdea[] = [];
  for (const it of items) {
    const k = ideaKey(it);
    if (known.has(k)) continue;
    known.add(k);
    fresh.push(it);
  }
  const start = await nextSortOrder();
  const rows = fresh.map((it, i) => ({
    title: it.title,
    audience: it.audience,
    category: it.category,
    kind: it.kind,
    price_min: it.price_min,
    price_max: it.price_max,
    price_approx: it.price_approx,
    is_favorite: it.is_favorite,
    visible: true,
    sort_order: start + i,
  }));
  for (let i = 0; i < rows.length; i += 100) {
    const { error } = await db.from("mdn_gift_ideas").insert(rows.slice(i, i + 100));
    if (error) throw error;
  }
  return { added: rows.length, skipped: items.length - rows.length };
}

export type GiftIdeaUpdate = Partial<GiftIdeaInput> & { sort_order?: number };

export async function updateIdea(id: string, input: GiftIdeaUpdate): Promise<void> {
  const { error } = await db.from("mdn_gift_ideas").update(input).eq("id", id);
  if (error) throw error;
}

export async function deleteIdea(id: string): Promise<void> {
  const { error } = await db.from("mdn_gift_ideas").delete().eq("id", id);
  if (error) throw error;
}

/** Réduit la photo (900 px maximum, JPEG) avant l'envoi, pour que la galerie reste rapide sur téléphone. */
async function shrinkPhoto(file: File, maxSide = 900, quality = 0.82): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("Impossible de lire cette image."));
      i.src = url;
    });
    const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Impossible de traiter cette image.");
    ctx.fillStyle = "#ffffff"; // un PNG transparent devient un JPEG sur fond blanc
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Photo non convertie."))), "image/jpeg", quality));
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Envoie la photo d'une idée dans l'espace public « mdn-gifts » et renvoie son adresse. */
export async function uploadGiftPhoto(file: File): Promise<string> {
  const problem = validateGiftPhoto(file);
  if (problem) throw new Error(problem);
  const blob = await shrinkPhoto(file);
  const path = `ideas/${crypto.randomUUID()}.jpg`;
  const up = await supabase.storage.from("mdn-gifts").upload(path, blob, { contentType: "image/jpeg" });
  if (up.error) throw new Error(up.error.message);
  return supabase.storage.from("mdn-gifts").getPublicUrl(path).data.publicUrl;
}

/** Supprime le fichier d'une ancienne photo (à appeler après un remplacement ou une suppression). */
export async function deleteGiftPhotoByUrl(url: string | null | undefined): Promise<void> {
  const path = giftPhotoPathFromUrl(url);
  if (!path) return;
  await supabase.storage.from("mdn-gifts").remove([path]);
}
