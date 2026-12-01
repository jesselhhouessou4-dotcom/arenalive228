// YOU ARE SANTA — éléments visuels communs (logo Vioum, cadre festif, neige légère).
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export const SANTA_COLORS = {
  charcoal: "#1A1B1D",
  lavender: "#D9C2F8",
  violet: "#8E78D9",
  cream: "#EFEBD8",
  red: "#D8343A",
  gold: "#E6C170",
} as const;

/** Logo Vioum : le « V » en deux pilules (+ mot VIOUM), avec un bonnet de Père Noël en option. */
export function VioumMark({
  height = 40,
  hat = false,
  wordmark = true,
  tagline = false,
  className,
}: {
  height?: number;
  hat?: boolean;
  wordmark?: boolean;
  tagline?: boolean;
  className?: string;
}) {
  const vb = hat ? "-20 -44 190 194" : "0 0 160 150";
  const ratio = hat ? 190 / 194 : 160 / 150;
  return (
    <span className={cn("inline-flex items-center gap-3", className)} aria-label="Vioum">
      <svg viewBox={vb} height={height} width={height * ratio} role="img" aria-hidden="true" className="shrink-0">
        <line x1="30" y1="30" x2="68" y2="118" stroke={SANTA_COLORS.lavender} strokeWidth="38" strokeLinecap="round" />
        <line x1="132" y1="32" x2="90" y2="116" stroke={SANTA_COLORS.charcoal} strokeWidth="48" strokeLinecap="round" />
        <line x1="132" y1="32" x2="90" y2="116" stroke={SANTA_COLORS.violet} strokeWidth="38" strokeLinecap="round" />
        {hat && (
          <g transform="rotate(-14 30 14)">
            <path d="M2 16 C 8 -22, 44 -36, 74 -22 C 58 -14, 48 -2, 44 16 Z" fill={SANTA_COLORS.red} stroke="#B3202A" strokeWidth="2" />
            <rect x="-6" y="10" width="62" height="18" rx="9" fill={SANTA_COLORS.cream} />
            <circle cx="76" cy="-22" r="10" fill={SANTA_COLORS.cream} />
          </g>
        )}
      </svg>
      {wordmark && (
        <span className="flex flex-col leading-none">
          <span className="font-display font-extrabold uppercase tracking-wide" style={{ fontSize: height * 0.95, color: SANTA_COLORS.cream }}>
            Vioum
          </span>
          {tagline && (
            <span className="mt-1 text-[0.6rem] font-semibold uppercase tracking-[0.28em]" style={{ color: SANTA_COLORS.violet }}>
              Ideas deserve better.
            </span>
          )}
        </span>
      )}
    </span>
  );
}

// Flocons : positions fixes (pas de hasard au rendu, pour éviter tout décalage serveur/navigateur).
const FLAKES = Array.from({ length: 22 }, (_, i) => ({
  left: (i * 37 + 11) % 100,
  size: 3 + ((i * 5) % 5),
  delay: -((i * 1.7) % 14),
  duration: 11 + ((i * 3) % 9),
  drift: ((i * 13) % 40) - 20,
}));

export function Snow() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden motion-reduce:hidden">
      <style>{`@keyframes santa-fall{0%{transform:translate3d(0,-10vh,0);opacity:0}10%{opacity:.85}100%{transform:translate3d(var(--drift),110vh,0);opacity:.2}}`}</style>
      {FLAKES.map((f, i) => (
        <span
          key={i}
          className="absolute top-0 rounded-full bg-white/80"
          style={{
            left: `${f.left}%`,
            width: f.size,
            height: f.size,
            animation: `santa-fall ${f.duration}s linear ${f.delay}s infinite`,
            ["--drift" as string]: `${f.drift}px`,
          }}
        />
      ))}
    </div>
  );
}

/** Cadre de page : fond charbon Vioum, halo lavande, touche rouge/or de Noël, neige légère. */
export function SantaFrame({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#1A1B1D] text-[#F1ECFA]">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(60%_60%_at_50%_0%,rgba(142,120,217,0.38),transparent_70%)]" />
      <div aria-hidden="true" className="pointer-events-none absolute -right-24 top-40 h-64 w-64 rounded-full bg-[#D8343A]/10 blur-3xl" />
      <Snow />
      <div className={cn("relative mx-auto w-full max-w-md px-4 pb-16 pt-6", className)}>{children}</div>
    </div>
  );
}

export function SantaTitle({ compact = false }: { compact?: boolean }) {
  return (
    <div className="text-center">
      <p className="font-display font-extrabold uppercase leading-[0.9] tracking-tight" style={{ fontSize: compact ? 40 : 64 }}>
        <span className="text-[#EFEBD8]">You are</span>
        <br />
        <span className="bg-gradient-to-r from-[#D8343A] via-[#E6C170] to-[#D8343A] bg-clip-text text-transparent">Santa</span>
      </p>
    </div>
  );
}

// ───────────── petits éléments de formulaire aux couleurs du jeu ─────────────
export const santaInput =
  "h-12 w-full rounded-xl border border-white/10 bg-white/5 px-4 text-base text-[#F1ECFA] placeholder:text-white/40 outline-none transition focus:border-[#8E78D9] focus:ring-2 focus:ring-[#8E78D9]/40";

export function SantaButton({
  children,
  variant = "primary",
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "gold" }) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        "inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl px-5 text-base font-bold transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50",
        variant === "primary" && "bg-gradient-to-r from-[#8E78D9] to-[#A58FF0] text-[#1A1B1D] hover:brightness-110",
        variant === "gold" && "bg-gradient-to-r from-[#D8343A] to-[#E6623A] text-white hover:brightness-110",
        variant === "ghost" && "border border-white/15 bg-white/5 text-[#F1ECFA] hover:bg-white/10",
        className,
      )}
    >
      {children}
    </button>
  );
}

export function SantaCard({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("rounded-2xl border border-white/10 bg-white/[0.04] p-4 backdrop-blur", className)}>{children}</div>;
}
