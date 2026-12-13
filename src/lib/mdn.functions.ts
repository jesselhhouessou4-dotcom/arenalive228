// LE TIRAGE DU MARCHÉ DE NOËL — fonctions serveur (photos). Le jeton du joueur est vérifié par la base
// (fonctions mdn_* réservées au service_role) ; le bucket « mdn-photos » reste privé, sans lecture publique.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const BUCKET = "mdn-photos";
const MAX_BYTES = Math.floor(1.5 * 1024 * 1024);
const token = z.string().min(20).max(200);

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

function frenchError(
  e: { message?: string; code?: string } | null | undefined,
  fallback: string,
): Error {
  // Les messages levés par nos fonctions SQL (code P0001) sont déjà en français et destinés aux joueurs ; le reste reste générique.
  return new Error(e?.code === "P0001" && e.message ? e.message : fallback);
}

/** Envoie (ou remplace) la photo du joueur : JPEG, 1,5 Mo maximum, tant que les inscriptions sont ouvertes. */
export const uploadMdnPhoto = createServerFn({ method: "POST" })
  .inputValidator(z.object({ token, photoBase64: z.string().min(100).max(2_300_000) }))
  .handler(async ({ data }) => {
    const sb = await admin();
    const bytes = Buffer.from(data.photoBase64, "base64");
    if (bytes.length === 0 || bytes.length > MAX_BYTES)
      throw new Error("La photo est trop lourde (1,5 Mo maximum).");
    // Un vrai JPEG commence par FF D8 FF.
    if (!(bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff))
      throw new Error("La photo doit être une image JPEG.");

    const prep = await sb.rpc("mdn_prepare_photo" as never, { p_token: data.token } as never);
    if (prep.error) throw frenchError(prep.error, "Session expirée. Reconnecte-toi.");
    const id = prep.data as unknown as string;
    const path = `participants/${id}.jpg`;

    const up = await sb.storage
      .from(BUCKET)
      .upload(path, bytes, { contentType: "image/jpeg", upsert: true, cacheControl: "0" });
    if (up.error) throw new Error("La photo n'a pas pu être enregistrée. Réessaie.");
    const done = await sb.rpc(
      "mdn_confirm_photo" as never,
      { p_token: data.token, p_path: path } as never,
    );
    if (done.error)
      throw frenchError(done.error, "La photo n'a pas pu être enregistrée. Réessaie.");
    return { ok: true as const };
  });

/** Lien signé de 5 minutes vers une photo : la mienne ('own') ou celle de MA personne ('target', seulement si l'indice 3 est débloqué). */
export const getMdnPhotoLink = createServerFn({ method: "POST" })
  .inputValidator(z.object({ token, which: z.enum(["own", "target"]) }))
  .handler(async ({ data }) => {
    const sb = await admin();
    const res = await sb.rpc(
      "mdn_photo_path_for" as never,
      { p_token: data.token, p_which: data.which } as never,
    );
    if (res.error) throw frenchError(res.error, "Photo indisponible pour le moment.");
    const path = res.data as unknown as string | null;
    if (!path) return { url: null as string | null };
    const signed = await sb.storage.from(BUCKET).createSignedUrl(path, 300);
    if (signed.error || !signed.data?.signedUrl)
      throw new Error("Photo indisponible pour le moment.");
    return { url: signed.data.signedUrl };
  });

/** Annule l'inscription (tant que c'est ouvert) et efface la photo du stockage. */
export const cancelMdnRegistration = createServerFn({ method: "POST" })
  .inputValidator(z.object({ token }))
  .handler(async ({ data }) => {
    const sb = await admin();
    const res = await sb.rpc("mdn_cancel" as never, { p_token: data.token } as never);
    if (res.error) throw frenchError(res.error, "L'inscription n'a pas pu être annulée.");
    const path = (res.data as unknown as { photo_path: string | null } | null)?.photo_path;
    if (path) await sb.storage.from(BUCKET).remove([path]);
    return { ok: true as const };
  });
