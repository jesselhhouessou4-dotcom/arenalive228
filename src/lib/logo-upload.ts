// Envoi d'un logo d'équipe dans le dossier PUBLIC « team-logos » (voir drizzle/migrations/0008_logos_publics.sql).
// L'URL renvoyée est permanente et lisible par tout le monde (pas de lien signé qui expire).
import { supabase } from "@/integrations/supabase/client";
import { compressImage } from "@/lib/queries";

export async function uploadLogo(file: File, folder: string): Promise<string> {
  const blob = await compressImage(file, 512, 0.85);
  const path = `${folder}/${crypto.randomUUID()}.jpg`;
  const up = await supabase.storage.from("team-logos").upload(path, blob, { contentType: "image/jpeg", cacheControl: "31536000" });
  if (up.error) throw new Error(up.error.message);
  return supabase.storage.from("team-logos").getPublicUrl(path).data.publicUrl;
}
