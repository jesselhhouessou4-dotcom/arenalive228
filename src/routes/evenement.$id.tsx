import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, CalendarDays, Check, MapPin, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { errMsg } from "@/components/admin-ui";
import { ErrorBox, LoadingList, formatDate } from "@/components/common";
import { EventLogo, PhaseBadge } from "@/components/EventTheme";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { eventPhase, eventThemeStyle, joinState } from "@/lib/events";
import { eventParticipantsQuery, eventQuery, myRegistrationsQuery } from "@/lib/queries";

export const Route = createFileRoute("/evenement/$id")({
  head: () => ({
    meta: [
      { title: "Événement — Vioum" },
      { name: "description", content: "Détails de l'événement et inscription." },
    ],
  }),
  component: EventPage,
});

function EventPage() {
  const { id } = Route.useParams();
  const { user, isAdmin, blocked } = useAuth();
  const qc = useQueryClient();
  const q = useQuery(eventQuery(id));
  const count = useQuery(eventParticipantsQuery(id));
  const mine = useQuery(myRegistrationsQuery(user?.id));
  const [busy, setBusy] = useState(false);

  if (q.isLoading) return <LoadingList rows={2} />;
  if (q.error || !q.data)
    return (
      <div className="space-y-3">
        <Link to="/evenements" className="inline-flex items-center gap-1 text-sm font-semibold text-muted-foreground">
          <ArrowLeft className="h-4 w-4" /> Événements
        </Link>
        <ErrorBox error={new Error("Événement introuvable ou pas encore publié.")} />
      </div>
    );

  const ev = q.data;
  const phase = eventPhase(ev);
  const registered = (mine.data ?? []).includes(id);
  const participants = count.data ?? 0;
  const join = joinState(ev as Parameters<typeof joinState>[0], participants, { loggedIn: !!user, blocked, alreadyRegistered: registered });

  async function run(action: "join" | "leave") {
    setBusy(true);
    const { error } = await supabase.rpc(action === "join" ? "join_event" : "leave_event", { p_event: id });
    setBusy(false);
    if (error) return toast.error(errMsg(error));
    toast.success(action === "join" ? "Tu es inscrit !" : "Inscription annulée");
    qc.invalidateQueries({ queryKey: ["event-registrations"] });
    qc.invalidateQueries({ queryKey: ["event-participants", id] });
  }

  const hasOwnPage = !!ev.external_path;

  return (
    <div className="space-y-4" style={eventThemeStyle(ev)}>
      <Link to="/evenements" className="inline-flex items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Événements
      </Link>

      <div
        className="overflow-hidden rounded-3xl border"
        style={{ background: "var(--ev-bg)", color: "var(--ev-on-bg)", borderColor: "var(--ev-primary)" }}
      >
        <div className="flex items-center gap-4 p-5" style={{ background: "linear-gradient(135deg, var(--ev-primary), var(--ev-bg))" }}>
          <EventLogo event={ev} size={80} />
          <div className="min-w-0 space-y-2">
            <PhaseBadge phase={phase} />
            <h1 className="font-display text-3xl font-extrabold uppercase leading-tight" style={{ color: "var(--ev-on-bg)" }}>
              {ev.title}
            </h1>
          </div>
        </div>

        <div className="space-y-4 p-5">
          <div className="space-y-1.5 text-sm">
            <p className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4" style={{ color: "var(--ev-secondary)" }} />
              {formatDate(ev.starts_at)}
              {ev.ends_at ? ` → ${formatDate(ev.ends_at)}` : ""}
            </p>
            {ev.location && (
              <p className="flex items-center gap-2">
                <MapPin className="h-4 w-4" style={{ color: "var(--ev-secondary)" }} />
                {ev.location}
              </p>
            )}
            {!hasOwnPage && (
              <p className="flex items-center gap-2">
                <Users className="h-4 w-4" style={{ color: "var(--ev-secondary)" }} />
                {participants} inscrit{participants > 1 ? "s" : ""}
                {ev.max_participants ? ` sur ${ev.max_participants} places` : ""}
              </p>
            )}
          </div>

          {ev.description && <p className="whitespace-pre-wrap text-sm leading-relaxed opacity-90">{ev.description}</p>}

          <div className="space-y-2 pt-1">
            {hasOwnPage ? (
              <>
                <Button asChild className="w-full" style={{ background: "var(--ev-secondary)", color: "#111" }}>
                  <a href={ev.external_path!}>Participer</a>
                </Button>
                {ev.kind === "santa" && <p className="text-center text-xs opacity-70">Tu auras besoin du nom de ta classe et de son code de classe.</p>}
                {ev.kind === "marche_noel" && <p className="text-center text-xs opacity-70">Tu auras besoin de ton nom complet et d'un code personnel de 4 à 6 chiffres.</p>}
                {ev.kind === "convaincre" && <p className="text-center text-xs opacity-70">Tu auras besoin du code de la partie donné par l'animateur.</p>}
                {ev.kind === "convaincre" && isAdmin && (
                  <Button asChild variant="secondary" className="w-full">
                    <Link to="/admin/convaincre">Piloter la partie (admin)</Link>
                  </Button>
                )}
                {ev.kind === "marche_noel" && isAdmin && (
                  <Button asChild variant="secondary" className="w-full">
                    <Link to="/admin/marche-de-noel">Gérer le tirage (admin)</Link>
                  </Button>
                )}
                {ev.kind === "santa" && isAdmin && (
                  <Button asChild variant="secondary" className="w-full">
                    <Link to="/admin/santa">Gérer le jeu (admin)</Link>
                  </Button>
                )}
              </>
            ) : registered ? (
              <>
                <p className="flex items-center justify-center gap-2 rounded-xl p-3 text-sm font-semibold" style={{ background: "var(--ev-primary)", color: "var(--ev-on-primary)" }}>
                  <Check className="h-4 w-4" /> Tu es inscrit
                </p>
                {phase !== "termine" && (
                  <Button variant="ghost" className="w-full" disabled={busy} onClick={() => run("leave")}>
                    Annuler mon inscription
                  </Button>
                )}
              </>
            ) : !user ? (
              <Button asChild className="w-full" style={{ background: "var(--ev-secondary)", color: "#111" }}>
                <Link to="/auth">Se connecter pour participer</Link>
              </Button>
            ) : (
              <>
                <Button className="w-full" disabled={busy || !join.canJoin} onClick={() => run("join")} style={join.canJoin ? { background: "var(--ev-secondary)", color: "#111" } : undefined}>
                  Participer
                </Button>
                {!join.canJoin && join.reason && <p className="text-center text-xs opacity-70">{join.reason}</p>}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
