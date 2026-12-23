import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Eye, EyeOff, Pencil, Trash2, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AdminGate, BackLink, errMsg } from "@/components/admin-ui";
import { Empty, ErrorBox, LoadingList, formatDate } from "@/components/common";
import { EventDialog } from "@/components/EventDialog";
import { EventLogo, PhaseBadge } from "@/components/EventTheme";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { EVENT_STATUS_LABEL, eventPhase, type EventStatus } from "@/lib/events";
import { useAuth } from "@/lib/auth";
import {
  allEventsQuery,
  allRegistrationCountsQuery,
  deleteEventLogoByUrl,
  type EventRow,
} from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/admin/evenements")({
  head: () => ({
    meta: [
      { title: "Admin — événements" },
      { name: "description", content: "Création et gestion des événements." },
    ],
  }),
  component: () => (
    <AdminGate>
      <AdminEvents />
    </AdminGate>
  ),
});

function AdminEvents() {
  const { canManageEvents } = useAuth();
  const qc = useQueryClient();
  const events = useQuery(allEventsQuery());
  const counts = useQuery(allRegistrationCountsQuery());
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["events"] });
    qc.invalidateQueries({ queryKey: ["event"] });
    qc.invalidateQueries({ queryKey: ["event-registrations"] });
  };

  async function setStatus(e: EventRow, status: EventStatus) {
    const { error } = await supabase.from("events").update({ status }).eq("id", e.id);
    if (error) return toast.error(errMsg(error));
    toast.success(status === "publie" ? "Événement publié" : "Événement masqué");
    refresh();
  }

  async function remove(e: EventRow) {
    const { error } = await supabase.from("events").delete().eq("id", e.id);
    if (error) return toast.error(errMsg(error));
    await deleteEventLogoByUrl(e.logo_url);
    toast.success("Événement supprimé");
    refresh();
  }

  return (
    <div className="space-y-4">
      <BackLink to="/admin">Espace admin</BackLink>
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-extrabold uppercase">Événements</h1>
        {canManageEvents && <EventDialog onDone={refresh} />}
      </div>
      <p className="text-sm text-muted-foreground">
        Un événement publié apparaît dans la page « Événements » du site. Un brouillon n'est visible
        que par les administrateurs.
        {!canManageEvents &&
          " Tu peux consulter les événements ; seul un super admin (ou un admin qu'il autorise) peut les créer ou les modifier."}
      </p>

      {events.isLoading ? (
        <LoadingList />
      ) : events.error ? (
        <ErrorBox error={events.error} onRetry={() => events.refetch()} />
      ) : !events.data?.length ? (
        <Empty>Crée ton premier événement.</Empty>
      ) : (
        events.data.map((e) => (
          <div key={e.id} className="space-y-3 rounded-2xl border bg-card p-3">
            <div className="flex items-center gap-3">
              <EventLogo event={e} size={52} />
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="truncate font-semibold">{e.title}</p>
                <div className="flex flex-wrap items-center gap-1.5">
                  <PhaseBadge phase={eventPhase(e)} />
                  <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-semibold">
                    {EVENT_STATUS_LABEL[e.status as EventStatus]}
                  </span>
                  {e.kind !== "standard" && (
                    <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-semibold">
                      Jeu
                    </span>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">{formatDate(e.starts_at)}</p>
              </div>
              {e.kind === "standard" && (
                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Users className="h-3.5 w-3.5" /> {counts.data?.[e.id] ?? 0}
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {canManageEvents && (
                <>
                  <EventDialog
                    initial={e}
                    onDone={refresh}
                    trigger={
                      <Button variant="secondary" size="sm">
                        <Pencil className="h-4 w-4" /> Modifier
                      </Button>
                    }
                  />
                  {e.status === "publie" ? (
                    <Button variant="ghost" size="sm" onClick={() => setStatus(e, "brouillon")}>
                      <EyeOff className="h-4 w-4" /> Masquer
                    </Button>
                  ) : (
                    <Button variant="ghost" size="sm" onClick={() => setStatus(e, "publie")}>
                      <Eye className="h-4 w-4" /> Publier
                    </Button>
                  )}
                </>
              )}
              {e.kind === "santa" ? (
                <Button asChild variant="ghost" size="sm">
                  <Link to="/admin/santa">Gérer le jeu</Link>
                </Button>
              ) : e.kind === "convaincre" ? (
                <Button asChild variant="ghost" size="sm">
                  <Link to="/admin/convaincre">Gérer le jeu</Link>
                </Button>
              ) : e.kind === "marche_noel" ? (
                <Button asChild variant="ghost" size="sm">
                  <Link to="/admin/marche-de-noel">Gérer le jeu</Link>
                </Button>
              ) : (
                <>
                  <Participants event={e} />
                  {canManageEvents && (
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="ghost" size="sm" aria-label={`Supprimer ${e.title}`}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Supprimer « {e.title} » ?</AlertDialogTitle>
                          <AlertDialogDescription>
                            L'événement et toutes ses inscriptions seront supprimés définitivement.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Annuler</AlertDialogCancel>
                          <AlertDialogAction onClick={() => remove(e)}>Supprimer</AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  )}
                </>
              )}
            </div>
          </div>
        ))
      )}
    </div>
  );
}

/** Liste des inscrits d'un événement (noms et e-mails : réservé aux administrateurs). */
function Participants({ event }: { event: EventRow }) {
  const [open, setOpen] = useState(false);
  const q = useQuery({
    queryKey: ["event-registrations", "list", event.id],
    enabled: open,
    queryFn: async () => {
      const regs = await supabase
        .from("event_registrations")
        .select("user_id, created_at")
        .eq("event_id", event.id)
        .order("created_at");
      if (regs.error) throw regs.error;
      const ids = (regs.data ?? []).map((r) => r.user_id);
      if (!ids.length) return [];
      const profiles = await supabase
        .from("profiles")
        .select("id, display_name, email")
        .in("id", ids);
      if (profiles.error) throw profiles.error;
      const byId = new Map((profiles.data ?? []).map((p) => [p.id, p]));
      return (regs.data ?? []).map((r) => ({ ...r, profile: byId.get(r.user_id) }));
    },
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm">
          <Users className="h-4 w-4" /> Inscrits
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Inscrits : {event.title}</DialogTitle>
        </DialogHeader>
        {q.isLoading ? (
          <LoadingList rows={2} />
        ) : q.error ? (
          <ErrorBox error={q.error} />
        ) : !q.data?.length ? (
          <Empty>Aucun inscrit pour l'instant.</Empty>
        ) : (
          <ul className="space-y-2">
            {q.data.map((r) => (
              <li key={r.user_id} className="rounded-xl border p-2 text-sm">
                <p className="font-semibold">{r.profile?.display_name ?? "Sans nom"}</p>
                <p className="text-xs text-muted-foreground">{r.profile?.email}</p>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
