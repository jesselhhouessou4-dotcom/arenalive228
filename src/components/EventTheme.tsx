import { Link } from "@tanstack/react-router";
import { CalendarDays, MapPin } from "lucide-react";
import { formatDate } from "@/components/common";
import { EVENT_PHASE_LABEL, eventPhase, eventThemeStyle, type EventPhase } from "@/lib/events";
import type { EventRow } from "@/lib/queries";
import { cn } from "@/lib/utils";

type ThemeEvent = Pick<EventRow, "title" | "logo_url" | "color_primary" | "color_secondary" | "color_background">;

/** Logo de l'événement ; à défaut, la première lettre du titre aux couleurs de l'événement. */
export function EventLogo({ event, size = 56, className }: { event: ThemeEvent; size?: number; className?: string }) {
  const style = { width: size, height: size, ...eventThemeStyle(event) } as React.CSSProperties;
  if (event.logo_url)
    return (
      <span className={cn("inline-flex shrink-0 overflow-hidden rounded-2xl", className)} style={{ ...style, background: "var(--ev-bg)" }}>
        <img src={event.logo_url} alt={`Logo ${event.title}`} className="h-full w-full object-contain" loading="lazy" />
      </span>
    );
  return (
    <span
      aria-hidden
      className={cn("inline-flex shrink-0 items-center justify-center rounded-2xl font-display font-extrabold uppercase", className)}
      style={{ ...style, background: "var(--ev-primary)", color: "var(--ev-on-primary)", fontSize: size * 0.45 }}
    >
      {event.title.trim().charAt(0) || "?"}
    </span>
  );
}

export function PhaseBadge({ phase, className }: { phase: EventPhase; className?: string }) {
  return (
    <span
      className={cn(
        "rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide",
        phase === "en_cours" && "bg-live text-foreground",
        phase === "a_venir" && "bg-secondary text-foreground",
        phase === "termine" && "bg-muted text-muted-foreground",
        className,
      )}
    >
      {EVENT_PHASE_LABEL[phase]}
    </span>
  );
}

/** Carte d'un événement, aux couleurs de l'événement (liste publique). */
export function EventCard({ event, registered }: { event: EventRow; registered?: boolean }) {
  const phase = eventPhase(event);
  return (
    <Link
      to="/evenement/$id"
      params={{ id: event.id }}
      className="flex items-center gap-4 overflow-hidden rounded-2xl border p-3 transition active:scale-[0.99]"
      style={{ ...eventThemeStyle(event), background: "var(--ev-bg)", color: "var(--ev-on-bg)", borderColor: "var(--ev-primary)" }}
    >
      <EventLogo event={event} size={64} />
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <PhaseBadge phase={phase} />
          {registered && (
            <span className="rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase" style={{ background: "var(--ev-secondary)", color: "#111" }}>
              Inscrit
            </span>
          )}
        </div>
        <p className="truncate font-display text-xl font-bold leading-tight" style={{ color: "var(--ev-secondary)" }}>
          {event.title}
        </p>
        <p className="flex items-center gap-1.5 text-xs opacity-80">
          <CalendarDays className="h-3.5 w-3.5" />
          {formatDate(event.starts_at)}
          {event.ends_at ? ` → ${formatDate(event.ends_at)}` : ""}
        </p>
        {event.location && (
          <p className="flex items-center gap-1.5 text-xs opacity-80">
            <MapPin className="h-3.5 w-3.5" />
            {event.location}
          </p>
        )}
      </div>
    </Link>
  );
}
