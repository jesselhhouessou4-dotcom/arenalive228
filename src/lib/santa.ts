// YOU ARE SANTA (Vioum) — appels à la base (fonctions sécurisées) et session de l'appareil.
// Types et fonctions pures : voir santa-core.ts (réexportés ici).
// Les tables « santa_* » sont créées par drizzle/migrations/0007_you_are_santa.sql.
// Comme src/integrations/supabase/types.ts est généré automatiquement (et ne les connaît pas encore),
// on utilise un client non typé ici : tous les types utiles sont définis dans santa-core.ts.
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { santaErr, type LoginResult, type MyDashboard, type RevealResult, type RosterEntry } from "./santa-core";
export * from "./santa-core";

export const santaDb = supabase as unknown as SupabaseClient;

// ───────────────────────── Appels élèves (sans compte) ─────────────────────────
async function rpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await santaDb.rpc(name, args);
  if (error) throw new Error(santaErr(error));
  return data as T;
}
export const santaClassesPublic = () => rpc<{ id: string; name: string }[]>("santa_classes_public");
export const santaRoster = (classId: string, classCode: string) => rpc<RosterEntry[]>("santa_roster", { p_class_id: classId, p_class_code: classCode });
export const santaLogin = (classId: string, studentId: string, pin: string, classCode?: string, inviteCode?: string) =>
  rpc<LoginResult>("santa_login", { p_class_id: classId, p_student_id: studentId, p_pin: pin, p_class_code: classCode ?? null, p_invite_code: inviteCode ?? null });
export const santaMe = (token: string) => rpc<MyDashboard>("santa_me", { p_token: token });
export const santaReveal = (token: string, roundId: string) => rpc<RevealResult>("santa_reveal", { p_token: token, p_round_id: roundId });
export const santaGenerate = (classId: string) => rpc<number>("santa_generate_assignments", { p_class_id: classId });

// ───────────────────────── Session de l'appareil ─────────────────────────
const SESSION_KEY = "vioum.santa.session.v1";
export type SantaSession = { token: string; full_name: string; class_name: string };
export function loadSession(): SantaSession | null {
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as SantaSession) : null;
  } catch {
    return null;
  }
}
export function saveSession(s: SantaSession) {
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
