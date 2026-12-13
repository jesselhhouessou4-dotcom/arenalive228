// YOU ARE SANTA — espace admin : classes, élèves, codes, calcul des tirages.
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Copy,
  KeyRound,
  Pencil,
  RefreshCw,
  Shuffle,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
} from "lucide-react";
import { Empty, ErrorBox, LoadingList, Section } from "@/components/common";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  MAX_CLASS_SIZE,
  parseRoster,
  randomJoinCode,
  santaDb,
  santaErr,
  santaGenerate,
  shareMessage,
  type SantaClass,
  type SantaRound,
  type SantaStudent,
} from "@/lib/santa";

type Assignment = { round_id: string; giver_id: string; drawn_at: string | null };
const STUDENT_COLS = "id,class_id,full_name,active,claimed_at,invite_code"; // jamais pin_hash / token_hash

function useSantaData() {
  return useQuery({
    queryKey: ["santa", "classes"],
    queryFn: async () => {
      const [c, s, a, r] = await Promise.all([
        santaDb.from("santa_classes").select("*").order("name"),
        santaDb.from("santa_students").select(STUDENT_COLS).order("full_name"),
        santaDb.from("santa_assignments").select("round_id,giver_id,drawn_at"),
        santaDb.from("santa_rounds").select("*").order("opens_at"),
      ]);
      for (const x of [c, s, a, r]) if (x.error) throw new Error(santaErr(x.error));
      return {
        classes: (c.data ?? []) as SantaClass[],
        students: (s.data ?? []) as SantaStudent[],
        assignments: (a.data ?? []) as Assignment[],
        rounds: (r.data ?? []) as SantaRound[],
      };
    },
  });
}

async function copy(text: string, ok: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(ok);
  } catch {
    toast.error("Copie impossible : sélectionne le texte à la main.");
  }
}

export function ClassesPanel() {
  const qc = useQueryClient();
  const q = useSantaData();
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["santa", "classes"] });
  };

  return (
    <Section title="Classes" action={<ClassDialog onDone={refresh} />}>
      {q.isLoading ? (
        <LoadingList rows={2} />
      ) : q.error ? (
        <ErrorBox error={q.error} onRetry={() => q.refetch()} />
      ) : !q.data?.classes.length ? (
        <Empty>Aucune classe. Clique sur « Classe » pour en créer une.</Empty>
      ) : (
        <div className="space-y-3">
          {q.data.classes.map((c) => (
            <ClassCard
              key={c.id}
              cls={c}
              students={q.data.students.filter((s) => s.class_id === c.id)}
              assignments={q.data.assignments}
              rounds={q.data.rounds}
              onChange={refresh}
            />
          ))}
        </div>
      )}
    </Section>
  );
}

/** Création d'une classe + liste collée (un nom par ligne). */
function ClassDialog({ onDone }: { onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const roster = parseRoster(text);

  const save = useMutation({
    mutationFn: async () => {
      if (roster.names.length > MAX_CLASS_SIZE)
        throw new Error(`Maximum ${MAX_CLASS_SIZE} élèves par classe.`);
      const { data, error } = await santaDb
        .from("santa_classes")
        .insert({ name: name.trim(), join_code: randomJoinCode() })
        .select("id")
        .single();
      if (error) throw new Error(santaErr(error));
      if (roster.names.length) {
        const { error: e2 } = await santaDb
          .from("santa_students")
          .insert(roster.names.map((full_name) => ({ class_id: data.id, full_name })));
        if (e2) throw new Error(santaErr(e2));
      }
    },
    onSuccess: () => {
      toast.success("Classe créée");
      setName("");
      setText("");
      setOpen(false);
      onDone();
    },
    onError: (e: Error) => {
      toast.error(e.message);
      onDone();
    },
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <Users className="h-4 w-4" /> Classe
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Nouvelle classe</DialogTitle>
          <DialogDescription>
            Colle la liste des élèves : un nom par ligne (les numéros et puces sont retirés
            automatiquement). Astuce : sur téléphone, « copier le texte de l'image » depuis la
            capture d'écran.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <div className="space-y-1.5">
            <Label>Nom de la classe</Label>
            <Input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="L2 Informatique"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Liste des élèves</Label>
            <textarea
              className="min-h-40 w-full rounded-md border bg-background p-3 text-sm"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={"1. AGBA Kossi\n2. MENSAH Ama\n…"}
            />
          </div>
          <RosterPreview roster={roster} existing={0} />
          <Button
            type="submit"
            className="w-full"
            disabled={save.isPending || !name.trim() || roster.names.length > MAX_CLASS_SIZE}
          >
            {save.isPending ? "Création…" : `Créer la classe (${roster.names.length} élèves)`}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Renommer une classe (mise à jour par id : élèves et tirages conservés). */
function RenameClassDialog({ cls, onDone }: { cls: SantaClass; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(cls.name);
  const save = useMutation({
    mutationFn: async () => {
      const next = name.trim();
      if (!next) throw new Error("Le nom de la classe ne peut pas être vide.");
      const { error } = await santaDb.from("santa_classes").update({ name: next }).eq("id", cls.id);
      if (error) throw new Error(santaErr(error));
    },
    onSuccess: () => {
      toast.success("Classe renommée");
      setOpen(false);
      onDone();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) setName(cls.name);
      }}
    >
      <DialogTrigger asChild>
        <Button
          size="sm"
          variant="ghost"
          aria-label={`Modifier ${cls.name}`}
          title="Renommer la classe"
        >
          <Pencil className="h-4 w-4" />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Renommer la classe</DialogTitle>
          <DialogDescription>
            Les élèves, le code et les tirages restent inchangés.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor={`rename-${cls.id}`}>Nom de la classe</Label>
            <Input id={`rename-${cls.id}`} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <Button type="submit" className="w-full" disabled={save.isPending || !name.trim()}>
            {save.isPending ? "Enregistrement…" : "Enregistrer"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function RosterPreview({
  roster,
  existing,
}: {
  roster: ReturnType<typeof parseRoster>;
  existing: number;
}) {
  const total = existing + roster.names.length;
  return (
    <div className="rounded-xl bg-secondary p-3 text-xs">
      <p className={total > MAX_CLASS_SIZE ? "font-semibold text-destructive" : "font-semibold"}>
        {roster.names.length} nom(s) à ajouter · total {total}/{MAX_CLASS_SIZE}
      </p>
      {total > MAX_CLASS_SIZE && (
        <p className="text-destructive">Dépasse le maximum de {MAX_CLASS_SIZE} élèves.</p>
      )}
      {roster.duplicates.length > 0 && (
        <p className="mt-1 text-muted-foreground">
          Doublons ignorés : {roster.duplicates.join(", ")}
        </p>
      )}
      {roster.ignored > 0 && (
        <p className="text-muted-foreground">
          {roster.ignored} ligne(s) vide(s) ou invalide(s) ignorée(s).
        </p>
      )}
      {roster.names.length > 0 && (
        <p className="mt-1 max-h-24 overflow-y-auto text-muted-foreground">
          {roster.names.join(" · ")}
        </p>
      )}
    </div>
  );
}

function ClassCard({
  cls,
  students,
  assignments,
  rounds,
  onChange,
}: {
  cls: SantaClass;
  students: SantaStudent[];
  assignments: Assignment[];
  rounds: SantaRound[];
  onChange: () => void;
}) {
  const [showStudents, setShowStudents] = useState(false);
  const active = students.filter((s) => s.active);
  const ids = new Set(students.map((s) => s.id));
  const mine = assignments.filter((a) => ids.has(a.giver_id));
  const prepared = rounds.filter((r) => mine.some((a) => a.round_id === r.id));
  const lastDrawn = (rid: string) => mine.filter((a) => a.round_id === rid && a.drawn_at).length;

  const run = (fn: () => PromiseLike<{ error: unknown }>, ok: string) => async () => {
    const { error } = await fn();
    if (error) toast.error(santaErr(error));
    else toast.success(ok);
    onChange();
  };

  const generate = useMutation({
    mutationFn: () => santaGenerate(cls.id),
    onSuccess: (n) => {
      toast.success(
        n > 0
          ? `${n} tour(s) calculé(s)`
          : "Rien à recalculer : tous les tours ont déjà des tirages révélés.",
      );
      onChange();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const message = shareMessage(
    cls.name,
    cls.join_code,
    typeof window === "undefined" ? "" : window.location.origin,
  );

  return (
    <div className="rounded-2xl border bg-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{cls.name}</p>
          <p className="text-xs text-muted-foreground">
            {active.length} actif(s) / {students.length} · code{" "}
            <button
              className="font-mono font-bold tracking-widest text-foreground"
              onClick={() => copy(cls.join_code, "Code copié")}
            >
              {cls.join_code}
            </button>
          </p>
        </div>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => copy(message, "Message WhatsApp copié")}
        >
          <Copy className="h-4 w-4" /> Message
        </Button>
        <RenameClassDialog cls={cls} onDone={onChange} />
        <Button
          size="sm"
          variant="ghost"
          aria-label="Nouveau code"
          title="Nouveau code de classe"
          onClick={run(
            () =>
              santaDb
                .from("santa_classes")
                .update({ join_code: randomJoinCode() })
                .eq("id", cls.id),
            "Nouveau code généré",
          )}
        >
          <RefreshCw className="h-4 w-4" />
        </Button>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button size="sm" variant="ghost" aria-label="Supprimer la classe">
              <Trash2 className="h-4 w-4 text-destructive" />
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Supprimer « {cls.name} » ?</AlertDialogTitle>
              <AlertDialogDescription>
                Tous les élèves et tous les tirages de cette classe seront supprimés définitivement.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Annuler</AlertDialogCancel>
              <AlertDialogAction
                onClick={run(
                  () => santaDb.from("santa_classes").delete().eq("id", cls.id),
                  "Classe supprimée",
                )}
              >
                Supprimer
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <AddStudentsDialog cls={cls} existing={students.length} onDone={onChange} />
        <Button size="sm" variant="outline" onClick={() => setShowStudents((v) => !v)}>
          <Users className="h-4 w-4" /> {showStudents ? "Masquer" : "Voir"} les élèves
        </Button>
        <Button
          size="sm"
          disabled={generate.isPending || active.length < 3}
          onClick={() => generate.mutate()}
        >
          <Shuffle className="h-4 w-4" />{" "}
          {generate.isPending
            ? "Calcul…"
            : prepared.length
              ? "Recalculer les tirages"
              : "Calculer les tirages"}
        </Button>
      </div>
      <p className="mt-2 text-[11px] text-muted-foreground">
        Le recalcul ne touche jamais aux tours déjà révélés par au moins un élève. Ajoute / retire
        les élèves <b>avant</b> de calculer.
      </p>

      {prepared.length > 0 && (
        <ul className="mt-3 space-y-1 text-xs">
          {prepared.map((r) => (
            <li key={r.id} className="flex justify-between rounded-lg bg-secondary px-3 py-1.5">
              <span className="truncate">{r.label}</span>
              <span className="shrink-0 text-muted-foreground">
                {lastDrawn(r.id)}/{mine.filter((a) => a.round_id === r.id).length} révélés
              </span>
            </li>
          ))}
        </ul>
      )}

      {showStudents && (
        <ul className="mt-3 divide-y rounded-xl border">
          {!students.length && <li className="p-3 text-sm text-muted-foreground">Aucun élève.</li>}
          {students.map((s) => (
            <li key={s.id} className="flex items-center gap-2 p-2 text-sm">
              <span
                className={`min-w-0 flex-1 truncate ${s.active ? "" : "text-muted-foreground line-through"}`}
              >
                {s.full_name}
              </span>
              {s.claimed_at ? (
                <span className="text-[10px] text-muted-foreground">PIN créé</span>
              ) : (
                s.invite_code && (
                  <button
                    type="button"
                    title="Code d'invitation à remettre à l'élève (cliquer pour copier)"
                    onClick={() => copy(s.invite_code!, "Code d'invitation copié")}
                    className="shrink-0 rounded bg-secondary px-1.5 py-0.5 font-mono text-[11px] tracking-wider"
                  >
                    {s.invite_code}
                  </button>
                )
              )}
              <Switch
                checked={s.active}
                aria-label="Actif"
                onCheckedChange={(v) =>
                  run(
                    () => santaDb.from("santa_students").update({ active: v }).eq("id", s.id),
                    v ? "Élève réactivé" : "Élève désactivé",
                  )()
                }
              />
              <Button
                size="icon"
                variant="ghost"
                title="Réinitialiser le PIN (l'élève en recrée un)"
                aria-label="Réinitialiser le PIN"
                onClick={run(
                  () =>
                    santaDb
                      .from("santa_students")
                      .update({
                        pin_hash: null,
                        token_hash: null,
                        claimed_at: null,
                        failed_attempts: 0,
                        locked_until: null,
                      })
                      .eq("id", s.id),
                  "PIN réinitialisé",
                )}
              >
                <KeyRound className="h-4 w-4" />
              </Button>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button size="icon" variant="ghost" aria-label="Supprimer l'élève">
                    <UserMinus className="h-4 w-4 text-destructive" />
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Supprimer {s.full_name} ?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Ses tirages seront supprimés, et les tirages calculés de la classe devront
                      être refaits. Si un élève ne joue juste plus, préfère le désactiver avant le
                      calcul.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Annuler</AlertDialogCancel>
                    <AlertDialogAction
                      onClick={run(
                        () => santaDb.from("santa_students").delete().eq("id", s.id),
                        "Élève supprimé",
                      )}
                    >
                      Supprimer
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function AddStudentsDialog({
  cls,
  existing,
  onDone,
}: {
  cls: SantaClass;
  existing: number;
  onDone: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const roster = parseRoster(text);

  const save = useMutation({
    mutationFn: async () => {
      const { error } = await santaDb
        .from("santa_students")
        .insert(roster.names.map((full_name) => ({ class_id: cls.id, full_name })));
      if (error) throw new Error(santaErr(error));
    },
    onSuccess: () => {
      toast.success(`${roster.names.length} élève(s) ajouté(s)`);
      setText("");
      setOpen(false);
      onDone();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <UserPlus className="h-4 w-4" /> Ajouter des élèves
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Ajouter à {cls.name}</DialogTitle>
          <DialogDescription>
            Un nom par ligne. Les noms déjà présents dans la classe sont refusés.
          </DialogDescription>
        </DialogHeader>
        <textarea
          className="min-h-40 w-full rounded-md border bg-background p-3 text-sm"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <RosterPreview roster={roster} existing={existing} />
        <Button
          className="w-full"
          disabled={
            save.isPending ||
            !roster.names.length ||
            existing + roster.names.length > MAX_CLASS_SIZE
          }
          onClick={() => save.mutate()}
        >
          Ajouter {roster.names.length} élève(s)
        </Button>
      </DialogContent>
    </Dialog>
  );
}
