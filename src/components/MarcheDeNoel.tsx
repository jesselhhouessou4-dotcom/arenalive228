// LE TIRAGE DU MARCHÉ DE NOËL — page des joueurs (sans compte : nom complet + code personnel).
// Écran d'ouverture → inscription / connexion → fiche → (après le tirage) « Trouve ta personne mystère ».
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  Camera,
  Check,
  Clock,
  Gift,
  ImagePlus,
  Loader2,
  Lock,
  LogOut,
  PartyPopper,
  Pencil,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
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
import { Awning, Garland, MdnIntro, OutlinedTitle } from "@/components/MdnDecor";
import {
  DESC_MAX,
  HINT_TITLES,
  MDN_COLORS,
  MDN_POLL_MS,
  clearSession,
  clockOffsetMs,
  countdownTo,
  findNameInDescription,
  formatCountdown,
  formatLomeLong,
  formatLomeShort,
  introSeen,
  isSessionError,
  loadSession,
  loginErrorMessage,
  markIntroSeen,
  mdnErr,
  playerHintStates,
  progressSegments,
  saveSession,
  validateHintsUpdate,
  validateRegistration,
  type MdnMe,
  type MdnPhase,
  type MdnSession,
  type MdnStatus,
  type MdnTarget,
} from "@/lib/mdn";
import {
  mdnGetMe,
  mdnLogin,
  mdnMyTarget,
  mdnPublicStatus,
  mdnRegister,
  mdnUpdateMe,
} from "@/lib/mdn-api";
import { cancelMdnRegistration, getMdnPhotoLink, uploadMdnPhoto } from "@/lib/mdn.functions";
import { preparePhoto, type PreparedPhoto } from "@/lib/mdn-photo";
import { cn } from "@/lib/utils";

const { green: GREEN, lavender: LAVENDER, red: RED } = MDN_COLORS;

// ───────────────────────────── Petits éléments communs ─────────────────────────────
const inputCls =
  "h-12 w-full rounded-xl border-2 border-transparent bg-white px-4 text-base text-[#2a0a0c] placeholder:text-[#2a0a0c]/45 focus:border-[#d8c0fa] focus:outline-none focus:ring-2 focus:ring-[#d8c0fa]/60 disabled:opacity-60";
const cardCls = "rounded-2xl border border-white/15 bg-black/25 p-4 shadow-lg backdrop-blur-sm";

function PrimaryButton({
  className,
  children,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...rest}
      className={cn(
        "inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl px-5 font-display text-xl font-extrabold uppercase tracking-wide text-[#2a0a0c] transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      style={{ background: LAVENDER }}
    >
      {children}
    </button>
  );
}

function GhostButton({
  className,
  children,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...rest}
      className={cn(
        "inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/30 px-4 text-sm font-bold text-white transition hover:bg-white/10 active:scale-[0.98] disabled:opacity-50",
        className,
      )}
    >
      {children}
    </button>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-bold text-white">{label}</span>
      {children}
      {hint && <span className="block text-xs text-white/70">{hint}</span>}
    </label>
  );
}

function ErrorLine({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <p
      role="alert"
      className="rounded-xl bg-black/40 px-3 py-2 text-sm font-semibold text-[#ffd0d0]"
    >
      {children}
    </p>
  );
}

function Frame({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen text-white" style={{ background: RED }}>
      <Garland />
      <Awning height={28} />
      <main className="mx-auto w-full max-w-md space-y-4 px-4 pb-16 pt-5">
        <header className="text-center">
          <OutlinedTitle className="text-4xl">
            Le tirage du
            <br />
            Marché de Noël
          </OutlinedTitle>
        </header>
        <Link to="/idees-cadeaux" className="flex h-11 items-center justify-center gap-2 rounded-xl border border-white/30 text-sm font-bold text-white hover:bg-white/10">
          <Gift className="h-4 w-4" /> Voir les idées cadeaux
        </Link>
        {children}
      </main>
    </div>
  );
}

// ───────────────────────────── Horloge et compte à rebours ─────────────────────────────
function useNow(offsetMs: number, everyMs = 1000) {
  const [now, setNow] = useState(() => Date.now() + offsetMs);
  useEffect(() => {
    setNow(Date.now() + offsetMs);
    const id = window.setInterval(() => setNow(Date.now() + offsetMs), everyMs);
    return () => window.clearInterval(id);
  }, [offsetMs, everyMs]);
  return new Date(now);
}

function CountdownBanner({
  closesAt,
  offsetMs,
  onDone,
}: {
  closesAt: string;
  offsetMs: number;
  onDone?: () => void;
}) {
  const now = useNow(offsetMs);
  const c = countdownTo(closesAt, now);
  const fired = useRef(false);
  useEffect(() => {
    if (c.done && !fired.current) {
      fired.current = true;
      onDone?.();
    }
  }, [c.done, onDone]);
  return (
    <div className={cn(cardCls, "flex items-center gap-3")} role="timer" aria-live="off">
      <Clock className="h-6 w-6 shrink-0" style={{ color: LAVENDER }} />
      <div className="min-w-0">
        <p className="text-xs font-bold uppercase tracking-widest text-white/70">
          {c.done ? "Inscriptions terminées" : "Les inscriptions se terminent dans"}
        </p>
        <p className="font-display text-2xl font-extrabold tabular-nums">{formatCountdown(c)}</p>
        <p className="text-xs text-white/70">
          Clôture : {formatLomeLong(closesAt)} (heure de Lomé)
        </p>
      </div>
    </div>
  );
}

// ───────────────────────────── Photo ─────────────────────────────
function PhotoPicker({
  value,
  onChange,
  disabled,
}: {
  value: PreparedPhoto | null;
  onChange: (p: PreparedPhoto | null) => void;
  disabled?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function onFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const prepared = await preparePhoto(file);
      if (value) URL.revokeObjectURL(value.previewUrl);
      onChange(prepared);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Photo illisible.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="space-y-2">
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        aria-label="Choisir une photo"
        onChange={(e) => onFile(e.target.files?.[0])}
        disabled={disabled || busy}
      />
      <button
        type="button"
        disabled={disabled || busy}
        onClick={() => inputRef.current?.click()}
        className="flex w-full items-center gap-3 rounded-xl border-2 border-dashed border-white/40 bg-black/20 p-3 text-left transition hover:bg-black/30 disabled:opacity-60"
      >
        {value ? (
          <img
            src={value.previewUrl}
            alt="Aperçu de ta photo"
            className="h-20 w-20 shrink-0 rounded-xl object-cover"
          />
        ) : (
          <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl bg-white/10">
            {busy ? <Loader2 className="h-6 w-6 animate-spin" /> : <Camera className="h-7 w-7" />}
          </span>
        )}
        <span className="text-sm font-bold">
          {busy
            ? "Préparation de la photo…"
            : value
              ? "Changer de photo"
              : "Ajouter ma photo (obligatoire)"}
        </span>
      </button>
      <ErrorLine>{error}</ErrorLine>
    </div>
  );
}

function usePhotoLink(token: string | null, which: "own" | "target", enabled: boolean) {
  return useQuery({
    queryKey: ["mdn", "photo", which, token],
    enabled: !!token && enabled,
    staleTime: 4 * 60_000, // le lien signé dure 5 minutes
    refetchInterval: enabled ? 4 * 60_000 : false,
    retry: 1,
    queryFn: async () => (await getMdnPhotoLink({ data: { token: token!, which } })).url,
  });
}

// ───────────────────────────── Inscription ─────────────────────────────
function RegisterForm({
  status,
  offsetMs,
  onRegistered,
  onClosed,
}: {
  status: MdnStatus;
  offsetMs: number;
  onRegistered: (s: MdnSession, photoOk: boolean) => void;
  onClosed: () => void;
}) {
  const [name, setName] = useState("");
  const [cls, setCls] = useState("");
  const [pin, setPin] = useState("");
  const [desc, setDesc] = useState("");
  const [photo, setPhoto] = useState<PreparedPhoto | null>(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const bad = name && desc ? findNameInDescription(name, desc) : null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    const problem = validateRegistration({
      full_name: name,
      class_name: cls,
      description: desc,
      pin,
      consent,
      hasPhoto: !!photo,
    });
    if (problem) return setError(problem);
    setBusy(true);
    try {
      const r = await mdnRegister(name, cls, desc, pin, consent);
      const session = { token: r.token, full_name: r.full_name, class_name: r.class_name };
      saveSession(session);
      let photoOk = true;
      try {
        await uploadMdnPhoto({ data: { token: r.token, photoBase64: photo!.base64 } });
      } catch {
        photoOk = false;
      }
      onRegistered(session, photoOk);
    } catch (err) {
      setError(mdnErr(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <CountdownBanner closesAt={status.closes_at} offsetMs={offsetMs} onDone={onClosed} />

      <section className={cn(cardCls, "space-y-4")}>
        <h2 className="font-display text-2xl font-extrabold uppercase">Je m'inscris</h2>
        <Field label="Nom complet">
          <input
            className={inputCls}
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="name"
            maxLength={80}
            placeholder="Prénom et nom"
            required
          />
        </Field>
        <Field label="Classe">
          <input
            className={inputCls}
            value={cls}
            onChange={(e) => setCls(e.target.value)}
            maxLength={40}
            placeholder="Ex : 3e A"
            required
          />
        </Field>
        <Field
          label="Code personnel"
          hint="4 à 6 chiffres. Retiens-le : il te sert à revenir sur ta fiche."
        >
          <input
            className={inputCls}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="new-password"
            type="password"
            placeholder="••••"
            required
          />
        </Field>
      </section>

      <section className={cn(cardCls, "space-y-4")}>
        <h2 className="font-display text-2xl font-extrabold uppercase">Tes 3 indices</h2>
        <p className="text-sm text-white/80">
          Ta personne mystère devra te retrouver grâce à ces 3 indices, dévoilés un par un.
        </p>

        <div className="space-y-2 rounded-xl bg-white/10 p-3">
          <p
            className="text-xs font-extrabold uppercase tracking-widest"
            style={{ color: LAVENDER }}
          >
            Indice 1 · description et classe
          </p>
          <Field label="Décris-toi sans écrire ton nom">
            <textarea
              className={cn(inputCls, "h-28 resize-none py-3")}
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              maxLength={DESC_MAX}
              placeholder="Ex : Je joue de la guitare et je cours tous les matins…"
              required
            />
          </Field>
          <p className="flex justify-between text-xs text-white/70">
            <span>Ta classe sera montrée avec ta description.</span>
            <span className="tabular-nums">
              {desc.trim().length}/{DESC_MAX}
            </span>
          </p>
          {bad && <ErrorLine>Ta description contient ton nom (« {bad} »). Retire-le.</ErrorLine>}
        </div>

        <div className="space-y-2 rounded-xl bg-white/10 p-3">
          <p
            className="text-xs font-extrabold uppercase tracking-widest"
            style={{ color: LAVENDER }}
          >
            Indice 2 · ton nom
          </p>
          <p className="rounded-lg bg-black/25 px-3 py-2 text-base font-bold">
            {name.trim() || (
              <span className="font-normal text-white/60">Ton nom complet apparaîtra ici</span>
            )}
          </p>
          <p className="text-xs text-white/70">
            Déjà saisi plus haut : affiché ici pour information.
          </p>
        </div>

        <div className="space-y-2 rounded-xl bg-white/10 p-3">
          <p
            className="text-xs font-extrabold uppercase tracking-widest"
            style={{ color: LAVENDER }}
          >
            Indice 3 · ta photo
          </p>
          <PhotoPicker value={photo} onChange={setPhoto} disabled={busy} />
          <label className="flex items-start gap-3 text-sm">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-0.5 h-5 w-5 shrink-0 accent-[#d8c0fa]"
            />
            <span>J'accepte que ma photo soit montrée à la personne qui me tire au sort</span>
          </label>
        </div>
      </section>

      <ErrorLine>{error}</ErrorLine>
      <PrimaryButton type="submit" disabled={busy}>
        {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : null} Je m'inscris
      </PrimaryButton>
    </form>
  );
}

// ───────────────────────────── Connexion ─────────────────────────────
function LoginForm({
  onLoggedIn,
  compact,
}: {
  onLoggedIn: (s: MdnSession) => void;
  compact?: boolean;
}) {
  const [name, setName] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (!name.trim()) return setError("Écris ton nom complet.");
    setBusy(true);
    try {
      const r = await mdnLogin(name, pin);
      if (!r.ok) return setError(loginErrorMessage(r));
      const session = { token: r.token, full_name: r.full_name, class_name: r.class_name };
      saveSession(session);
      onLoggedIn(session);
    } catch (err) {
      setError(mdnErr(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className={cn(cardCls, "space-y-4")} noValidate>
      <h2 className="font-display text-2xl font-extrabold uppercase">
        {compact ? "Retrouver ma fiche" : "J'ai déjà un code"}
      </h2>
      <p className="text-sm text-white/80">
        Connecte-toi avec ton nom complet et ton code personnel.
      </p>
      <Field label="Nom complet">
        <input
          className={inputCls}
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoComplete="name"
          maxLength={80}
        />
      </Field>
      <Field label="Code personnel">
        <input
          className={inputCls}
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
          inputMode="numeric"
          pattern="[0-9]*"
          type="password"
          autoComplete="current-password"
        />
      </Field>
      <ErrorLine>{error}</ErrorLine>
      <PrimaryButton type="submit" disabled={busy}>
        {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : null} Me connecter
      </PrimaryButton>
    </form>
  );
}

// ───────────────────────────── Fiche du joueur ─────────────────────────────
function HintBox({ n, children }: { n: 1 | 2 | 3; children: ReactNode }) {
  return (
    <div className="space-y-1.5 rounded-xl bg-white/10 p-3">
      <p className="text-xs font-extrabold uppercase tracking-widest" style={{ color: LAVENDER }}>
        {HINT_TITLES[n - 1]}
      </p>
      {children}
    </div>
  );
}

function OwnPhoto({ token, hasPhoto }: { token: string; hasPhoto: boolean }) {
  const q = usePhotoLink(token, "own", hasPhoto);
  if (!hasPhoto) return null;
  if (q.isLoading) return <div className="h-40 w-32 animate-pulse rounded-xl bg-white/10" />;
  if (!q.data) return <p className="text-sm text-white/70">Photo enregistrée.</p>;
  return (
    <img
      src={q.data}
      alt="Ta photo"
      className="max-h-56 w-auto max-w-full rounded-xl object-cover"
    />
  );
}

function MyCard({
  session,
  me,
  phase,
  offsetMs,
  onLogout,
  onGone,
  onChanged,
  onClosed,
  photoJustFailed,
}: {
  session: MdnSession;
  me: MdnMe;
  phase: MdnPhase;
  offsetMs: number;
  onLogout: () => void;
  onGone: () => void;
  onChanged: () => void;
  onClosed: () => void;
  photoJustFailed: boolean;
}) {
  const qc = useQueryClient();
  const open = phase === "ouvert";
  const [editing, setEditing] = useState(false);
  const [cls, setCls] = useState(me.class_name);
  const [desc, setDesc] = useState(me.description);
  const [photo, setPhoto] = useState<PreparedPhoto | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const missingPhoto = !me.has_photo;
  const bad = editing ? findNameInDescription(me.full_name, desc) : null;

  async function sendPhoto(p: PreparedPhoto) {
    await uploadMdnPhoto({ data: { token: session.token, photoBase64: p.base64 } });
    qc.invalidateQueries({ queryKey: ["mdn", "photo"] });
  }

  async function saveEdit() {
    setError("");
    const problem = validateHintsUpdate(me.full_name, cls, desc);
    if (problem) return setError(problem);
    setBusy(true);
    try {
      await mdnUpdateMe(session.token, cls, desc);
      if (photo) await sendPhoto(photo);
      saveSession({ ...session, class_name: cls.trim() });
      toast.success("Indices mis à jour");
      setEditing(false);
      setPhoto(null);
      onChanged();
    } catch (e) {
      setError(mdnErr(e));
    } finally {
      setBusy(false);
    }
  }

  async function uploadMissing(p: PreparedPhoto | null) {
    if (!p) return;
    setBusy(true);
    setError("");
    try {
      await sendPhoto(p);
      toast.success("Photo enregistrée");
      onChanged();
    } catch (e) {
      setError(mdnErr(e));
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    setBusy(true);
    try {
      await cancelMdnRegistration({ data: { token: session.token } });
      clearSession();
      toast.success("Inscription annulée");
      onGone();
    } catch (e) {
      toast.error(mdnErr(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {open ? (
        <div className={cn(cardCls, "flex items-center gap-3")}>
          <span
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
            style={{ background: GREEN }}
          >
            <Check className="h-6 w-6" />
          </span>
          <div>
            <h2 className="font-display text-3xl font-extrabold uppercase leading-none">
              Tu es inscrit !
            </h2>
            <p className="text-sm text-white/80">{me.full_name}</p>
          </div>
        </div>
      ) : (
        <div className={cn(cardCls, "space-y-1")}>
          <h2 className="font-display text-2xl font-extrabold uppercase">
            Les inscriptions sont terminées.
          </h2>
          <p className="text-sm text-white/85">Le tirage sera annoncé bientôt.</p>
        </div>
      )}

      {open && <CountdownBanner closesAt={me.closes_at} offsetMs={offsetMs} onDone={onClosed} />}

      {missingPhoto && (
        <div className={cn(cardCls, "space-y-3 border-[#ffd966]/60")}>
          <p className="text-sm font-bold text-[#ffe9a8]">
            {photoJustFailed ? "Ta photo n'a pas pu être envoyée." : "Il manque ta photo."} Sans
            elle, tu ne participes pas au tirage.
          </p>
          {open ? (
            <PhotoPicker value={null} onChange={uploadMissing} disabled={busy} />
          ) : (
            <p className="text-sm text-white/80">
              Les inscriptions sont closes : la photo ne peut plus être ajoutée.
            </p>
          )}
        </div>
      )}

      <section className={cn(cardCls, "space-y-3")}>
        <h2 className="font-display text-2xl font-extrabold uppercase">Tes 3 indices</h2>
        {editing ? (
          <div className="space-y-3">
            <Field label="Classe">
              <input
                className={inputCls}
                value={cls}
                onChange={(e) => setCls(e.target.value)}
                maxLength={40}
              />
            </Field>
            <Field label="Décris-toi sans écrire ton nom">
              <textarea
                className={cn(inputCls, "h-28 resize-none py-3")}
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
                maxLength={DESC_MAX}
              />
            </Field>
            {bad && <ErrorLine>Ta description contient ton nom (« {bad} »). Retire-le.</ErrorLine>}
            <div className="space-y-1">
              <p className="text-sm font-bold">
                Photo (facultatif : garde l'ancienne ou change-la)
              </p>
              <PhotoPicker value={photo} onChange={setPhoto} disabled={busy} />
            </div>
            <ErrorLine>{error}</ErrorLine>
            <div className="grid grid-cols-2 gap-2">
              <GhostButton
                onClick={() => {
                  setEditing(false);
                  setCls(me.class_name);
                  setDesc(me.description);
                  setPhoto(null);
                  setError("");
                }}
                disabled={busy}
              >
                Annuler
              </GhostButton>
              <PrimaryButton className="h-11 text-lg" onClick={saveEdit} disabled={busy}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Enregistrer
              </PrimaryButton>
            </div>
          </div>
        ) : (
          <>
            <HintBox n={1}>
              <p className="text-base leading-snug">{me.description}</p>
              <p className="text-sm font-bold text-white/80">Classe : {me.class_name}</p>
            </HintBox>
            <HintBox n={2}>
              <p className="text-base font-bold">{me.full_name}</p>
            </HintBox>
            <HintBox n={3}>
              {me.has_photo ? (
                <OwnPhoto token={session.token} hasPhoto />
              ) : (
                <p className="text-sm text-white/70">Pas encore de photo.</p>
              )}
            </HintBox>
            {!missingPhoto && (
              <p className="text-xs text-white/70">
                Ta photo sera montrée à la personne qui te tire au sort, une fois l'indice 3
                débloqué.
              </p>
            )}
          </>
        )}
      </section>

      {open && !editing && (
        <div className="grid grid-cols-1 gap-2">
          <PrimaryButton onClick={() => setEditing(true)}>
            <Pencil className="h-5 w-5" /> Modifier mes indices
          </PrimaryButton>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <GhostButton disabled={busy}>
                <Trash2 className="h-4 w-4" /> Annuler mon inscription
              </GhostButton>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Annuler ton inscription ?</AlertDialogTitle>
                <AlertDialogDescription>
                  Ta fiche et ta photo seront supprimées. Tu pourras t'inscrire de nouveau avant la
                  clôture.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Garder mon inscription</AlertDialogCancel>
                <AlertDialogAction onClick={cancel}>Annuler mon inscription</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      )}

      <GhostButton onClick={onLogout} className="border-transparent text-white/80">
        <LogOut className="h-4 w-4" /> Me déconnecter
      </GhostButton>
    </div>
  );
}

// ───────────────────────────── Après le tirage : « Trouve ta personne mystère » ─────────────────────────────
function HintCard({
  n,
  unlocked,
  at,
  children,
}: {
  n: 1 | 2 | 3;
  unlocked: boolean;
  at: string | null;
  children?: ReactNode;
}) {
  return (
    <article
      className={cn(
        "rounded-2xl border p-4 transition",
        unlocked ? "border-[#d8c0fa]/70 bg-black/25" : "border-dashed border-white/30 bg-black/15",
      )}
      aria-label={HINT_TITLES[n - 1]}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-xs font-extrabold uppercase tracking-widest" style={{ color: LAVENDER }}>
          {HINT_TITLES[n - 1]}
        </p>
        {unlocked && at && (
          <span
            className="rounded-full px-2.5 py-0.5 text-[11px] font-bold"
            style={{ background: GREEN }}
          >
            Débloqué · {formatLomeShort(at)}
          </span>
        )}
      </div>
      {unlocked ? (
        children
      ) : (
        <div className="flex items-center gap-3 py-2 text-white/80">
          <Lock className="h-8 w-8 shrink-0" />
          <div>
            <p className="font-bold">Verrouillé</p>
            <p className="text-sm">Débloqué par l'organisateur</p>
          </div>
        </div>
      )}
    </article>
  );
}

function TargetPhoto({ token }: { token: string }) {
  const q = usePhotoLink(token, "target", true);
  if (q.isLoading) return <div className="h-64 w-full animate-pulse rounded-xl bg-white/10" />;
  if (q.error || !q.data)
    return (
      <p className="text-sm text-[#ffd0d0]">
        La photo n'a pas pu être chargée. Elle sera réessayée automatiquement.
      </p>
    );
  return (
    <img
      src={q.data}
      alt="Photo de ta personne mystère"
      className="max-h-96 w-full rounded-xl object-contain"
    />
  );
}

function TargetScreen({
  session,
  me,
  target,
  onLogout,
}: {
  session: MdnSession;
  me: MdnMe;
  target: MdnTarget | undefined;
  onLogout: () => void;
}) {
  const n = target?.hints_unlocked ?? me.hints_unlocked;
  const states = playerHintStates(n);
  const segs = progressSegments(n);

  if (target && !target.assigned)
    return (
      <div className="space-y-4">
        <div className={cn(cardCls, "space-y-2")}>
          <h2 className="font-display text-2xl font-extrabold uppercase">Le tirage a eu lieu</h2>
          <p className="text-sm text-white/85">
            Tu n'as pas été tiré au sort : seuls les inscrits avec une photo au moment du tirage y
            participent. Parle-en à l'organisateur.
          </p>
        </div>
        <GhostButton onClick={onLogout} className="border-transparent text-white/80">
          <LogOut className="h-4 w-4" /> Me déconnecter
        </GhostButton>
      </div>
    );

  return (
    <div className="space-y-4">
      <div className="space-y-3 text-center">
        <PartyPopper className="mx-auto h-8 w-8" style={{ color: LAVENDER }} />
        <h2 className="font-display text-4xl font-extrabold uppercase leading-none">
          Trouve ta personne mystère
        </h2>
        <div
          className="flex gap-1.5"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={3}
          aria-valuenow={n}
          aria-label={`${n} indice${n > 1 ? "s" : ""} débloqué${n > 1 ? "s" : ""} sur 3`}
        >
          {segs.map((on, i) => (
            <span
              key={i}
              className="h-3 flex-1 rounded-full transition-colors"
              style={{ background: on ? LAVENDER : "rgba(255,255,255,.2)" }}
            />
          ))}
        </div>
        <p className="text-sm text-white/80">
          {n} indice{n > 1 ? "s" : ""} sur 3 débloqué{n > 1 ? "s" : ""}. Les suivants arrivent tout
          seuls à l'écran.
        </p>
      </div>

      <div className={cn(cardCls, "flex items-center gap-3 border-[#ffd966]/50")}>
        <Gift className="h-6 w-6 shrink-0 text-[#ffd966]" />
        <p className="text-sm font-bold">
          Garde le secret : ne dis à personne qui tu dois retrouver.
        </p>
      </div>

      <HintCard n={1} unlocked={states[0] === "debloque"} at={target?.hint1_unlocked_at ?? null}>
        {target?.hint1 && (
          <div className="space-y-1">
            <p className="text-lg leading-snug">{target.hint1.description}</p>
            <p className="font-bold text-white/80">Classe : {target.hint1.class_name}</p>
          </div>
        )}
      </HintCard>
      <HintCard n={2} unlocked={states[1] === "debloque"} at={target?.hint2_unlocked_at ?? null}>
        {target?.hint2 && (
          <p className="font-display text-3xl font-extrabold uppercase">{target.hint2.full_name}</p>
        )}
      </HintCard>
      <HintCard n={3} unlocked={states[2] === "debloque"} at={target?.hint3_unlocked_at ?? null}>
        {states[2] === "debloque" && <TargetPhoto token={session.token} />}
      </HintCard>

      <GhostButton onClick={onLogout} className="border-transparent text-white/80">
        <LogOut className="h-4 w-4" /> Me déconnecter
      </GhostButton>
    </div>
  );
}

// ───────────────────────────── Application ─────────────────────────────
export function MarcheDeNoelApp() {
  const qc = useQueryClient();
  const [stage, setStage] = useState<"boot" | "intro" | "app">("boot");
  const [session, setSession] = useState<MdnSession | null>(null);
  const [photoFailed, setPhotoFailed] = useState(false);
  const [tab, setTab] = useState<"inscription" | "connexion">("inscription");

  useEffect(() => {
    setSession(loadSession());
    setStage(introSeen() ? "app" : "intro");
  }, []);

  const statusQ = useQuery({
    queryKey: ["mdn", "status"],
    queryFn: mdnPublicStatus,
    enabled: stage === "app",
    refetchInterval: MDN_POLL_MS,
    refetchOnWindowFocus: true,
  });
  const offsetMs = useMemo(
    () => (statusQ.data ? clockOffsetMs(statusQ.data.now) : 0),
    [statusQ.data],
  );

  const token = session?.token ?? null;
  const meQ = useQuery({
    queryKey: ["mdn", "me", token],
    queryFn: () => mdnGetMe(token!),
    enabled: stage === "app" && !!token,
    refetchInterval: MDN_POLL_MS,
    refetchOnWindowFocus: true,
    retry: (count, err) => !isSessionError(err) && count < 2,
  });
  const drawDone = (meQ.data?.phase ?? statusQ.data?.phase) === "tirage_fait";
  const targetQ = useQuery({
    queryKey: ["mdn", "target", token],
    queryFn: () => mdnMyTarget(token!),
    enabled: stage === "app" && !!token && drawDone,
    refetchInterval: MDN_POLL_MS, // le nouvel indice apparaît sans recharger
    refetchOnWindowFocus: true,
    retry: (count, err) => !isSessionError(err) && count < 2,
  });

  useEffect(() => {
    if (meQ.error && isSessionError(meQ.error)) {
      clearSession();
      setSession(null);
      toast.error("Session expirée. Reconnecte-toi.");
    }
  }, [meQ.error]);

  function logout() {
    clearSession();
    setSession(null);
    qc.removeQueries({ queryKey: ["mdn", "me"] });
    qc.removeQueries({ queryKey: ["mdn", "target"] });
    qc.removeQueries({ queryKey: ["mdn", "photo"] });
  }
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["mdn"] });
  };

  if (stage === "boot") return <div className="min-h-screen" style={{ background: RED }} />;
  if (stage === "intro")
    return (
      <MdnIntro
        onEnter={() => {
          markIntroSeen();
          setStage("app");
        }}
      />
    );

  const status = statusQ.data;
  // Le compte à rebours local peut passer à zéro avant la prochaine mise à jour du serveur.
  const phase: MdnPhase | undefined = meQ.data?.phase ?? status?.phase;

  let body: ReactNode;
  if (statusQ.isLoading || (token && meQ.isLoading)) {
    body = (
      <div className={cn(cardCls, "flex items-center justify-center gap-3 py-8")}>
        <Loader2 className="h-6 w-6 animate-spin" /> Chargement…
      </div>
    );
  } else if (statusQ.error || !status) {
    body = (
      <div className={cn(cardCls, "space-y-3")}>
        <ErrorLine>{mdnErr(statusQ.error ?? new Error("Service indisponible."))}</ErrorLine>
        <PrimaryButton onClick={() => statusQ.refetch()}>Réessayer</PrimaryButton>
      </div>
    );
  } else if (session && meQ.data) {
    const me = meQ.data;
    body =
      me.phase === "tirage_fait" ? (
        <TargetScreen session={session} me={me} target={targetQ.data} onLogout={logout} />
      ) : (
        <MyCard
          session={session}
          me={me}
          phase={me.phase}
          offsetMs={offsetMs}
          onLogout={logout}
          onGone={() => {
            logout();
            refresh();
          }}
          onChanged={refresh}
          onClosed={refresh}
          photoJustFailed={photoFailed}
        />
      );
  } else if (session && meQ.error) {
    body = (
      <div className={cn(cardCls, "space-y-3")}>
        <ErrorLine>{mdnErr(meQ.error)}</ErrorLine>
        <PrimaryButton onClick={() => meQ.refetch()}>Réessayer</PrimaryButton>
        <GhostButton onClick={logout}>Me déconnecter</GhostButton>
      </div>
    );
  } else if (phase === "ouvert") {
    body = (
      <>
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-black/30 p-1" role="tablist">
          {(["inscription", "connexion"] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={cn(
                "h-10 rounded-lg text-sm font-extrabold uppercase tracking-wide transition",
                tab === t ? "text-[#2a0a0c]" : "text-white/80",
              )}
              style={tab === t ? { background: LAVENDER } : undefined}
            >
              {t === "inscription" ? "Inscription" : "Connexion"}
            </button>
          ))}
        </div>
        <p className="text-center text-sm text-white/80">
          {status.count} inscrit{status.count > 1 ? "s" : ""} pour l'instant
        </p>
        {tab === "inscription" ? (
          <RegisterForm
            status={status}
            offsetMs={offsetMs}
            onRegistered={(s, photoOk) => {
              setSession(s);
              setPhotoFailed(!photoOk);
              if (photoOk) toast.success("Tu es inscrit !");
              else
                toast.error("Inscrit, mais la photo n'est pas partie : ajoute-la depuis ta fiche.");
              refresh();
            }}
            onClosed={refresh}
          />
        ) : (
          <LoginForm
            onLoggedIn={(s) => {
              setSession(s);
              refresh();
            }}
          />
        )}
      </>
    );
  } else {
    body = (
      <>
        <div className={cn(cardCls, "space-y-1 text-center")}>
          <h2 className="font-display text-2xl font-extrabold uppercase">
            {phase === "tirage_fait" ? "Le tirage a eu lieu" : "Les inscriptions sont terminées."}
          </h2>
          <p className="text-sm text-white/85">
            {phase === "tirage_fait"
              ? "Connecte-toi pour trouver ta personne mystère."
              : "Le tirage sera annoncé bientôt."}
          </p>
        </div>
        <LoginForm
          compact
          onLoggedIn={(s) => {
            setSession(s);
            refresh();
          }}
        />
      </>
    );
  }

  return <Frame>{body}</Frame>;
}
