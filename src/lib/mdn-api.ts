// LE TIRAGE DU MARCHÉ DE NOËL — appels à la base (fonctions sécurisées) et aux fonctions serveur.
// Comme src/integrations/supabase/types.ts est généré (et ne connaît pas les tables mdn_*), on utilise un client non typé.
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { mdnErr, type MdnLoginResult, type MdnMe, type MdnStatus, type MdnTarget } from "./mdn";

export const mdnDb = supabase as unknown as SupabaseClient;

async function rpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await mdnDb.rpc(name, args);
  if (error) throw new Error(mdnErr(error));
  return data as T;
}

export const mdnPublicStatus = () => rpc<MdnStatus>("mdn_public_status");
export const mdnRegister = (
  name: string,
  cls: string,
  description: string,
  pin: string,
  consent: boolean,
) =>
  rpc<{ token: string; full_name: string; class_name: string }>("mdn_register", {
    p_name: name,
    p_class: cls,
    p_description: description,
    p_pin: pin,
    p_consent: consent,
  });
export const mdnLogin = (name: string, pin: string) =>
  rpc<MdnLoginResult>("mdn_login", { p_name: name, p_pin: pin });
export const mdnGetMe = (token: string) => rpc<MdnMe>("mdn_get_me", { p_token: token });
export const mdnUpdateMe = (token: string, cls: string, description: string) =>
  rpc<MdnMe>("mdn_update_me", { p_token: token, p_class: cls, p_description: description });
export const mdnMyTarget = (token: string) => rpc<MdnTarget>("mdn_my_target", { p_token: token });
