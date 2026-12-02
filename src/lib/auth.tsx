import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

type AuthState = {
  user: User | null;
  roles: string[];
  loading: boolean;
  isAdmin: boolean;
  isScorer: boolean;
  /** Super admin : peut tout faire et ne peut pas être bloqué. */
  isSuperAdmin: boolean;
  /** Compte bloqué par un administrateur (jamais vrai pour un super admin). */
  blocked: boolean;
  blockedReason: string | null;
  /** Peut nommer des admins simples (super admin, ou admin autorisé par un super admin). */
  canGrantAdmin: boolean;
  /** Peut créer / modifier des événements (super admin, ou admin autorisé). */
  canManageEvents: boolean;
  refresh: () => Promise<void>;
};

const AuthContext = createContext<AuthState>({
  user: null,
  roles: [],
  loading: true,
  isAdmin: false,
  isScorer: false,
  isSuperAdmin: false,
  blocked: false,
  blockedReason: null,
  canGrantAdmin: false,
  canManageEvents: false,
  refresh: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [roles, setRoles] = useState<string[]>([]);
  const [blockedAt, setBlockedAt] = useState<string | null>(null);
  const [blockedReason, setBlockedReason] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [perms, setPerms] = useState({ grant: false, events: false });

  async function load(u: User | null) {
    setUser(u);
    if (u) {
      const [rolesRes, profileRes, permRes] = await Promise.all([
        supabase.from("user_roles").select("role").eq("user_id", u.id),
        supabase.from("profiles").select("blocked_at, blocked_reason").eq("id", u.id).maybeSingle(),
        supabase.from("admin_permissions").select("can_grant_admin, can_manage_events").eq("user_id", u.id).maybeSingle(),
      ]);
      setPerms({ grant: !!permRes.data?.can_grant_admin, events: !!permRes.data?.can_manage_events });
      setRoles((rolesRes.data ?? []).map((r) => r.role));
      setBlockedAt(profileRes.data?.blocked_at ?? null);
      setBlockedReason(profileRes.data?.blocked_reason ?? null);
    } else {
      setRoles([]);
      setPerms({ grant: false, events: false });
      setBlockedAt(null);
      setBlockedReason(null);
    }
    setLoading(false);
  }

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
        setTimeout(() => load(session?.user ?? null), 0);
      }
    });
    supabase.auth.getUser().then(({ data }) => load(data.user ?? null));
    return () => sub.subscription.unsubscribe();
  }, []);

  // Le super admin passe partout et ne peut jamais être bloqué (la base applique les mêmes règles).
  const isSuperAdmin = roles.includes("super_admin");
  const blocked = !!blockedAt && !isSuperAdmin;
  const isPlainAdmin = !blocked && roles.includes("admin");

  return (
    <AuthContext.Provider
      value={{
        user,
        roles,
        loading,
        isSuperAdmin,
        blocked,
        blockedReason: blocked ? blockedReason : null,
        // Un compte bloqué perd ses droits d'affichage (la base lui retire aussi les droits réels).
        isAdmin: !blocked && (roles.includes("admin") || isSuperAdmin),
        isScorer: !blocked && (roles.includes("marqueur") || isSuperAdmin),
        canGrantAdmin: isSuperAdmin || (isPlainAdmin && perms.grant),
        canManageEvents: isSuperAdmin || (isPlainAdmin && perms.events),
        refresh: async () => {
          const { data } = await supabase.auth.getUser();
          await load(data.user ?? null);
        },
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
