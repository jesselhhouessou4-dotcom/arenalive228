import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Empty, ErrorBox, LoadingList, Section } from "@/components/common";
import { EventCard } from "@/components/EventTheme";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { splitEvents } from "@/lib/events";
import { myRegistrationsQuery, publishedEventsQuery } from "@/lib/queries";

export const Route = createFileRoute("/evenements")({
  head: () => ({
    meta: [
      { title: "Événements — Vioum" },
      { name: "description", content: "Les événements en cours et à venir : consulte-les et inscris-toi." },
      { property: "og:title", content: "Événements — Vioum" },
      { property: "og:description", content: "Événements en cours et à venir." },
    ],
  }),
  component: EventsPage,
});

function EventsPage() {
  const { user } = useAuth();
  const q = useQuery(publishedEventsQuery());
  const mine = useQuery(myRegistrationsQuery(user?.id));
  const registered = new Set(mine.data ?? []);
  const { enCours, aVenir, termines } = splitEvents(q.data ?? []);

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <h1 className="font-display text-3xl font-extrabold uppercase">Événements</h1>
        <p className="text-sm text-muted-foreground">Découvre ce qui se passe et inscris-toi pour participer.</p>
      </div>

      {!user && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border bg-card p-4">
          <p className="text-sm text-muted-foreground">Connecte-toi pour t'inscrire aux événements.</p>
          <Button asChild size="sm">
            <Link to="/auth">Connexion</Link>
          </Button>
        </div>
      )}

      {q.isLoading ? (
        <LoadingList />
      ) : q.error ? (
        <ErrorBox error={q.error} onRetry={() => q.refetch()} />
      ) : !q.data?.length ? (
        <Empty>Aucun événement pour l'instant. Reviens bientôt !</Empty>
      ) : (
        <>
          <Section title="En cours">
            {enCours.length ? enCours.map((e) => <EventCard key={e.id} event={e} registered={registered.has(e.id)} />) : <Empty>Aucun événement en cours.</Empty>}
          </Section>
          <Section title="À venir">
            {aVenir.length ? aVenir.map((e) => <EventCard key={e.id} event={e} registered={registered.has(e.id)} />) : <Empty>Rien de prévu pour le moment.</Empty>}
          </Section>
          {termines.length > 0 && (
            <Section title="Terminés">
              {termines.slice(0, 5).map((e) => (
                <EventCard key={e.id} event={e} registered={registered.has(e.id)} />
              ))}
            </Section>
          )}
        </>
      )}
    </div>
  );
}
