import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, ChevronRight, Gift, LogOut, Radio, ShoppingBag, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { matchesQuery, tournamentsQuery } from "@/lib/queries";
import { AdminGate } from "@/components/admin-ui";
import { Empty, ErrorBox, LoadingList, Section, TeamBadge, formatDate } from "@/components/common";
import { FORMAT_LABEL, SPORT_CONFIG, STATUS_LABEL, type SportId } from "@/lib/sports";
import { Button } from "@/components/ui/button";
import { TournamentDialog } from "@/components/TournamentDialog";

export const Route = createFileRoute("/_authenticated/admin/")({
  head: () => ({
    meta: [
      { title: "Espace admin — gestion des tournois" },
      { name: "description", content: "Gestion des tournois, équipes, joueurs et matchs." },
      { property: "og:title", content: "Espace admin" },
      { property: "og:description", content: "Gestion des tournois et des matchs." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <AdminGate allowScorer>
      <AdminHome />
    </AdminGate>
  ),
});

function AdminHome() {
  const { user, isAdmin, isSuperAdmin } = useAuth();
  const qc = useQueryClient();
  const tournaments = useQuery({ ...tournamentsQuery(), enabled: isAdmin });
  const matches = useQuery(matchesQuery());
  const mine = (matches.data ?? []).filter((m) => isAdmin || m.scorer_id === user?.id);
  const active = mine.filter((m) => m.status !== "termine");

  async function signOut() {
    await qc.cancelQueries();
    await supabase.auth.signOut();
    window.location.replace("/auth");
  }

  return (
    <div className="space-y-8">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold uppercase tracking-widest text-accent">{isSuperAdmin ? "Super admin" : isAdmin ? "Administrateur" : "Marqueur"}</p>
          <h1 className="font-display text-3xl font-extrabold uppercase">Espace admin</h1>
          <p className="text-xs text-muted-foreground">{user?.email}</p>
        </div>
        <Button variant="ghost" size="sm" onClick={signOut}>
          <LogOut className="h-4 w-4" /> Déconnexion
        </Button>
      </div>

      <Section title={isAdmin ? "Matchs à gérer" : "Mes matchs attribués"}>
        {matches.isLoading ? (
          <LoadingList />
        ) : matches.error ? (
          <ErrorBox error={matches.error} />
        ) : !active.length ? (
          <Empty>{isAdmin ? "Aucun match à venir." : "Aucun match ne vous est attribué pour l'instant."}</Empty>
        ) : (
          active.map((m) => (
            <div key={m.id} className="flex items-center gap-3 rounded-2xl border bg-card p-3">
              <div className="flex -space-x-2">
                <TeamBadge team={m.team_a} size={32} />
                <TeamBadge team={m.team_b} size={32} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">
                  {m.team_a.name} – {m.team_b.name}
                </p>
                <p className="text-xs text-muted-foreground">
                  {m.status === "en_cours" ? `En cours · ${m.score_a}-${m.score_b}` : formatDate(m.scheduled_at)}
                </p>
              </div>
              {isAdmin && (
                <Button asChild variant="secondary" size="sm">
                  <Link to="/admin/matchs/$id" params={{ id: m.id }}>
                    Gérer
                  </Link>
                </Button>
              )}
              <Button asChild size="sm" className={m.status === "en_cours" ? "bg-live text-foreground hover:bg-live/90" : ""}>
                <Link to="/admin/live/$id" params={{ id: m.id }}>
                  <Radio className="h-4 w-4" /> Live
                </Link>
              </Button>
            </div>
          ))
        )}
      </Section>

      {isAdmin && (
        <>
          <Section title="Tournois" action={<TournamentDialog onDone={() => qc.invalidateQueries({ queryKey: ["tournaments"] })} />}>
            {tournaments.isLoading ? (
              <LoadingList rows={2} />
            ) : !tournaments.data?.length ? (
              <Empty>Créez votre premier tournoi.</Empty>
            ) : (
              tournaments.data.map((t) => (
                <Link key={t.id} to="/admin/tournois/$id" params={{ id: t.id }} className="flex items-center gap-3 rounded-2xl border bg-card p-4">
                  <span className="text-2xl">{SPORT_CONFIG[t.sport_id as SportId]?.emoji}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{t.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {FORMAT_LABEL[t.format]} · {STATUS_LABEL[t.status]}
                    </p>
                  </div>
                  <ChevronRight className="h-5 w-5 text-muted-foreground" />
                </Link>
              ))
            )}
          </Section>
          <Link to="/admin/utilisateurs" className="flex items-center gap-3 rounded-2xl border bg-card p-4">
            <Users className="h-5 w-5 text-primary" />
            <span className="flex-1 font-semibold">Utilisateurs, rôles et blocage</span>
            <ChevronRight className="h-5 w-5 text-muted-foreground" />
          </Link>
          <Link to="/admin/evenements" className="flex items-center gap-3 rounded-2xl border bg-card p-4">
            <CalendarDays className="h-5 w-5 text-primary" />
            <span className="flex-1 font-semibold">Événements (création, logo, couleurs, inscrits)</span>
            <ChevronRight className="h-5 w-5 text-muted-foreground" />
          </Link>
          <Link to="/admin/santa" className="flex items-center gap-3 rounded-2xl border bg-card p-4">
            <Gift className="h-5 w-5 text-primary" />
            <span className="flex-1 font-semibold">You Are Santa (Père Noël secret)</span>
            <ChevronRight className="h-5 w-5 text-muted-foreground" />
          </Link>
          <Link to="/admin/marche-de-noel" className="flex items-center gap-3 rounded-2xl border bg-card p-4">
            <ShoppingBag className="h-5 w-5 text-primary" />
            <span className="flex-1 font-semibold">Le tirage du Marché de Noël</span>
            <ChevronRight className="h-5 w-5 text-muted-foreground" />
          </Link>
          <Link to="/admin/convaincre" className="flex items-center gap-3 rounded-2xl border bg-card p-4">
            <Users className="h-5 w-5 shrink-0 text-primary" />
            <span className="min-w-0 flex-1 font-semibold">Convaincre la majorité</span>
            <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
          </Link>
          <Link to="/admin/idees-cadeaux" className="flex items-center gap-3 rounded-2xl border bg-card p-4">
            <Gift className="h-5 w-5 shrink-0 text-primary" />
            <span className="min-w-0 flex-1 font-semibold">Idées cadeaux du Marché de Noël</span>
            <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
          </Link>
        </>
      )}
    </div>
  );
}

