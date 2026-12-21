// LE TIRAGE DU MARCHÉ DE NOËL — espace admin. Toutes les vérifications de droits sont faites par la base (fonctions mdn_* réservées
// aux admins, lecture des tables et du stockage réservée aux admins) ; l'interface ne fait que les refléter.
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Camera,
  Check,
  ExternalLink,
  Loader2,
  Lock,
  LockOpen,
  Shuffle,
  Trash2,
  Undo2,
} from "lucide-react";
import { toast } from "sonner";
import { BackLink, errMsg } from "@/components/admin-ui";
import { Empty, ErrorBox, LoadingList, Section } from "@/components/common";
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
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import {
  HINT_TITLES,
  MDN_EVENT_PATH,
  MDN_MIN_PLAYERS,
  MDN_PHOTO_BUCKET,
  adminHintStates,
  canRunDraw,
  completeParticipants,
  formatLomeLong,
  formatLomeShort,
  fromLomeInput,
  isSingleCycle,
  mdnPhase,
  toLomeInput,
  whoFindsWhom,
  type MdnAssignment,
  type MdnParticipantAdmin,
  type MdnSettings,
} from "@/lib/mdn";
import { mdnDb } from "@/lib/mdn-api";
import { cn } from "@/lib/utils";

const COLS = "id, full_name, class_name, description, photo_path, photo_consent, created_at"; // jamais pin_hash ni token_hash
const KEY = ["mdn-admin"] as const;

async function unwrap<T>(
  p: PromiseLike<{ data: T | null; error: { message: string } | null }>,
): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(errMsg(error));
  return data as T;
}

/** Efface toutes les photos de l'espace privé (par lots), même celles qui ne seraient plus rattachées à un inscrit. */
async function emptyPhotoBucket(): Promise<number> {
  const store = supabase.storage.from(MDN_PHOTO_BUCKET);
  let removed = 0;
  for (let guard = 0; guard < 50; guard++) {
    const { data, error } = await store.list("participants", { limit: 100 });
    if (error) throw new Error(errMsg(error));
    if (!data?.length) break;
    const { error: rmErr } = await store.remove(data.map((f) => `participants/${f.name}`));
    if (rmErr) throw new Error(errMsg(rmErr));
    removed += data.length;
  }
  return removed;
}

export function AdminMarcheDeNoel() {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: KEY });

  const settingsQ = useQuery({
    queryKey: [...KEY, "settings"],
    refetchInterval: 20_000,
    queryFn: () => unwrap<MdnSettings>(mdnDb.from("mdn_settings").select("*").eq("id", 1).single()),
  });
  const partsQ = useQuery({
    queryKey: [...KEY, "participants"],
    refetchInterval: 20_000,
    queryFn: () =>
      unwrap<MdnParticipantAdmin[]>(
        mdnDb.from("mdn_participants").select(COLS).order("created_at", { ascending: true }),
      ),
  });
  const assignQ = useQuery({
    queryKey: [...KEY, "assignments"],
    queryFn: () =>
      unwrap<MdnAssignment[]>(mdnDb.from("mdn_assignments").select("id, giver_id, receiver_id")),
  });

  const parts = partsQ.data ?? [];
  const settings = settingsQ.data;
  const drawDone = !!settings?.draw_done_at;
  const complete = completeParticipants(parts);
  const missing = parts.length - complete.length;

  // Miniatures : liens signés de courte durée (5 min), renouvelés ; visibles seulement par l'admin (politique de stockage).
  const paths = complete.map((p) => p.photo_path!).sort();
  const thumbsQ = useQuery({
    queryKey: [...KEY, "thumbs", paths.join("|")],
    enabled: paths.length > 0,
    staleTime: 4 * 60_000,
    refetchInterval: 4 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.storage
        .from(MDN_PHOTO_BUCKET)
        .createSignedUrls(paths, 300);
      if (error) throw new Error(errMsg(error));
      return Object.fromEntries(
        (data ?? [])
          .filter((d) => d.signedUrl && d.path)
          .map((d) => [d.path as string, d.signedUrl]),
      );
    },
  });

  const rpc = useMutation({
    mutationFn: async ({ fn, args }: { fn: string; args?: Record<string, unknown> }) => {
      const { data, error } = await mdnDb.rpc(fn, args);
      if (error) throw new Error(errMsg(error));
      return data;
    },
    onError: (e) => toast.error(errMsg(e)),
    onSettled: refresh,
  });

  if (settingsQ.isLoading || partsQ.isLoading) return <LoadingList rows={4} />;
  if (settingsQ.error || partsQ.error || !settings)
    return (
      <ErrorBox
        error={
          settingsQ.error ??
          partsQ.error ??
          new Error("Module non installé : exécute 0014_marche_de_noel.sql.")
        }
        onRetry={refresh}
      />
    );

  const phase = mdnPhase(settings);
  const hintStates = adminHintStates(settings.hints_unlocked, drawDone);
  const hintDates = [
    settings.hint1_unlocked_at,
    settings.hint2_unlocked_at,
    settings.hint3_unlocked_at,
  ];
  const rows = whoFindsWhom(parts, assignQ.data ?? []);
  const cycleOk = drawDone && isSingleCycle(assignQ.data ?? []);

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <BackLink to="/admin">Espace admin</BackLink>
        <Button asChild variant="secondary" size="sm">
          <Link to="/admin/idees-cadeaux">Gérer les idées cadeaux</Link>
        </Button>
        <h1 className="font-display text-3xl font-extrabold uppercase">
          Le tirage du Marché de Noël
        </h1>
        <p className="text-sm text-muted-foreground">
          Page des joueurs :{" "}
          <Link
            to={MDN_EVENT_PATH}
            className="inline-flex items-center gap-1 font-semibold text-primary"
          >
            {MDN_EVENT_PATH} <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </p>
      </div>

      <Stats
        parts={parts.length}
        withPhoto={complete.length}
        settings={settings}
        phase={phase}
        onSaved={refresh}
      />

      <Section title="Inscrits">
        {missing > 0 && !drawDone && (
          <div className="flex items-start gap-2 rounded-2xl border border-amber-500/50 bg-amber-500/10 p-3 text-sm">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
            <p>
              <strong>
                {missing} inscrit{missing > 1 ? "s" : ""} sans photo.
              </strong>{" "}
              Ils seront exclus du tirage tant que leur photo manque.
            </p>
          </div>
        )}
        {!parts.length ? (
          <Empty>Personne n'est encore inscrit.</Empty>
        ) : (
          <ul className="space-y-2">
            {parts.map((p) => (
              <ParticipantRow
                key={p.id}
                p={p}
                thumb={(p.photo_path ? thumbsQ.data?.[p.photo_path] : undefined) ?? undefined}
                canDelete={!drawDone}
                onDeleted={refresh}
              />
            ))}
          </ul>
        )}
      </Section>

      <Section title="Tirage">
        <div className="space-y-3 rounded-2xl border bg-card p-4">
          {drawDone ? (
            <p className="flex items-center gap-2 text-sm font-semibold">
              <Check className="h-4 w-4 text-primary" /> Tirage effectué le{" "}
              {formatLomeLong(settings.draw_done_at!)} (heure de Lomé) : {assignQ.data?.length ?? 0}{" "}
              joueurs.
            </p>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">
                Un seul grand cycle : chacun offre à la personne suivante, le dernier à la première.
                Personne ne se tire lui-même ; chacun donne une fois et reçoit une fois. Seuls les
                inscrits avec photo sont tirés (minimum {MDN_MIN_PLAYERS}). Le tirage ne peut être
                lancé qu'<strong>une seule fois</strong>.
              </p>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    disabled={!canRunDraw(complete.length, drawDone) || rpc.isPending}
                    className="w-full"
                  >
                    <Shuffle className="h-4 w-4" /> Lancer le tirage
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Lancer le tirage maintenant ?</AlertDialogTitle>
                    <AlertDialogDescription>
                      {complete.length} inscrit{complete.length > 1 ? "s" : ""} complet
                      {complete.length > 1 ? "s" : ""} seront tirés
                      {missing > 0 ? `, ${missing} sans photo seront exclus` : ""}. Les inscriptions
                      seront fermées tout de suite et le tirage ne pourra plus être refait.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Pas encore</AlertDialogCancel>
                    <AlertDialogAction
                      onClick={() =>
                        rpc.mutate(
                          { fn: "mdn_run_draw" },
                          {
                            onSuccess: (n) =>
                              toast.success(`Tirage effectué : ${n as number} joueurs`),
                          },
                        )
                      }
                    >
                      Lancer le tirage
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
              {complete.length < MDN_MIN_PLAYERS && (
                <p className="text-xs text-muted-foreground">
                  Il faut au moins {MDN_MIN_PLAYERS} inscrits complets (photo présente) : il y en a{" "}
                  {complete.length}.
                </p>
              )}
            </>
          )}
        </div>
      </Section>

      <Section title="Déblocage des indices">
        <p className="text-sm text-muted-foreground">
          Ordre obligatoire : 1, puis 2, puis 3. Le déblocage s'applique à tous les joueurs d'un
          coup.
        </p>
        {!drawDone && (
          <p className="text-sm font-semibold text-amber-500">
            Les indices ne peuvent être débloqués qu'après le tirage.
          </p>
        )}
        <div className="space-y-2">
          {HINT_TITLES.map((title, i) => {
            const st = hintStates[i]!;
            const at = hintDates[i];
            return (
              <div
                key={title}
                className={cn(
                  "flex items-center gap-3 rounded-2xl border bg-card p-4",
                  st === "debloque" && "border-primary/60",
                )}
              >
                <span
                  className={cn(
                    "flex h-10 w-10 shrink-0 items-center justify-center rounded-full",
                    st === "debloque" ? "bg-primary text-primary-foreground" : "bg-secondary",
                  )}
                >
                  {st === "debloque" ? (
                    <LockOpen className="h-5 w-5" />
                  ) : (
                    <Lock className="h-5 w-5" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{title}</p>
                  <p className="text-xs text-muted-foreground">
                    {st === "debloque"
                      ? `Débloqué · ${at ? formatLomeShort(at) : ""}`
                      : st === "pret"
                        ? "Prêt"
                        : "Verrouillé"}
                  </p>
                </div>
                {st === "pret" && (
                  <Button
                    size="sm"
                    disabled={rpc.isPending}
                    onClick={() =>
                      rpc.mutate(
                        { fn: "mdn_unlock_next_hint" },
                        { onSuccess: () => toast.success(`Indice ${i + 1} débloqué pour tous`) },
                      )
                    }
                  >
                    Débloquer maintenant
                  </Button>
                )}
              </div>
            );
          })}
        </div>
        {settings.hints_unlocked > 0 && (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="ghost" size="sm" disabled={rpc.isPending}>
                <Undo2 className="h-4 w-4" /> Reverrouiller l'indice {settings.hints_unlocked}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  Reverrouiller l'indice {settings.hints_unlocked} ?
                </AlertDialogTitle>
                <AlertDialogDescription>
                  Il disparaît tout de suite pour tous les joueurs (à leur prochaine mise à jour,
                  toutes les 30 secondes).
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Annuler</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() =>
                    rpc.mutate(
                      { fn: "mdn_relock_last_hint" },
                      { onSuccess: () => toast.success("Indice reverrouillé") },
                    )
                  }
                >
                  Reverrouiller
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </Section>

      <Section title="Qui doit retrouver qui">
        {!drawDone ? (
          <Empty>Le tableau apparaîtra après le tirage.</Empty>
        ) : assignQ.isLoading ? (
          <LoadingList rows={2} />
        ) : (
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">
              Visible par les administrateurs seulement.{" "}
              {cycleOk
                ? "Contrôle : un seul cycle, personne ne se tire lui-même."
                : "Attention : le contrôle du cycle a échoué."}
            </p>
            <div className="overflow-x-auto rounded-2xl border bg-card">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="p-3">Cherche…</th>
                    <th className="p-3">…à retrouver</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.giver.id} className="border-b last:border-0">
                      <td className="p-3">
                        <span className="font-semibold">{r.giver.full_name}</span>{" "}
                        <span className="text-xs text-muted-foreground">{r.giver.class_name}</span>
                      </td>
                      <td className="p-3">
                        <span className="font-semibold">{r.receiver.full_name}</span>{" "}
                        <span className="text-xs text-muted-foreground">
                          {r.receiver.class_name}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Section>

      <DangerZone count={parts.length} onDone={refresh} />
    </div>
  );
}

function Stats({
  parts,
  withPhoto,
  settings,
  phase,
  onSaved,
}: {
  parts: number;
  withPhoto: number;
  settings: MdnSettings;
  phase: ReturnType<typeof mdnPhase>;
  onSaved: () => void;
}) {
  const [value, setValue] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const drawDone = !!settings.draw_done_at;
  const current = value ?? toLomeInput(settings.registration_closes_at);
  const iso = fromLomeInput(current);
  const dirty =
    value !== null &&
    iso !== settings.registration_closes_at &&
    iso !== null &&
    value !== toLomeInput(settings.registration_closes_at);

  async function save() {
    if (!iso) return toast.error("Date invalide.");
    setBusy(true);
    const { error } = await mdnDb.rpc("mdn_set_closing_date", { p_closes: iso });
    setBusy(false);
    if (error) return toast.error(errMsg(error));
    toast.success("Date de clôture enregistrée");
    setValue(null);
    onSaved();
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-2xl border bg-card p-3 text-center">
          <p className="font-display text-3xl font-extrabold">{parts}</p>
          <p className="text-xs text-muted-foreground">inscrits</p>
        </div>
        <div className="rounded-2xl border bg-card p-3 text-center">
          <p className="font-display text-3xl font-extrabold">{withPhoto}</p>
          <p className="text-xs text-muted-foreground">avec photo</p>
        </div>
        <div className="rounded-2xl border bg-card p-3 text-center">
          <p className="font-display text-lg font-extrabold leading-tight">
            {phase === "tirage_fait" ? "Tirage fait" : phase === "ouvert" ? "Ouvert" : "Fermé"}
          </p>
          <p className="text-xs text-muted-foreground">inscriptions</p>
        </div>
      </div>
      <div className="space-y-2 rounded-2xl border bg-card p-4">
        <p className="text-sm font-semibold">Clôture des inscriptions</p>
        <p className="text-xs text-muted-foreground">
          Actuellement : {formatLomeLong(settings.registration_closes_at)} (heure de Lomé, UTC+0)
        </p>
        <div className="flex gap-2">
          <Input
            type="datetime-local"
            value={current}
            onChange={(e) => setValue(e.target.value)}
            disabled={drawDone || busy}
            aria-label="Date de clôture (heure de Lomé)"
          />
          <Button onClick={save} disabled={!dirty || drawDone || busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Enregistrer"}
          </Button>
        </div>
        {drawDone && (
          <p className="text-xs text-muted-foreground">
            Le tirage est fait : la date ne peut plus changer.
          </p>
        )}
      </div>
    </div>
  );
}

function ParticipantRow({
  p,
  thumb,
  canDelete,
  onDeleted,
}: {
  p: MdnParticipantAdmin;
  thumb: string | undefined;
  canDelete: boolean;
  onDeleted: () => void;
}) {
  const [busy, setBusy] = useState(false);

  async function remove() {
    setBusy(true);
    try {
      const { data, error } = await mdnDb.rpc("mdn_admin_delete_participant", { p_id: p.id });
      if (error) throw new Error(errMsg(error));
      if (data) await supabase.storage.from(MDN_PHOTO_BUCKET).remove([data as string]);
      toast.success(`${p.full_name} supprimé`);
      onDeleted();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <li
      className={cn(
        "flex items-start gap-3 rounded-2xl border bg-card p-3",
        !p.photo_path && "border-amber-500/60",
      )}
    >
      {p.photo_path ? (
        thumb ? (
          <img
            src={thumb}
            alt={`Photo de ${p.full_name}`}
            className="h-16 w-16 shrink-0 rounded-xl object-cover"
            loading="lazy"
          />
        ) : (
          <span className="h-16 w-16 shrink-0 animate-pulse rounded-xl bg-secondary" />
        )
      ) : (
        <span className="flex h-16 w-16 shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl bg-amber-500/15 text-[10px] font-bold text-amber-500">
          <Camera className="h-5 w-5" /> Sans photo
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{p.full_name}</p>
        <p className="text-xs text-muted-foreground">{p.class_name}</p>
        <p className="mt-1 text-sm">{p.description}</p>
      </div>
      {canDelete && (
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              disabled={busy}
              aria-label={`Supprimer ${p.full_name}`}
            >
              <Trash2 className="h-4 w-4" /> Supprimer
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Supprimer {p.full_name} ?</AlertDialogTitle>
              <AlertDialogDescription>
                Sa fiche et sa photo seront effacées. Cette personne pourra se réinscrire tant que
                les inscriptions sont ouvertes.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Annuler</AlertDialogCancel>
              <AlertDialogAction onClick={remove}>Supprimer</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </li>
  );
}

function DangerZone({ count, onDone }: { count: number; onDone: () => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  async function wipe() {
    setBusy(true);
    try {
      const { error } = await mdnDb.rpc("mdn_delete_all_data");
      if (error) throw new Error(errMsg(error));
      const n = await emptyPhotoBucket();
      toast.success(
        `Toutes les données sont supprimées (${n} photo${n > 1 ? "s" : ""} effacée${n > 1 ? "s" : ""}).`,
      );
    } catch (e) {
      toast.error(`${errMsg(e)} — relance la suppression pour terminer le nettoyage.`);
    } finally {
      setBusy(false);
      setText("");
      onDone();
    }
  }

  return (
    <Section title="Zone dangereuse">
      <div className="space-y-3 rounded-2xl border border-destructive/50 bg-destructive/5 p-4">
        <p className="text-sm text-muted-foreground">
          Efface les {count} inscrits, le tirage, les indices débloqués et toutes les photos. Cette
          action est définitive.
        </p>
        <AlertDialog onOpenChange={(o) => !o && setText("")}>
          <AlertDialogTrigger asChild>
            <Button
              variant="destructive"
              className="h-auto w-full whitespace-normal py-2.5"
              disabled={busy}
            >
              <Trash2 className="h-4 w-4 shrink-0" /> Supprimer toutes les données de l'événement
              (photos incluses)
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Tout supprimer ?</AlertDialogTitle>
              <AlertDialogDescription>
                Inscrits, tirage, indices et photos seront effacés définitivement. Pour confirmer,
                écris SUPPRIMER ci-dessous.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <Input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="SUPPRIMER"
              autoComplete="off"
              aria-label="Écris SUPPRIMER pour confirmer"
            />
            <AlertDialogFooter>
              <AlertDialogCancel>Annuler</AlertDialogCancel>
              <AlertDialogAction disabled={text !== "SUPPRIMER"} onClick={wipe}>
                Tout supprimer
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </Section>
  );
}
