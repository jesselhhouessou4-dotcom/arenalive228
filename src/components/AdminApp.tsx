// YOU ARE SANTA — espace admin : calendrier des tours + classes. (Réservé aux administrateurs, voir routes/_authenticated/admin.santa.tsx)
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CalendarPlus, Gift, Pencil, Plus, Trash2 } from "lucide-react";
import { BackLink } from "@/components/admin-ui";
import { Empty, ErrorBox, LoadingList, Section } from "@/components/common";
import { Button } from "@/components/ui/button";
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
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ClassesPanel } from "@/components/santa/AdminClasses";
import {
  DEFAULT_BUDGET_FCFA,
  buildRounds,
  budgetLabel,
  longDate,
  santaDb,
  santaErr,
  shortWhen,
  type RoundDraft,
  type RoundKind,
  type SantaRound,
} from "@/lib/santa";

export const roundsKey = ["santa", "rounds"] as const;

export function useRounds() {
  return useQuery({
    queryKey: roundsKey,
    queryFn: async () => {
      const { data, error } = await santaDb.from("santa_rounds").select("*").order("opens_at");
      if (error) throw new Error(santaErr(error));
      return (data ?? []) as SantaRound[];
    },
  });
}

export function SantaAdminApp() {
  return (
    <div className="space-y-8">
      <div>
        <BackLink to="/admin">Espace admin</BackLink>
        <h1 className="mt-2 flex items-center gap-2 font-display text-3xl font-extrabold uppercase">
          <Gift className="h-7 w-7 text-primary" /> You Are Santa
        </h1>
        <p className="text-sm text-muted-foreground">Jeu du Père Noël secret par classe. Les élèves jouent sur la page publique <b>/santa</b>.</p>
      </div>

      <div className="rounded-2xl border bg-card p-4 text-sm">
        <p className="mb-2 font-semibold">Mode d'emploi</p>
        <ol className="list-decimal space-y-1 pl-5 text-muted-foreground">
          <li>Crée les <b>tours</b> (lundi / mercredi / vendredi + Noël) avec « Générer le calendrier ».</li>
          <li>Crée une <b>classe</b> et colle la liste des noms (70 maximum).</li>
          <li>Retire de la liste ceux qui ne jouent pas, puis clique sur <b>« Calculer les tirages »</b>. À faire <u>avant</u> le premier tirage.</li>
          <li>Copie le <b>message WhatsApp</b> de la classe et envoie-le dans son groupe : il contient le lien et le code de classe.</li>
        </ol>
      </div>

      <RoundsPanel />
      <ClassesPanel />
    </div>
  );
}

// ───────────────────────────── Tours ─────────────────────────────
function RoundsPanel() {
  const qc = useQueryClient();
  const rounds = useRounds();
  const refresh = () => qc.invalidateQueries({ queryKey: roundsKey });

  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await santaDb.from("santa_rounds").delete().eq("id", id);
      if (error) throw new Error(santaErr(error));
    },
    onSuccess: () => {
      toast.success("Tour supprimé");
      refresh();
      qc.invalidateQueries({ queryKey: ["santa", "assignments"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Section
      title="Tours (calendrier)"
      action={
        <div className="flex gap-2">
          <CalendarDialog onDone={refresh} />
          <RoundDialog onDone={refresh} />
        </div>
      }
    >
      {rounds.isLoading ? (
        <LoadingList rows={2} />
      ) : rounds.error ? (
        <ErrorBox error={rounds.error} onRetry={() => rounds.refetch()} />
      ) : !rounds.data?.length ? (
        <Empty>Aucun tour. Clique sur « Générer le calendrier ».</Empty>
      ) : (
        <div className="space-y-2">
          {rounds.data.map((r) => (
            <div key={r.id} className="flex items-center gap-3 rounded-2xl border bg-card p-3">
              <span className="text-xl">{r.kind === "noel" ? "🎄" : "🎁"}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{r.label}</p>
                <p className="text-xs text-muted-foreground">
                  Ouvre {shortWhen(r.opens_at)} · {budgetLabel(r.budget_fcfa)}
                  {r.gift_on ? ` · à offrir le ${longDate(r.gift_on)}` : ""}
                </p>
              </div>
              <RoundDialog initial={r} onDone={refresh} />
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="ghost" size="icon" aria-label="Supprimer le tour">
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Supprimer « {r.label} » ?</AlertDialogTitle>
                    <AlertDialogDescription>Les tirages déjà calculés pour ce tour seront supprimés (y compris ceux déjà révélés). Cette action est définitive.</AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Annuler</AlertDialogCancel>
                    <AlertDialogAction onClick={() => del.mutate(r.id)}>Supprimer</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          ))}
        </div>
      )}
    </Section>
  );
}

const DAYS = [
  { n: 1, label: "Lun" },
  { n: 2, label: "Mar" },
  { n: 3, label: "Mer" },
  { n: 4, label: "Jeu" },
  { n: 5, label: "Ven" },
];

/** Génère d'un coup tous les tours (lun/mer/ven + Noël) entre deux dates. */
function CalendarDialog({ onDone }: { onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [start, setStart] = useState("2026-12-02");
  const [end, setEnd] = useState("");
  const [days, setDays] = useState<number[]>([1, 3, 5]);
  const [time, setTime] = useState("17:00");
  const [budget, setBudget] = useState(String(DEFAULT_BUDGET_FCFA));
  const [withNoel, setWithNoel] = useState(true);
  const [noelDate, setNoelDate] = useState("2026-12-25");
  const [noelOpens, setNoelOpens] = useState("");

  const draft: RoundDraft[] = buildRounds({
    start,
    end,
    weekdays: days,
    time,
    budget: Math.max(1, Number(budget) || DEFAULT_BUDGET_FCFA),
    noel: withNoel ? { date: noelDate, opensOn: noelOpens || end || noelDate, time } : null,
  });

  const save = useMutation({
    mutationFn: async () => {
      const { error } = await santaDb.from("santa_rounds").insert(draft);
      if (error) throw new Error(santaErr(error));
    },
    onSuccess: () => {
      toast.success(`${draft.length} tours ajoutés`);
      setOpen(false);
      onDone();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="secondary">
          <CalendarPlus className="h-4 w-4" /> Générer le calendrier
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Générer le calendrier</DialogTitle>
          <DialogDescription>Les tirages s'ouvrent le soir des jours choisis. Les tours déjà existants ne sont pas modifiés.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Premier jour</Label>
              <Input type="date" value={start} onChange={(e) => setStart(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Dernier jour de cours</Label>
              <Input type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Jours de tirage</Label>
            <div className="flex flex-wrap gap-2">
              {DAYS.map((d) => (
                <label key={d.n} className="flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm">
                  <input type="checkbox" checked={days.includes(d.n)} onChange={(e) => setDays(e.target.checked ? [...days, d.n] : days.filter((x) => x !== d.n))} />
                  {d.label}
                </label>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Ouverture du tirage (heure de Lomé)</Label>
              <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Budget max (FCFA)</Label>
              <Input type="number" min={1} value={budget} onChange={(e) => setBudget(e.target.value)} />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={withNoel} onChange={(e) => setWithNoel(e.target.checked)} />
            Ajouter un tour spécial Noël (budget libre)
          </label>
          {withNoel && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Jour du cadeau de Noël</Label>
                <Input type="date" value={noelDate} onChange={(e) => setNoelDate(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Tirage ouvert le</Label>
                <Input type="date" value={noelOpens} placeholder={end} onChange={(e) => setNoelOpens(e.target.value)} />
                <p className="text-[11px] text-muted-foreground">Vide = dernier jour de cours.</p>
              </div>
            </div>
          )}
          <div className="rounded-xl bg-secondary p-3 text-sm">
            {!end ? (
              <p className="text-muted-foreground">Indique le dernier jour de cours avant Noël.</p>
            ) : !draft.length ? (
              <p className="text-destructive">Aucun tour avec ces réglages.</p>
            ) : (
              <>
                <p className="mb-1 font-semibold">{draft.length} tours seront créés :</p>
                <ul className="max-h-40 space-y-0.5 overflow-y-auto text-xs text-muted-foreground">
                  {draft.map((d, i) => (
                    <li key={i}>
                      {d.kind === "noel" ? "🎄" : "🎁"} {d.label} · {budgetLabel(d.budget_fcfa)}
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-xs text-muted-foreground">Attention : une classe doit avoir au moins (nombre de tours + 1) élèves pour que personne n'offre deux fois à la même personne.</p>
              </>
            )}
          </div>
          <Button className="w-full" disabled={!draft.length || save.isPending} onClick={() => save.mutate()}>
            {save.isPending ? "Création…" : `Ajouter ${draft.length} tours`}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Ajouter ou modifier un tour à la main. */
function RoundDialog({ initial, onDone }: { initial?: SantaRound; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const init = () => ({
    label: initial?.label ?? "",
    kind: (initial?.kind ?? "semaine") as RoundKind,
    date: initial?.opens_at.slice(0, 10) ?? "",
    time: initial?.opens_at.slice(11, 16) ?? "17:00",
    gift: initial?.gift_on ?? "",
    budget: initial ? (initial.budget_fcfa == null ? "" : String(initial.budget_fcfa)) : String(DEFAULT_BUDGET_FCFA),
  });
  const [f, setF] = useState(init);

  const save = useMutation({
    mutationFn: async () => {
      const payload = {
        label: f.label.trim(),
        kind: f.kind,
        opens_at: `${f.date}T${f.time}:00+00:00`,
        gift_on: f.gift || null,
        budget_fcfa: f.budget === "" ? null : Math.max(1, Number(f.budget)),
      };
      const res = initial ? await santaDb.from("santa_rounds").update(payload).eq("id", initial.id) : await santaDb.from("santa_rounds").insert(payload);
      if (res.error) throw new Error(santaErr(res.error));
    },
    onSuccess: () => {
      toast.success("Tour enregistré");
      setOpen(false);
      onDone();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        if (v) setF(init());
      }}
    >
      <DialogTrigger asChild>
        {initial ? (
          <Button variant="ghost" size="icon" aria-label="Modifier le tour">
            <Pencil className="h-4 w-4" />
          </Button>
        ) : (
          <Button size="sm">
            <Plus className="h-4 w-4" /> Tour
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{initial ? "Modifier le tour" : "Nouveau tour"}</DialogTitle>
          <DialogDescription>Heure de Lomé. Le tirage est révélable à partir de la date et de l'heure d'ouverture.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <div className="space-y-1.5">
            <Label>Nom du tour</Label>
            <Input required value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} placeholder="Tirage du lundi 7 décembre" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Ouverture (date)</Label>
              <Input required type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Ouverture (heure)</Label>
              <Input required type="time" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Jour du cadeau</Label>
              <Input type="date" value={f.gift} onChange={(e) => setF({ ...f, gift: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Budget max (vide = libre)</Label>
              <Input type="number" min={1} value={f.budget} onChange={(e) => setF({ ...f, budget: e.target.value })} />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={f.kind === "noel"} onChange={(e) => setF({ ...f, kind: e.target.checked ? "noel" : "semaine" })} />
            Tour spécial Noël
          </label>
          <Button type="submit" className="w-full" disabled={save.isPending}>
            Enregistrer
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
