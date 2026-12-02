import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Ban, Crown, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AdminGate, BackLink, errMsg } from "@/components/admin-ui";
import { ErrorBox, LoadingList } from "@/components/common";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/_authenticated/admin/utilisateurs")({
  head: () => ({
    meta: [
      { title: "Admin — utilisateurs" },
      { name: "description", content: "Attribution des rôles et blocage des comptes." },
    ],
  }),
  component: () => (
    <AdminGate>
      <Users />
    </AdminGate>
  ),
});

type UserRow = {
  id: string;
  display_name: string | null;
  email: string | null;
  blocked_at: string | null;
  blocked_reason: string | null;
  roles: string[];
  can_grant_admin: boolean;
  can_manage_events: boolean;
};

function Users() {
  const { user: me, isSuperAdmin, canGrantAdmin } = useAuth();
  const [toBlock, setToBlock] = useState<UserRow | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [toPromote, setToPromote] = useState<UserRow | null>(null);

  const q = useQuery({
    queryKey: ["users"],
    queryFn: async () => {
      const [p, r, perm] = await Promise.all([
        supabase.from("profiles").select("*").order("created_at"),
        supabase.from("user_roles").select("*"),
        supabase.from("admin_permissions").select("*"),
      ]);
      if (p.error) throw p.error;
      return (p.data ?? []).map((u) => {
        const pr = (perm.data ?? []).find((x) => x.user_id === u.id);
        return {
          ...u,
          roles: (r.data ?? []).filter((x) => x.user_id === u.id).map((x) => x.role),
          can_grant_admin: !!pr?.can_grant_admin,
          can_manage_events: !!pr?.can_manage_events,
        };
      }) as UserRow[];
    },
  });

  async function setPermission(
    u: UserRow,
    key: "can_grant_admin" | "can_manage_events",
    on: boolean,
  ) {
    const { error } = await supabase.from("admin_permissions").upsert({
      user_id: u.id,
      can_grant_admin: key === "can_grant_admin" ? on : u.can_grant_admin,
      can_manage_events: key === "can_manage_events" ? on : u.can_manage_events,
      updated_at: new Date().toISOString(),
    });
    if (error) return toast.error(errMsg(error));
    toast.success("Autorisation mise à jour");
    q.refetch();
  }

  async function makeSuper(u: UserRow) {
    const { error } = await supabase
      .from("user_roles")
      .insert({ user_id: u.id, role: "super_admin" });
    if (error) return toast.error(errMsg(error));
    toast.success(`${u.display_name ?? u.email} est maintenant super admin`);
    setToPromote(null);
    q.refetch();
  }

  async function toggle(uid: string, role: "admin" | "marqueur", on: boolean) {
    const res = on
      ? await supabase.from("user_roles").insert({ user_id: uid, role })
      : await supabase.from("user_roles").delete().eq("user_id", uid).eq("role", role);
    if (res.error) return toast.error(errMsg(res.error));
    q.refetch();
  }

  async function block() {
    if (!toBlock) return;
    setBusy(true);
    const { error } = await supabase.rpc("block_user", {
      p_user: toBlock.id,
      ...(reason.trim() ? { p_reason: reason.trim() } : {}),
    });
    setBusy(false);
    if (error) return toast.error(errMsg(error));
    toast.success(`${toBlock.display_name ?? toBlock.email} est bloqué`);
    setToBlock(null);
    setReason("");
    q.refetch();
  }

  async function unblock(u: UserRow) {
    const { error } = await supabase.rpc("unblock_user", { p_user: u.id });
    if (error) return toast.error(errMsg(error));
    toast.success("Compte débloqué");
    q.refetch();
  }

  return (
    <div className="space-y-4">
      <BackLink to="/admin">Espace admin</BackLink>
      <h1 className="font-display text-3xl font-extrabold uppercase">Utilisateurs</h1>
      <p className="text-sm text-muted-foreground">
        Les personnes créent leur compte via « Connexion ».{" "}
        {isSuperAdmin
          ? "En tant que super admin, tu nommes les super admins, les admins et les marqueurs, tu choisis ce que chaque admin a le droit de faire et tu peux bloquer n'importe quel compte."
          : canGrantAdmin
            ? "Tu peux nommer des admins simples et des marqueurs, et bloquer des comptes simples. Seul un super admin retire un admin."
            : "Tu peux nommer des marqueurs et bloquer des comptes simples. Seul un super admin (ou un admin qu'il autorise) crée des admins."}
      </p>
      {q.isLoading ? (
        <LoadingList />
      ) : q.error ? (
        <ErrorBox error={q.error} />
      ) : (
        q.data!.map((u) => {
          const isSuper = u.roles.includes("super_admin");
          const isTargetAdmin = u.roles.includes("admin");
          const isMe = u.id === me?.id;
          const canBlock = !isSuper && !isMe && (isSuperAdmin || !isTargetAdmin);
          return (
            <div key={u.id} className="space-y-2 rounded-2xl border bg-card p-3">
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-1.5 font-semibold">
                    <span className="truncate">{u.display_name}</span>
                    {isSuper && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold uppercase text-primary-foreground">
                        <Crown className="h-3 w-3" /> Super admin
                      </span>
                    )}
                    {u.blocked_at && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-destructive px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                        <Ban className="h-3 w-3" /> Bloqué
                      </span>
                    )}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">{u.email}</p>
                  {u.blocked_at && u.blocked_reason && (
                    <p className="text-xs text-muted-foreground">Motif : {u.blocked_reason}</p>
                  )}
                </div>
                {!isSuper && (
                  <>
                    <label className="flex flex-col items-center text-[10px]">
                      Marqueur
                      <Switch
                        checked={u.roles.includes("marqueur")}
                        onCheckedChange={(v) => toggle(u.id, "marqueur", v)}
                      />
                    </label>
                    {canGrantAdmin && (
                      <label className="flex flex-col items-center text-[10px]">
                        Admin
                        <Switch
                          checked={isTargetAdmin}
                          disabled={isTargetAdmin && !isSuperAdmin}
                          onCheckedChange={(v) => toggle(u.id, "admin", v)}
                        />
                      </label>
                    )}
                  </>
                )}
                {isSuper && (
                  <ShieldCheck
                    className="h-5 w-5 text-primary"
                    aria-label="Protégé : ne peut pas être bloqué"
                  />
                )}
              </div>
              {isSuperAdmin && !isSuper && isTargetAdmin && (
                <div className="grid gap-2 rounded-xl bg-secondary p-2 text-xs sm:grid-cols-2">
                  <label className="flex items-center justify-between gap-2">
                    Peut nommer des admins
                    <Switch
                      checked={u.can_grant_admin}
                      onCheckedChange={(v) => setPermission(u, "can_grant_admin", v)}
                    />
                  </label>
                  <label className="flex items-center justify-between gap-2">
                    Peut créer / modifier des événements
                    <Switch
                      checked={u.can_manage_events}
                      onCheckedChange={(v) => setPermission(u, "can_manage_events", v)}
                    />
                  </label>
                </div>
              )}
              {isSuperAdmin && !isSuper && !u.blocked_at && (
                <div className="flex justify-end">
                  <Button variant="ghost" size="sm" onClick={() => setToPromote(u)}>
                    <Crown className="h-4 w-4" /> Nommer super admin
                  </Button>
                </div>
              )}
              {canBlock && (
                <div className="flex justify-end">
                  {u.blocked_at ? (
                    <Button variant="secondary" size="sm" onClick={() => unblock(u)}>
                      Débloquer
                    </Button>
                  ) : (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-destructive"
                      onClick={() => setToBlock(u)}
                    >
                      <Ban className="h-4 w-4" /> Bloquer
                    </Button>
                  )}
                </div>
              )}
            </div>
          );
        })
      )}

      <Dialog open={!!toPromote} onOpenChange={(o) => !o && setToPromote(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Nommer {toPromote?.display_name ?? toPromote?.email} super admin ?
            </DialogTitle>
            <DialogDescription>
              Un super admin a tous les droits, ne peut pas être bloqué et ne peut pas être retiré
              depuis le site.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setToPromote(null)}>
              Annuler
            </Button>
            <Button onClick={() => toPromote && makeSuper(toPromote)}>Confirmer</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!toBlock} onOpenChange={(o) => !o && setToBlock(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Bloquer {toBlock?.display_name ?? toBlock?.email} ?</DialogTitle>
            <DialogDescription>
              Cette personne perd tous ses droits (y compris admin ou marqueur) et ne peut plus
              s'inscrire aux événements. Tu pourras la débloquer à tout moment.
            </DialogDescription>
          </DialogHeader>
          <Input
            placeholder="Motif (facultatif)"
            value={reason}
            maxLength={200}
            onChange={(e) => setReason(e.target.value)}
          />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setToBlock(null)}>
              Annuler
            </Button>
            <Button variant="destructive" disabled={busy} onClick={block}>
              Bloquer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
