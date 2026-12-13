// YOU ARE SANTA — côté étudiant : choisir sa classe, se connecter par son nom, révéler son tirage.
// Aucun compte e-mail : code de classe (donné par l'admin) + code personnel à 4–6 chiffres créé à la 1re connexion.
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CalendarClock, Check, Gift, Lock, LogOut, Search, Sparkles } from "lucide-react";
import {
  budgetLabel,
  clearSession,
  loadSession,
  loginErrorMessage,
  longDate,
  saveSession,
  santaClassesPublic,
  santaLogin,
  santaMe,
  santaReveal,
  santaRoster,
  shortWhen,
  type MyRound,
  type RevealResult,
  type RosterEntry,
  type SantaSession,
} from "@/lib/santa";
import { cn } from "@/lib/utils";
import { SantaButton, SantaCard, SantaFrame, SantaTitle, VioumMark, santaInput } from "@/components/SantaUI";

export function SantaStudentApp() {
  const [session, setSession] = useState<SantaSession | null | undefined>(undefined);
  useEffect(() => setSession(loadSession()), []);

  return (
    <SantaFrame>
      <header className="mb-6 flex items-center justify-center">
        <VioumMark height={36} hat />
      </header>
      {session === undefined ? (
        <div className="h-48 animate-pulse rounded-2xl bg-white/5" />
      ) : session ? (
        <Dashboard
          session={session}
          onLogout={() => {
            clearSession();
            setSession(null);
          }}
        />
      ) : (
        <LoginFlow
          onLoggedIn={(s) => {
            saveSession(s);
            setSession(s);
          }}
        />
      )}
      <footer className="mt-10 text-center text-xs text-white/40">Un jeu organisé par Vioum · Ideas deserve better.</footer>
    </SantaFrame>
  );
}

// ───────────────────────────── Connexion ─────────────────────────────
type Step = "classe" | "code" | "nom" | "pin";

function LoginFlow({ onLoggedIn }: { onLoggedIn: (s: SantaSession) => void }) {
  const [step, setStep] = useState<Step>("classe");
  const [cls, setCls] = useState<{ id: string; name: string } | null>(null);
  const [code, setCode] = useState("");
  const [roster, setRoster] = useState<RosterEntry[]>([]);
  const [who, setWho] = useState<RosterEntry | null>(null);
  const [search, setSearch] = useState("");
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [invite, setInvite] = useState("");
  const [error, setError] = useState<string | null>(null);

  const classes = useQuery({ queryKey: ["santa-classes"], queryFn: santaClassesPublic, staleTime: 60_000 });

  const rosterMut = useMutation({
    mutationFn: () => santaRoster(cls!.id, code),
    onSuccess: (r) => {
      setRoster(r);
      setError(null);
      setStep("nom");
    },
    onError: (e: Error) => setError(e.message),
  });

  const loginMut = useMutation({
    mutationFn: () => santaLogin(cls!.id, who!.id, pin, code, invite),
    onSuccess: (r) => {
      if (!r.ok) return setError(loginErrorMessage(r));
      onLoggedIn({ token: r.token, full_name: r.full_name, class_name: r.class_name });
    },
    onError: (e: Error) => setError(e.message),
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? roster.filter((r) => r.full_name.toLowerCase().includes(q)) : roster;
  }, [roster, search]);

  const firstTime = who ? !who.claimed : false;
  const pinOk = /^[0-9]{4,6}$/.test(pin) && (!firstTime || (pin === pin2 && invite.trim().length >= 6));

  function back(to: Step) {
    setError(null);
    setStep(to);
  }

  return (
    <div className="space-y-6">
      <SantaTitle />
      <p className="text-center text-sm text-white/70">
        Chaque lundi, mercredi et vendredi, tire le nom d'un camarade de ta classe et fais-lui plaisir avec une petite attention.
      </p>

      {step === "classe" && (
        <SantaCard className="space-y-3">
          <h2 className="font-display text-xl font-bold uppercase">1 · Ta classe</h2>
          {classes.isLoading ? (
            <div className="h-24 animate-pulse rounded-xl bg-white/5" />
          ) : classes.error ? (
            <p className="text-sm text-[#ff8a8f]">{(classes.error as Error).message}</p>
          ) : !classes.data?.length ? (
            <p className="text-sm text-white/60">Aucune classe n'est encore ouverte. Reviens bientôt !</p>
          ) : (
            <div className="grid gap-2">
              {classes.data.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setCls(c);
                    setCode("");
                    setStep("code");
                  }}
                  className="flex h-12 items-center justify-between rounded-xl border border-white/10 bg-white/5 px-4 text-left font-semibold transition hover:border-[#8E78D9] hover:bg-white/10"
                >
                  {c.name}
                  <span className="text-[#8E78D9]">›</span>
                </button>
              ))}
            </div>
          )}
        </SantaCard>
      )}

      {step === "code" && cls && (
        <SantaCard className="space-y-3">
          <BackButton onClick={() => back("classe")} />
          <h2 className="font-display text-xl font-bold uppercase">2 · Code de classe</h2>
          <p className="text-sm text-white/70">
            Classe <b className="text-[#D9C2F8]">{cls.name}</b>. Le code a été partagé dans le groupe de ta classe.
          </p>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              setError(null);
              rosterMut.mutate();
            }}
          >
            <input
              className={cn(santaInput, "text-center font-display text-2xl uppercase tracking-[0.3em]")}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12))}
              placeholder="CODE"
              autoCapitalize="characters"
              autoComplete="off"
              inputMode="text"
              aria-label="Code de classe"
            />
            <ErrorLine text={error} />
            <SantaButton type="submit" disabled={code.length < 4 || rosterMut.isPending}>
              {rosterMut.isPending ? "Vérification…" : "Continuer"}
            </SantaButton>
          </form>
        </SantaCard>
      )}

      {step === "nom" && cls && (
        <SantaCard className="space-y-3">
          <BackButton onClick={() => back("code")} />
          <h2 className="font-display text-xl font-bold uppercase">3 · Qui es-tu ?</h2>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40" />
            <input className={cn(santaInput, "pl-10")} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cherche ton nom" aria-label="Cherche ton nom" />
          </div>
          <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
            {filtered.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  setWho(r);
                  setPin("");
                  setPin2("");
                  setError(null);
                  setStep("pin");
                }}
                className="flex min-h-12 w-full items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-left transition hover:border-[#8E78D9] hover:bg-white/10"
              >
                <span className="font-semibold">{r.full_name}</span>
                {r.claimed && <span className="shrink-0 text-[10px] uppercase tracking-wider text-white/40">déjà inscrit</span>}
              </button>
            ))}
            {!filtered.length && <p className="py-4 text-center text-sm text-white/50">Aucun nom trouvé. Vérifie l'orthographe ou préviens ton admin.</p>}
          </div>
        </SantaCard>
      )}

      {step === "pin" && who && (
        <SantaCard className="space-y-3">
          <BackButton onClick={() => back("nom")} />
          <h2 className="font-display text-xl font-bold uppercase">{firstTime ? "4 · Crée ton code" : "4 · Ton code personnel"}</h2>
          <p className="text-sm text-white/70">
            <b className="text-[#D9C2F8]">{who.full_name}</b>
            {firstTime ? " — entre le code d'invitation donné par ton admin, puis choisis 4 à 6 chiffres. Retiens-les : tu en auras besoin pour te reconnecter, et personne d'autre ne doit les connaître." : " — entre ton code personnel."}
          </p>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (!pinOk) return;
              setError(null);
              loginMut.mutate();
            }}
          >
            {firstTime && (
              <input
                className={cn(santaInput, "text-center font-display text-2xl uppercase tracking-[0.3em]")}
                value={invite}
                onChange={(e) => setInvite(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))}
                placeholder="Code d'invitation"
                autoComplete="off"
                aria-label="Code d'invitation personnel"
              />
            )}
            <input
              className={cn(santaInput, "text-center font-display text-3xl tracking-[0.5em]")}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="••••"
              type="password"
              inputMode="numeric"
              autoComplete={firstTime ? "new-password" : "current-password"}
              aria-label="Code personnel"
            />
            {firstTime && (
              <input
                className={cn(santaInput, "text-center font-display text-3xl tracking-[0.5em]")}
                value={pin2}
                onChange={(e) => setPin2(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="••••"
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                aria-label="Confirme ton code personnel"
              />
            )}
            {firstTime && pin2.length > 0 && pin !== pin2 && <p className="text-sm text-[#ff8a8f]">Les deux codes ne sont pas identiques.</p>}
            <ErrorLine text={error} />
            <SantaButton type="submit" disabled={!pinOk || loginMut.isPending}>
              {loginMut.isPending ? "Connexion…" : firstTime ? "C'est parti !" : "Me connecter"}
            </SantaButton>
          </form>
          {!firstTime && <p className="text-xs text-white/50">Code oublié ? Demande à ton admin de réinitialiser ton nom.</p>}
          {firstTime && <p className="text-xs text-white/50">Ce n'est pas ton nom ? Reviens en arrière. Si quelqu'un a pris ton nom, préviens ton admin.</p>}
        </SantaCard>
      )}
    </div>
  );
}

function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="inline-flex items-center gap-1 text-sm font-semibold text-white/60 hover:text-white">
      <ArrowLeft className="h-4 w-4" /> Retour
    </button>
  );
}

function ErrorLine({ text }: { text: string | null }) {
  return text ? (
    <p role="alert" className="rounded-lg bg-[#D8343A]/15 px-3 py-2 text-sm text-[#ff9ea2]">
      {text}
    </p>
  ) : null;
}

// ───────────────────────────── Tableau de bord ─────────────────────────────
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function Dashboard({ session, onLogout }: { session: SantaSession; onLogout: () => void }) {
  const qc = useQueryClient();
  const me = useQuery({
    queryKey: ["santa-me", session.token],
    queryFn: () => santaMe(session.token),
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
    retry: false,
  });
  const [revealed, setRevealed] = useState<RevealResult | null>(null);
  const [busyRound, setBusyRound] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const expired = me.error && /Session expirée/i.test((me.error as Error).message);
  useEffect(() => {
    if (expired) onLogout();
  }, [expired, onLogout]);

  const reveal = useMutation({
    // petit suspense (1,2 s) pour le plaisir, en parallèle de l'appel réel
    mutationFn: async (roundId: string) => (await Promise.all([santaReveal(session.token, roundId), sleep(1200)]))[0],
    onMutate: (roundId) => {
      setBusyRound(roundId);
      setError(null);
    },
    onSuccess: (r) => {
      setRevealed(r);
      qc.invalidateQueries({ queryKey: ["santa-me", session.token] });
    },
    onError: (e: Error) => setError(e.message),
    onSettled: () => setBusyRound(null),
  });

  const rounds = me.data?.rounds ?? [];
  const fullName = me.data?.student.full_name ?? session.full_name;

  return (
    <div className="space-y-5">
      <SantaTitle compact />
      <SantaCard className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="font-display text-xl font-bold uppercase">Salut 👋</p>
          <p className="truncate text-sm font-semibold text-[#D9C2F8]">{fullName}</p>
          <p className="truncate text-xs text-white/60">{session.class_name}</p>
        </div>
        <button type="button" onClick={onLogout} className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-white/60 hover:text-white">
          <LogOut className="h-4 w-4" /> Ce n'est pas moi
        </button>
      </SantaCard>

      <details className="group rounded-2xl border border-white/10 bg-white/[0.04] p-4 text-sm">
        <summary className="cursor-pointer list-none font-semibold text-[#D9C2F8]">📜 Les règles du jeu</summary>
        <ul className="mt-3 space-y-2 text-white/75">
          <li>🎁 Tu tires le nom d'un camarade de ta classe chaque lundi, mercredi et vendredi, en fin de journée.</li>
          <li>🤝 Tu lui offres une petite attention au prochain jour de cours.</li>
          <li>💸 Budget : 500 F maximum. L'intention compte plus que le prix : un snack, un mot, un stylo…</li>
          <li>🔁 Tu ne tires jamais deux fois la même personne.</li>
          <li>🎄 Le 25 décembre : cadeau de Noël au budget libre.</li>
          <li>🤫 Garde ton tirage secret jusqu'au bout !</li>
        </ul>
      </details>

      {error && <ErrorLineBox text={error} />}

      {me.isLoading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-2xl bg-white/5" />
          ))}
        </div>
      ) : me.error && !expired ? (
        <SantaCard className="space-y-3 text-center">
          <p className="text-sm text-[#ff9ea2]">{(me.error as Error).message}</p>
          <SantaButton variant="ghost" onClick={() => me.refetch()}>
            Réessayer
          </SantaButton>
        </SantaCard>
      ) : !rounds.length ? (
        <SantaCard className="text-center text-sm text-white/60">Le calendrier des tirages arrive très bientôt. 🎄</SantaCard>
      ) : (
        <div className="space-y-3">
          {rounds.map((r) => (
            <RoundCard key={r.id} round={r} busy={busyRound === r.id} onReveal={() => reveal.mutate(r.id)} />
          ))}
        </div>
      )}

      {revealed && <RevealOverlay result={revealed} onClose={() => setRevealed(null)} />}
    </div>
  );
}

function ErrorLineBox({ text }: { text: string }) {
  return (
    <p role="alert" className="rounded-xl bg-[#D8343A]/15 px-4 py-3 text-sm text-[#ff9ea2]">
      {text}
    </p>
  );
}

function RoundCard({ round, busy, onReveal }: { round: MyRound; busy: boolean; onReveal: () => void }) {
  const noel = round.kind === "noel";
  const open = round.state === "ouvert";
  return (
    <div
      className={cn(
        "rounded-2xl border p-4 transition",
        open ? "border-[#E6C170]/60 bg-[#E6C170]/[0.07] shadow-[0_0_30px_-8px_rgba(230,193,112,0.5)]" : "border-white/10 bg-white/[0.04]",
        round.state === "tire" && "border-[#8E78D9]/40",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-display text-lg font-bold uppercase leading-tight">{noel ? "🎄 " : ""}{round.label}</p>
          {round.gift_on && <p className="mt-0.5 text-xs text-white/60">À offrir : {longDate(round.gift_on)}</p>}
        </div>
        <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide", noel ? "bg-[#D8343A]/20 text-[#ff9ea2]" : "bg-[#8E78D9]/20 text-[#D9C2F8]")}>
          {budgetLabel(round.budget_fcfa)}
        </span>
      </div>

      <div className="mt-3">
        {round.state === "tire" && (
          <div className="flex items-center gap-3 rounded-xl bg-[#8E78D9]/15 px-4 py-3">
            <Gift className="h-5 w-5 shrink-0 text-[#D9C2F8]" />
            <div className="min-w-0">
              <p className="text-[11px] uppercase tracking-wider text-white/50">Tu offres à</p>
              <p className="truncate text-lg font-bold">{round.recipient}</p>
            </div>
            <Check className="ml-auto h-5 w-5 shrink-0 text-[#8E78D9]" />
          </div>
        )}
        {round.state === "ouvert" && (
          <SantaButton variant="gold" onClick={onReveal} disabled={busy}>
            <Sparkles className="h-5 w-5" /> {busy ? "Tirage en cours…" : "Tirer mon nom"}
          </SantaButton>
        )}
        {round.state === "a_venir" && (
          <p className="flex items-center gap-2 text-sm text-white/60">
            <CalendarClock className="h-4 w-4" /> Ouvre {shortWhen(round.opens_at)}
          </p>
        )}
        {round.state === "pas_pret" && (
          <p className="flex items-center gap-2 text-sm text-white/60">
            <Lock className="h-4 w-4" /> Ton tirage n'est pas encore prêt. Préviens ton admin.
          </p>
        )}
      </div>
    </div>
  );
}

function RevealOverlay({ result, onClose }: { result: RevealResult; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div role="dialog" aria-modal="true" aria-label="Ton tirage" className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-5 backdrop-blur-sm" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-sm space-y-4 rounded-3xl border border-[#E6C170]/50 bg-[#1A1B1D] p-6 text-center shadow-[0_0_60px_-10px_rgba(230,193,112,0.6)]">
        <p className="text-5xl">🎅</p>
        <p className="text-sm uppercase tracking-widest text-white/60">Tu es le Père Noël secret de</p>
        <p className="font-display text-4xl font-extrabold uppercase leading-tight text-[#EFEBD8]">{result.recipient}</p>
        <div className="space-y-1 text-sm text-white/70">
          <p>
            <b className="text-[#E6C170]">{budgetLabel(result.budget_fcfa)}</b> · l'intention compte plus que le prix
          </p>
          {result.gift_on && <p>À offrir : {longDate(result.gift_on)}</p>}
          <p className="pt-1 text-white/50">🤫 Garde ça secret !</p>
        </div>
        <SantaButton onClick={onClose}>J'ai compris</SantaButton>
      </div>
    </div>
  );
}
