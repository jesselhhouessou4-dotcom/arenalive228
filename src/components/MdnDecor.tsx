// LE TIRAGE DU MARCHÉ DE NOËL — décor (guirlande lumineuse, auvent rayé) et écran d'ouverture.
// Le logo Vioum n'apparaît QUE dans l'écran d'ouverture (MdnIntro), nulle part ailleurs.
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { MDN_COLORS } from "@/lib/mdn";
import { cn } from "@/lib/utils";
import belbsLogo from "@/assets/belbs-logo-v2.png.asset.json";

const BULBS = ["#d8c0fa", "#ffffff", "#7bd16b", "#ffd966", "#d8c0fa", "#ff8a8a"];
const AWNING_RED = "#c8202a";

/** Guirlande : fil en demi-cercles et ampoules qui scintillent doucement (immobile si l'appareil demande moins d'animations). */
export function Garland({ className }: { className?: string }) {
  const count = 12;
  return (
    <div
      aria-hidden="true"
      className={cn("pointer-events-none relative h-9 w-full overflow-hidden", className)}
    >
      <style>{`@keyframes mdn-twinkle{0%,100%{opacity:1;filter:drop-shadow(0 0 6px var(--c))}50%{opacity:.45;filter:drop-shadow(0 0 1px var(--c))}}
@media (prefers-reduced-motion: reduce){.mdn-bulb{animation:none!important}}`}</style>
      <svg
        viewBox="0 0 240 36"
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full"
      >
        <path
          d="M0 4 Q10 22 20 4 T40 4 T60 4 T80 4 T100 4 T120 4 T140 4 T160 4 T180 4 T200 4 T220 4 T240 4"
          fill="none"
          stroke="#2b0306"
          strokeWidth="1.2"
        />
      </svg>
      {Array.from({ length: count }, (_, i) => {
        const color = BULBS[i % BULBS.length]!;
        const x = (i + 0.5) * (100 / count);
        return (
          <span
            key={i}
            className="mdn-bulb absolute top-[13px] block h-3.5 w-2.5 -translate-x-1/2 rounded-b-full rounded-t-[40%]"
            style={{
              left: `${x}%`,
              background: color,
              ["--c" as string]: color,
              boxShadow: `0 0 8px ${color}`,
              animation: `mdn-twinkle ${2.2 + (i % 4) * 0.5}s ease-in-out ${-(i * 0.37)}s infinite`,
            }}
          />
        );
      })}
    </div>
  );
}

/** Auvent rayé rouge et blanc, bord festonné. */
export function Awning({ height = 40 }: { height?: number }) {
  return (
    <div
      aria-hidden="true"
      className="w-full overflow-hidden"
      style={{ filter: "drop-shadow(0 4px 6px rgba(0,0,0,.35))" }}
    >
      <div
        style={{
          height,
          background: `repeating-linear-gradient(90deg, ${AWNING_RED} 0 28px, #ffffff 28px 56px)`,
        }}
      />
      <div className="flex" style={{ width: "calc(100% + 56px)" }}>
        {Array.from({ length: 40 }, (_, i) => (
          <span
            key={i}
            className="block h-3.5 w-7 shrink-0"
            style={{
              background: i % 2 === 0 ? AWNING_RED : "#ffffff",
              borderRadius: "0 0 28px 28px / 0 0 14px 14px",
            }}
          />
        ))}
      </div>
    </div>
  );
}

/** Titre en lettres blanches contourées. */
export function OutlinedTitle({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <h1
      className={cn(
        "font-display font-extrabold uppercase leading-[0.95] tracking-wide text-white",
        className,
      )}
      style={{
        WebkitTextStroke: "3px #3b0509",
        paintOrder: "stroke fill",
        textShadow: "0 3px 0 #3b0509, 0 6px 14px rgba(0,0,0,.35)",
      }}
    >
      {children}
    </h1>
  );
}

/** Logo BeLBS (fichier sur le CDN) ; si l'image manque, le nom en lettres. */
const LOGO_PUBLIC = "/belbs-logo.png";

function BelbsLogo() {
  const [failed, setFailed] = useState(false);
  const [src, setSrc] = useState(LOGO_PUBLIC);
  if (failed)
    return (
      <span
        className="font-display text-5xl font-extrabold tracking-wide text-white"
        aria-label="BeLBS"
      >
        BeLBS
      </span>
    );
  return (
    <img
      src={src}
      alt="BeLBS"
      className="h-16 w-auto max-w-[70vw] object-contain"
      onError={() => {
        // 1) fichier du dépôt (fonctionne partout, y compris Cloudflare) ; 2) fichier hébergé par Lovable ; 3) texte « BeLBS »
        if (src === LOGO_PUBLIC) setSrc(belbsLogo.url);
        else setFailed(true);
      }}
    />
  );
}

/** Logo Vioum : le V fait de deux capsules (lavande #d8c0fa et violet #8c79d3) + le mot VIOUM. */
function VioumLogo() {
  return (
    <span className="inline-flex items-center gap-3" aria-label="Vioum">
      <svg
        viewBox="0 0 160 150"
        height={52}
        width={56}
        role="img"
        aria-hidden="true"
        className="shrink-0"
      >
        <line
          x1="30"
          y1="30"
          x2="68"
          y2="118"
          stroke={MDN_COLORS.lavender}
          strokeWidth="38"
          strokeLinecap="round"
        />
        <line
          x1="132"
          y1="32"
          x2="90"
          y2="116"
          stroke="#8c79d3"
          strokeWidth="38"
          strokeLinecap="round"
        />
      </svg>
      <span className="font-display text-4xl font-extrabold uppercase leading-none tracking-wide text-white">
        Vioum
      </span>
    </span>
  );
}

/** Écran d'ouverture (une fois par session). */
export function MdnIntro({ onEnter }: { onEnter: () => void }) {
  return (
    <div className="flex min-h-screen flex-col" style={{ background: MDN_COLORS.red }}>
      <Garland />
      <Awning />
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-4 px-6 pb-10 pt-8 text-center">
        <BelbsLogo />
        <span
          className="font-display text-2xl font-bold uppercase tracking-widest"
          style={{ color: MDN_COLORS.lavender }}
        >
          et
        </span>
        <VioumLogo />
        <p className="font-semibold tracking-wide text-white/90">vous présentent</p>
        <OutlinedTitle className="mt-2 text-[2.9rem] sm:text-6xl">
          Le tirage du
          <br />
          Marché de Noël
        </OutlinedTitle>
        <button
          type="button"
          onClick={onEnter}
          className="mt-6 h-14 min-w-52 rounded-full px-10 font-display text-2xl font-extrabold uppercase tracking-wider text-[#2a0a0c] shadow-[0_6px_0_#6f59ab] transition active:translate-y-1 active:shadow-[0_2px_0_#6f59ab]"
          style={{ background: MDN_COLORS.lavender }}
        >
          Entrer
        </button>
        <Link
          to="/idees-cadeaux"
          className="inline-flex min-h-11 items-center justify-center rounded-full border border-white/30 px-5 text-sm font-bold text-white hover:bg-white/10"
        >
          Voir les idées cadeaux
        </Link>
      </div>
    </div>
  );
}
