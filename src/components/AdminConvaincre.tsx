// CONVAINCRE LA MAJORITÉ — espace admin. Les droits sont vérifiés par la base (fonctions cm_* et RLS) ; l'interface ne fait que les refléter.
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowUp,
  ExternalLink,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  Upload,
  UserX,
} from "lucide-react";
import { toast } from "sonner";
import { BackLink, errMsg } from "@/components/admin-ui";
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
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { cmDb, cmRpc, cmScores } from "@/lib/cm-api";
import { compressImage } from "@/lib/queries";
import {
  CM_EVENT_PATH,
  CM_IMAGE_BUCKET,
  CM_IMPORT_MAX,
  STEP_LABELS,
  adminActions,
  cleanSpaces,
  filterQuestions,
  importableItems,
  markDuplicates,
  moveItem,
  paginate,
  rankScores,
  SCORE_RULES,
  parseImport,
  validateQuestion,
  type AdminAction,
  type CmLive,
  type CmPlayer,
  type CmQuestion,
  type CmRound,
  type CmSession,
  type CmSettings,
  type CmTag,
  type QuestionFilters,
} from "@/lib/cm";

const box = "rounded-2xl border bg-card p-4 space-y-3";
const sel = "h-10 rounded-md border bg-background px-3 text-sm";

async function fetchAllQuestions(): Promise<CmQuestion[]> {
  const out: CmQuestion[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await cmDb
      .from("cm_questions")
      .select("*")
      .order("sort_order")
      .order("created_at")
      .range(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...((data ?? []) as CmQuestion[]));
    if (!data || data.length < 1000) break;
  }
  return out;
}

const ACTION_LABEL: Record<
  Exclude<AdminAction, "none">,
  { label: string; run: () => Promise<unknown> }
> = {
  next: { label: "Question suivante", run: () => cmRpc("cm_next_question") },
  close_vote: { label: "Clôturer le vote", run: () => cmRpc("cm_close_vote") },
  start_debate: { label: "Lancer le débat", run: () => cmRpc("cm_start_debate") },
  start_vote2: { label: "Lancer le 2e vote", run: () => cmRpc("cm_start_vote2") },
};

export function AdminConvaincre() {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: ["cm-admin"] });

  const live = useQuery({
    queryKey: ["cm-admin", "live"],
    refetchInterval: 3000,
    queryFn: async () => {
      const { data, error } = await cmDb.from("cm_live").select("*").eq("id", 1).maybeSingle();
      if (error) throw new Error(error.message);
      return (data ?? null) as CmLive | null;
    },
  });
  const settings = useQuery({
    queryKey: ["cm-admin", "settings"],
    queryFn: async () => {
      const { data, error } = await cmDb.from("cm_settings").select("*").limit(1).maybeSingle();
      if (error) throw new Error(error.message);
      return data as CmSettings;
    },
  });
  const session = useQuery({
    queryKey: ["cm-admin", "session", live.data?.rev ?? 0],
    queryFn: async () => {
      const { data, error } = await cmDb
        .from("cm_sessions")
        .select("*")
        .eq("status", "active")
        .maybeSingle();
      if (error) throw new Error(error.message);
      return (data ?? null) as CmSession | null;
    },
  });
  const rounds = useQuery({
    queryKey: ["cm-admin", "rounds", session.data?.id ?? "none", live.data?.rev ?? 0],
    enabled: !!session.data,
    queryFn: async () => {
      const { data, error } = await cmDb
        .from("cm_rounds")
        .select("*")
        .eq("session_id", session.data!.id)
        .order("round_no");
      if (error) throw new Error(error.message);
      return (data ?? []) as CmRound[];
    },
  });
  const players = useQuery({
    queryKey: ["cm-admin", "players"],
    refetchInterval: 8000,
    queryFn: async () => {
      const { data, error } = await cmDb
        .from("cm_players")
        .select("id,pseudo,joined_at,last_seen")
        .order("joined_at");
      if (error) throw new Error(error.message);
      return (data ?? []) as CmPlayer[];
    },
  });
  const questions = useQuery({ queryKey: ["cm-admin", "questions"], queryFn: fetchAllQuestions });

  const act = useMutation({
    mutationFn: (fn: () => Promise<unknown>) => fn(),
    onSuccess: refresh,
    onError: (e) => toast.error(errMsg(e)),
  });

  const scores = useQuery({
    queryKey: ["cm-admin", "scores", live.data?.rev ?? 0],
    enabled: !!session.data,
    queryFn: () => cmScores(),
  });
  const autoOn = settings.data?.auto_mode ?? false;
  useEffect(() => {
    if (!autoOn) return;
    const t = setInterval(() => void cmRpc("cm_tick").catch(() => null), 3000); // fait avancer la partie même si aucun joueur n'est connecté
    return () => clearInterval(t);
  }, [autoOn]);

  const step = live.data?.step ?? "aucune";
  const hasSession = !!session.data;
  const playedIds = useMemo(
    () => new Set((rounds.data ?? []).map((r) => r.question_id).filter(Boolean) as string[]),
    [rounds.data],
  );
  const current = (rounds.data ?? []).find((r) => r.id === session.data?.current_round_id);

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4 pb-16">
      <BackLink to="/admin">Administration</BackLink>
      <h1 className="text-2xl font-extrabold">Convaincre la majorité</h1>
      <Link
        to={CM_EVENT_PATH as never}
        className="inline-flex items-center gap-1 text-sm font-semibold text-primary"
        target="_blank"
      >
        Ouvrir la page des joueurs <ExternalLink className="h-3.5 w-3.5" />
      </Link>

      <section className={box}>
        <h2 className="font-bold">Pilotage en direct</h2>
        {!hasSession ? (
          <StartForm
            onStart={(shuffle, excl) =>
              act.mutate(() =>
                cmRpc("cm_start_session", { p_shuffle: shuffle, p_exclude_played: excl }),
              )
            }
            busy={act.isPending}
          />
        ) : (
          <>
            <p className="text-sm">
              <span className="rounded-full bg-primary/15 px-2 py-0.5 font-semibold">
                {STEP_LABELS[step]}
              </span>
              {current && (
                <>
                  {" "}
                  · Question {current.round_no} : <em>{current.title}</em>
                </>
              )}
            </p>
            {(step === "vote1" || step === "vote2") && (
              <p className="text-sm">
                {live.data?.votes_done ?? 0}/{live.data?.votes_expected ?? 0} votes
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              {adminActions(step)
                .filter((a): a is Exclude<AdminAction, "none"> => a !== "none")
                .map((a) => (
                  <Button
                    key={a}
                    disabled={act.isPending}
                    onClick={() => act.mutate(ACTION_LABEL[a].run)}
                  >
                    {act.isPending && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
                    {a === "next" && step === "fin" ? "Rejouer la suite" : ACTION_LABEL[a].label}
                  </Button>
                ))}
            </div>
            <p className="text-xs text-muted-foreground">
              {(rounds.data ?? []).length} question(s) jouée(s) dans cette partie. La partie reprend
              où elle s'est arrêtée, sans répéter de question.
            </p>
            <ResetButtons
              onReset={(erase) => act.mutate(() => cmRpc("cm_reset_session", { p_erase: erase }))}
            />
          </>
        )}
      </section>

      <AutoBox settings={settings.data} onChanged={refresh} />
      {hasSession && (scores.data ?? []).length > 0 && (
        <section className={box}>
          <h2 className="font-bold">Classement de la partie</h2>
          <ol className="space-y-1 text-sm">
            {rankScores(scores.data ?? []).map((x) => (
              <li key={x.pseudo} className="flex justify-between gap-2">
                <span>
                  {x.rank}. {x.pseudo}
                </span>
                <span className="font-semibold">
                  {x.points} pt{x.points > 1 ? "s" : ""}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}
      <SettingsBox settings={settings.data} onChanged={refresh} />
      <PlayersBox
        players={players.data ?? []}
        onKick={(id) => act.mutate(() => cmRpc("cm_kick_player", { p_id: id }))}
      />
      <QuestionsBox
        questions={questions.data ?? []}
        loading={questions.isLoading}
        error={questions.error}
        playedIds={playedIds}
        onChanged={refresh}
      />
    </div>
  );
}

function StartForm({
  onStart,
  busy,
}: {
  onStart: (shuffle: boolean, exclude: boolean) => void;
  busy: boolean;
}) {
  const [shuffle, setShuffle] = useState(true);
  const [excl, setExcl] = useState(false);
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">Aucune partie en cours.</p>
      <label className="flex items-center gap-2 text-sm">
        <Checkbox checked={shuffle} onCheckedChange={(v) => setShuffle(v === true)} /> Ordre
        aléatoire
      </label>
      <label className="flex items-center gap-2 text-sm">
        <Checkbox checked={excl} onCheckedChange={(v) => setExcl(v === true)} /> Ne pas rejouer les
        questions des parties précédentes
      </label>
      <Button disabled={busy} onClick={() => onStart(shuffle, excl)}>
        Démarrer une partie
      </Button>
    </div>
  );
}

function ResetButtons({ onReset }: { onReset: (erase: boolean) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button variant="outline">Terminer et archiver</Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Terminer la partie ?</AlertDialogTitle>
            <AlertDialogDescription>
              La partie est archivée : l'historique des questions jouées est conservé. Les joueurs
              restent connectés.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={() => onReset(false)}>Archiver</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button variant="destructive">Réinitialiser et effacer</Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Effacer cette partie ?</AlertDialogTitle>
            <AlertDialogDescription>
              Les votes et le journal de cette partie sont supprimés définitivement. Les questions
              de la banque ne sont pas touchées.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={() => onReset(true)}>Effacer</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function AutoBox({
  settings,
  onChanged,
}: {
  settings: CmSettings | undefined;
  onChanged: () => void;
}) {
  const [v, setV] = useState<{ vote: string; reveal: string; verdict: string } | null>(null);
  const save = useMutation({
    mutationFn: (a: { on: boolean; vote: number; reveal: number; verdict: number }) =>
      cmRpc("cm_set_auto", {
        p_on: a.on,
        p_vote: a.vote,
        p_reveal: a.reveal,
        p_verdict: a.verdict,
      }),
    onSuccess: () => {
      onChanged();
      toast.success("Mode automatique enregistré");
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  if (!settings) return null;
  const cur = v ?? {
    vote: String(settings.auto_vote_seconds),
    reveal: String(settings.auto_reveal_seconds),
    verdict: String(settings.auto_verdict_seconds),
  };
  const num = (x: string) => Number(x) || 0;
  const send = (on: boolean) =>
    save.mutate({ on, vote: num(cur.vote), reveal: num(cur.reveal), verdict: num(cur.verdict) });
  const field = (label: string, key: "vote" | "reveal" | "verdict") => (
    <label className="text-sm">
      {label}
      <Input
        type="number"
        value={cur[key]}
        onChange={(e) => setV({ ...cur, [key]: e.target.value })}
        className="mt-1 w-28"
      />
    </label>
  );
  return (
    <section className={box}>
      <label className="flex items-center justify-between gap-3">
        <span className="font-bold">Mode automatique</span>
        <Switch
          checked={settings.auto_mode}
          disabled={save.isPending}
          onCheckedChange={(on) => send(on)}
        />
      </label>
      <p className="text-xs text-muted-foreground">
        La partie avance seule : vote, résultats, débat, 2e vote, verdict, question suivante. Les
        boutons manuels restent utilisables. Si personne ne vote, elle attend.
      </p>
      <div className="flex flex-wrap items-end gap-3">
        {field("Durée d'un vote (s)", "vote")}
        {field("Résultats affichés (s)", "reveal")}
        {field("Verdict affiché (s)", "verdict")}
        <Button
          variant="outline"
          disabled={save.isPending}
          onClick={() => send(settings.auto_mode)}
        >
          Enregistrer les durées
        </Button>
      </div>
      <details className="text-xs text-muted-foreground">
        <summary className="cursor-pointer">Barème des points</summary>
        <ul className="mt-1 list-disc pl-5">
          {SCORE_RULES.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </details>
    </section>
  );
}

function SettingsBox({
  settings,
  onChanged,
}: {
  settings: CmSettings | undefined;
  onChanged: () => void;
}) {
  const [secs, setSecs] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: (v: { adult: boolean; secs: number }) =>
      cmRpc("cm_set_settings", { p_adult: v.adult, p_debate_seconds: v.secs }),
    onSuccess: () => {
      onChanged();
      toast.success("Réglages enregistrés");
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const regen = useMutation({
    mutationFn: () => cmRpc("cm_regenerate_code"),
    onSuccess: onChanged,
    onError: (e) => toast.error(errMsg(e)),
  });
  if (!settings) return null;
  const s = secs ?? String(settings.debate_seconds);
  return (
    <section className={box}>
      <h2 className="font-bold">Réglages</h2>
      <label className="flex items-center justify-between gap-3 text-sm">
        <span>Autoriser les questions 18+</span>
        <Switch
          checked={settings.adult_enabled}
          onCheckedChange={(v) => save.mutate({ adult: v, secs: settings.debate_seconds })}
        />
      </label>
      <div className="flex items-end gap-2">
        <label className="text-sm">
          Durée du débat (secondes, 0 = pas de minuteur)
          <Input
            type="number"
            min={0}
            max={600}
            value={s}
            onChange={(e) => setSecs(e.target.value)}
            className="mt-1 w-32"
          />
        </label>
        <Button
          variant="outline"
          disabled={save.isPending}
          onClick={() =>
            save.mutate({
              adult: settings.adult_enabled,
              secs: Math.min(600, Math.max(0, Number(s) || 0)),
            })
          }
        >
          Enregistrer
        </Button>
      </div>
      <div className="flex items-center gap-2 text-sm">
        Code de la partie :{" "}
        <strong className="rounded bg-muted px-2 py-1 font-mono text-base">
          {settings.join_code}
        </strong>
        <Button
          size="sm"
          variant="outline"
          disabled={regen.isPending}
          onClick={() => regen.mutate()}
        >
          Changer
        </Button>
      </div>
    </section>
  );
}

function PlayersBox({ players, onKick }: { players: CmPlayer[]; onKick: (id: string) => void }) {
  return (
    <section className={box}>
      <h2 className="font-bold">Joueurs ({players.length})</h2>
      {players.length === 0 && (
        <p className="text-sm text-muted-foreground">Personne n'a encore rejoint.</p>
      )}
      <ul className="flex flex-wrap gap-2">
        {players.map((p) => {
          const online = Date.now() - +new Date(p.last_seen) < 120_000;
          return (
            <li
              key={p.id}
              className="flex items-center gap-1 rounded-full border px-3 py-1 text-sm"
            >
              <span
                className={`h-2 w-2 rounded-full ${online ? "bg-green-500" : "bg-muted-foreground/40"}`}
                aria-label={online ? "en ligne" : "absent"}
              />
              {p.pseudo}
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <button
                    aria-label={`Retirer ${p.pseudo}`}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <UserX className="h-4 w-4" />
                  </button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Retirer {p.pseudo} ?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Cette personne devra se reconnecter avec le code.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Annuler</AlertDialogCancel>
                    <AlertDialogAction onClick={() => onKick(p.id)}>Retirer</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

type Draft = {
  id?: string;
  title: string;
  option_a: string;
  option_b: string;
  tag: CmTag;
  image_url: string;
  image_a_url: string;
  image_b_url: string;
};
const emptyDraft: Draft = {
  title: "",
  option_a: "",
  option_b: "",
  tag: "tout_public",
  image_url: "",
  image_a_url: "",
  image_b_url: "",
};

function QuestionsBox({
  questions,
  loading,
  error,
  playedIds,
  onChanged,
}: {
  questions: CmQuestion[];
  loading: boolean;
  error: unknown;
  playedIds: Set<string>;
  onChanged: () => void;
}) {
  const [filters, setFilters] = useState<QuestionFilters>({
    search: "",
    tag: "tous",
    status: "toutes",
  });
  const [page, setPage] = useState(1);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [importing, setImporting] = useState(false);

  const filtered = useMemo(
    () => filterQuestions(questions, filters, playedIds),
    [questions, filters, playedIds],
  );
  const pg = paginate(filtered, page);
  const unfiltered = !filters.search && filters.tag === "tous" && filters.status === "toutes";

  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error: e } = await cmDb.from("cm_questions").delete().eq("id", id);
      if (e) throw new Error(e.message);
    },
    onSuccess: onChanged,
    onError: (e) => toast.error(errMsg(e)),
  });
  const reorder = useMutation({
    mutationFn: (ids: string[]) => cmRpc("cm_reorder_questions", { p_ids: ids }),
    onSuccess: onChanged,
    onError: (e) => toast.error(errMsg(e)),
  });
  const move = (id: string, delta: number) => {
    const ids = questions.map((q) => q.id);
    const from = ids.indexOf(id);
    reorder.mutate(moveItem(ids, from, from + delta));
  };
  const setF = (p: Partial<QuestionFilters>) => {
    setFilters((f) => ({ ...f, ...p }));
    setPage(1);
  };

  return (
    <section className={box}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold">Questions ({questions.length})</h2>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => setImporting(true)}>
            <Upload className="mr-1 h-4 w-4" />
            Importer
          </Button>
          <Button size="sm" onClick={() => setDraft(emptyDraft)}>
            <Plus className="mr-1 h-4 w-4" />
            Ajouter
          </Button>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Input
          placeholder="Rechercher…"
          value={filters.search}
          onChange={(e) => setF({ search: e.target.value })}
          className="min-w-0 flex-1"
        />
        <select
          aria-label="Catégorie"
          className={sel}
          value={filters.tag}
          onChange={(e) => setF({ tag: e.target.value as QuestionFilters["tag"] })}
        >
          <option value="tous">Toutes catégories</option>
          <option value="tout_public">Tout public</option>
          <option value="18plus">18+</option>
        </select>
        <select
          aria-label="Statut"
          className={sel}
          value={filters.status}
          onChange={(e) => setF({ status: e.target.value as QuestionFilters["status"] })}
        >
          <option value="toutes">Toutes</option>
          <option value="a_jouer">À jouer</option>
          <option value="jouee">Déjà jouée</option>
        </select>
      </div>
      {loading && <p className="text-sm text-muted-foreground">Chargement…</p>}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          Impossible de charger les questions. La migration 0015 est-elle exécutée ?
        </p>
      ) : null}
      <ul className="divide-y">
        {pg.items.map((q) => (
          <li key={q.id} className="flex items-start gap-2 py-2">
            <div className="min-w-0 flex-1">
              <p className="break-words text-sm font-semibold">{q.title}</p>
              <p className="break-words text-xs text-muted-foreground">
                {q.option_a} · {q.option_b}
              </p>
              <p className="mt-1 text-xs">
                {q.tag === "18plus" && (
                  <span className="mr-1 rounded bg-destructive/15 px-1.5 py-0.5 font-semibold text-destructive">
                    18+
                  </span>
                )}
                {playedIds.has(q.id) && (
                  <span className="rounded bg-muted px-1.5 py-0.5">Déjà jouée</span>
                )}
              </p>
            </div>
            {unfiltered && (
              <div className="flex flex-col">
                <button
                  aria-label="Monter"
                  className="p-0.5 text-muted-foreground hover:text-foreground"
                  onClick={() => move(q.id, -1)}
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
                <button
                  aria-label="Descendre"
                  className="p-0.5 text-muted-foreground hover:text-foreground"
                  onClick={() => move(q.id, 1)}
                >
                  <ArrowDown className="h-4 w-4" />
                </button>
              </div>
            )}
            <Button
              size="icon"
              variant="ghost"
              aria-label="Modifier"
              onClick={() =>
                setDraft({
                  id: q.id,
                  title: q.title,
                  option_a: q.option_a,
                  option_b: q.option_b,
                  tag: q.tag,
                  image_url: q.image_url ?? "",
                  image_a_url: q.image_a_url ?? "",
                  image_b_url: q.image_b_url ?? "",
                })
              }
            >
              <Pencil className="h-4 w-4" />
            </Button>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button size="icon" variant="ghost" aria-label="Supprimer">
                  <Trash2 className="h-4 w-4" />
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Supprimer cette question ?</AlertDialogTitle>
                  <AlertDialogDescription>
                    « {q.title} » sera retirée de la banque. L'historique des parties garde son
                    texte.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Annuler</AlertDialogCancel>
                  <AlertDialogAction onClick={() => del.mutate(q.id)}>Supprimer</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </li>
        ))}
      </ul>
      {!loading && pg.total === 0 && (
        <p className="text-sm text-muted-foreground">Aucune question ne correspond.</p>
      )}
      {!unfiltered && pg.total > 0 && (
        <p className="text-xs text-muted-foreground">
          Le changement d'ordre est disponible sans filtre.
        </p>
      )}
      <div className="flex items-center justify-between text-sm">
        <Button
          size="sm"
          variant="outline"
          disabled={pg.page <= 1}
          onClick={() => setPage(pg.page - 1)}
        >
          Précédent
        </Button>
        <span>
          Page {pg.page} / {pg.pages} · {pg.total} question(s)
        </span>
        <Button
          size="sm"
          variant="outline"
          disabled={pg.page >= pg.pages}
          onClick={() => setPage(pg.page + 1)}
        >
          Suivant
        </Button>
      </div>
      {draft && (
        <QuestionDialog
          draft={draft}
          onClose={() => setDraft(null)}
          onSaved={() => {
            setDraft(null);
            onChanged();
          }}
        />
      )}
      {importing && (
        <ImportDialog
          existing={questions.map((q) => q.title)}
          onClose={() => setImporting(false)}
          onDone={() => {
            setImporting(false);
            onChanged();
          }}
        />
      )}
    </section>
  );
}

function ImageField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const pick = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true);
    try {
      const blob = await compressImage(f, 1000, 0.82);
      const path = `questions/${crypto.randomUUID()}.jpg`;
      const { error } = await cmDb.storage
        .from(CM_IMAGE_BUCKET)
        .upload(path, blob, { contentType: "image/jpeg" });
      if (error) throw new Error(error.message);
      onChange(cmDb.storage.from(CM_IMAGE_BUCKET).getPublicUrl(path).data.publicUrl);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-1">
      <label className="text-sm font-medium">{label} (facultatif)</label>
      <div className="flex gap-2">
        <Input
          placeholder="https://… ou téléverser"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => ref.current?.click()}
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
        </Button>
        <input
          ref={ref}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => {
            void pick(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>
      {value && <img src={value} alt="" className="h-20 rounded-lg object-cover" />}
    </div>
  );
}

function QuestionDialog({
  draft,
  onClose,
  onSaved,
}: {
  draft: Draft;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [d, setD] = useState(draft);
  const set = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }));
  const save = useMutation({
    mutationFn: async () => {
      const row = {
        title: cleanSpaces(d.title),
        option_a: cleanSpaces(d.option_a),
        option_b: cleanSpaces(d.option_b),
        tag: d.tag,
        image_url: d.image_url.trim() || null,
        image_a_url: d.image_a_url.trim() || null,
        image_b_url: d.image_b_url.trim() || null,
      };
      const problem = validateQuestion(row);
      if (problem) throw new Error(problem);
      if (d.id) {
        const { error } = await cmDb.from("cm_questions").update(row).eq("id", d.id);
        if (error)
          throw new Error(error.code === "23505" ? "Cette question existe déjà." : error.message);
      } else {
        const { data: last } = await cmDb
          .from("cm_questions")
          .select("sort_order")
          .order("sort_order", { ascending: false })
          .limit(1)
          .maybeSingle();
        const { error } = await cmDb.from("cm_questions").insert({
          ...row,
          sort_order: ((last as { sort_order: number } | null)?.sort_order ?? 0) + 1,
        });
        if (error)
          throw new Error(error.code === "23505" ? "Cette question existe déjà." : error.message);
      }
    },
    onSuccess: () => {
      toast.success("Question enregistrée");
      onSaved();
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{d.id ? "Modifier la question" : "Nouvelle question"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <Textarea
            placeholder="Tu préfères… ?"
            value={d.title}
            maxLength={300}
            onChange={(e) => set({ title: e.target.value })}
          />
          <Input
            placeholder="Option A"
            value={d.option_a}
            maxLength={200}
            onChange={(e) => set({ option_a: e.target.value })}
          />
          <Input
            placeholder="Option B"
            value={d.option_b}
            maxLength={200}
            onChange={(e) => set({ option_b: e.target.value })}
          />
          <select
            aria-label="Catégorie"
            className={`${sel} w-full`}
            value={d.tag}
            onChange={(e) => set({ tag: e.target.value as CmTag })}
          >
            <option value="tout_public">Tout public</option>
            <option value="18plus">18+</option>
          </select>
          <ImageField
            label="Image générale"
            value={d.image_url}
            onChange={(v) => set({ image_url: v })}
          />
          <ImageField
            label="Image option A"
            value={d.image_a_url}
            onChange={(v) => set({ image_a_url: v })}
          />
          <ImageField
            label="Image option B"
            value={d.image_b_url}
            onChange={(v) => set({ image_b_url: v })}
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Annuler
          </Button>
          <Button disabled={save.isPending} onClick={() => save.mutate()}>
            Enregistrer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ImportDialog({
  existing,
  onClose,
  onDone,
}: {
  existing: string[];
  onClose: () => void;
  onDone: () => void;
}) {
  const [text, setText] = useState("");
  const parsed = useMemo(() => {
    const p = parseImport(text);
    return { format: p.format, lines: markDuplicates(p.lines, existing) };
  }, [text, existing]);
  const items = importableItems(parsed.lines);
  const bad = parsed.lines.filter((l) => l.error);
  const dups = parsed.lines.filter((l) => l.duplicate);
  const run = useMutation({
    mutationFn: () =>
      cmRpc<{ inserted: number; duplicates: number; invalid: unknown[] }>("cm_import_questions", {
        p_items: items,
      }),
    onSuccess: (r) => {
      toast.success(`${r.inserted} question(s) ajoutée(s), ${r.duplicates} doublon(s) ignoré(s)`);
      onDone();
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const onFile = async (f: File | undefined) => {
    if (f) setText(await f.text());
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Importer des questions</DialogTitle>
        </DialogHeader>
        <p className="text-xs text-muted-foreground">
          Une question par ligne : <code>Intitulé | Option A | Option B | catégorie | image</code>{" "}
          (catégorie et image facultatives). Les formats CSV (avec en-tête) et JSON sont aussi
          acceptés. Maximum {CM_IMPORT_MAX} par import.
        </p>
        <Textarea
          rows={8}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Tu préfères le thé ou le café ? | Le thé | Le café | tout public"
        />
        <input
          type="file"
          accept=".txt,.csv,.json,text/*,application/json"
          onChange={(e) => void onFile(e.target.files?.[0])}
          className="text-sm"
        />
        {parsed.format !== "vide" && (
          <div className="space-y-1 text-sm">
            <p>
              <strong>{items.length}</strong> prête(s) à importer · {dups.length} doublon(s) ·{" "}
              {bad.length} invalide(s){" "}
              <span className="text-muted-foreground">(format détecté : {parsed.format})</span>
            </p>
            {items.length > CM_IMPORT_MAX && (
              <p className="text-destructive">
                Trop de questions : {CM_IMPORT_MAX} maximum par import.
              </p>
            )}
            {bad.length > 0 && (
              <ul className="max-h-32 overflow-y-auto text-xs text-destructive">
                {bad.slice(0, 50).map((l) => (
                  <li key={l.line}>
                    Ligne {l.line} : {l.error}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Annuler
          </Button>
          <Button
            disabled={run.isPending || items.length === 0 || items.length > CM_IMPORT_MAX}
            onClick={() => run.mutate()}
          >
            Importer {items.length || ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
