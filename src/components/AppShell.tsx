import type { ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { Ban, CalendarDays, Home, LogIn, LogOut, Shield, Trophy, UserRound } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/common";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";

export function AppShell({ children }: { children: ReactNode }) {
  const { user, isAdmin, isScorer, blocked, blockedReason } = useAuth();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const isLive = path.startsWith("/admin/live");
  // La page publique du jeu de Noël a son propre cadre (voir routes/santa.tsx).
  if (path === "/santa" || path.startsWith("/santa/")) return <>{children}</>;
  // Idem pour la page publique du Marché de Noël (voir routes/marche-de-noel.tsx).
  // Idem pour la page publique de Convaincre la majorité.
  if (path === "/convaincre-la-majorite" || path.startsWith("/convaincre-la-majorite/")) return <>{children}</>;
  if (path === "/marche-de-noel" || path.startsWith("/marche-de-noel/")) return <>{children}</>;

  // Compte bloqué par un administrateur : plus rien n'est accessible, sauf la déconnexion.
  if (user && blocked)
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <div className="w-full max-w-sm space-y-4 rounded-3xl border bg-card p-6 text-center">
          <Ban className="mx-auto h-10 w-10 text-destructive" />
          <h1 className="font-display text-2xl font-bold uppercase">Compte bloqué</h1>
          <p className="text-sm text-muted-foreground">Un administrateur a bloqué l'accès de ce compte.</p>
          {blockedReason && <p className="rounded-xl bg-secondary p-3 text-sm">Motif : {blockedReason}</p>}
          <Button variant="secondary" onClick={() => supabase.auth.signOut()}>
            <LogOut className="h-4 w-4" /> Se déconnecter
          </Button>
        </div>
      </div>
    );

  const showAdmin = !!user && (isAdmin || isScorer);
  const nav = [
    { to: "/", label: "Accueil", icon: Home, active: path === "/" },
    { to: "/tournois", label: "Tournois", icon: Trophy, active: path.startsWith("/tournoi") },
    { to: "/evenements", label: "Événements", icon: CalendarDays, active: path.startsWith("/evenement") },
    showAdmin
      ? { to: "/admin", label: "Espace admin", icon: Shield, active: path.startsWith("/admin") }
      : user
        ? { to: "/auth", label: "Mon compte", icon: UserRound, active: path.startsWith("/auth") }
        : { to: "/auth", label: "Connexion", icon: LogIn, active: path.startsWith("/auth") },
  ] as const;

  return (
    <div className="min-h-screen bg-background bg-hero bg-no-repeat">
      <header className="sticky top-0 z-30 border-b bg-background/80 backdrop-blur-lg">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-4">
          <Link to="/" aria-label="Accueil">
            <Logo />
          </Link>
          <nav className="hidden gap-1 sm:flex">
            {nav.map((n) => (
              <Link
                key={n.to}
                to={n.to}
                className={cn(
                  "rounded-full px-4 py-1.5 text-sm font-semibold text-muted-foreground transition hover:text-foreground",
                  n.active && "bg-secondary text-foreground",
                )}
              >
                {n.label}
              </Link>
            ))}
          </nav>
        </div>
      </header>
      <main className={cn("mx-auto max-w-3xl px-4 py-5", !isLive && "pb-28 sm:pb-10")}>{children}</main>
      {!isLive && (
        <nav className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg sm:hidden">
          <div className="grid grid-cols-4">
            {nav.map((n) => (
              <Link
                key={n.to}
                to={n.to}
                className={cn(
                  "flex flex-col items-center gap-1 py-2.5 text-[11px] font-semibold text-muted-foreground",
                  n.active && "text-primary",
                )}
              >
                <n.icon className="h-5 w-5" />
                {n.label}
              </Link>
            ))}
          </div>
        </nav>
      )}
    </div>
  );
}
