// CONVAINCRE LA MAJORITÉ — appels à la base (client non typé : les tables cm_* ne figurent pas dans le fichier généré types.ts).
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { cmErr, type CmChoice, type CmScore, type CmState, type CmTick } from "./cm";

export const cmDb = supabase as unknown as SupabaseClient;

export async function cmRpc<T = unknown>(
  name: string,
  args: Record<string, unknown> = {},
): Promise<T> {
  const { data, error } = await cmDb.rpc(name, args);
  if (error) throw new Error(cmErr(error));
  return data as T;
}

export const cmJoin = (code: string, pseudo: string) =>
  cmRpc<{ token: string; pseudo: string }>("cm_join", { p_code: code, p_pseudo: pseudo });
export const cmState = (token: string) => cmRpc<CmState>("cm_state", { p_token: token });
export const cmVote = (token: string, choice: CmChoice) =>
  cmRpc("cm_vote", { p_token: token, p_choice: choice });
export const cmTick = () => cmRpc<CmTick>("cm_tick");
export const cmScores = (token?: string) =>
  cmRpc<CmScore[]>("cm_scores", token ? { p_token: token } : {});
