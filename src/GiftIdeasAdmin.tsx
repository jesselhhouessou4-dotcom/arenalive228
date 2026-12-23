import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, FileText, ImagePlus, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { errMsg } from "@/components/admin-ui";
import { Empty, ErrorBox, LoadingList } from "@/components/common";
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
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  AUDIENCE_LABEL,
  DEFAULT_WHATSAPP_NUMBER,
  KIND_LABEL,
  NO_FILTER,
  categoriesOf,
  filterIdeas,
  formatPriceRange,
  formatWhatsAppDisplay,
  ideaKey,
  normalizeWhatsAppNumber,
  parseGiftList,
  parsePrice,
  tabsFor,
  validateGiftForm,
  validateGiftPhoto,
  type GiftAudience,
  type GiftIdea,
  type GiftKind,
  type GiftTab,
  type ParseResult,
} from "@/lib/mdn-gifts-core";
import {
  GIFTS_KEY,
  createIdea,
  deleteGiftPhotoByUrl,
  deleteIdea,
  fetchAllIdeas,
  fetchWhatsAppNumber,
  importIdeas,
  saveWhatsAppNumber,
  updateIdea,
  uploadGiftPhoto,
} from "@/lib/mdn-gifts";

/** Espace admin des idées cadeaux : numéro WhatsApp, liste filtrable, ajout, import d'une liste, modification, masquage, suppression. */
export function GiftIdeasAdmin() {
  const qc = useQueryClient();
  const ideas = useQuery({ queryKey: [...GIFTS_KEY, "all"], queryFn: fetchAllIdeas });
  const refresh = () => qc.invalidateQueries({ queryKey: GIFTS_KEY });
  const all = useMemo(() => ideas.data ?? [], [ideas.data]);
  const [tab, setTab] = useState<GiftTab>("tous");
  const [query, setQuery] = useState("");
  const shown = useMemo(() => filterIdeas(all, { ...NO_FILTER, tab, query }), [all, tab, query]);
  const filtering = tab !== "tous" || query.trim() !== "";
  const tabs = useMemo(() => tabsFor(all), [all]);

  async function setVisible(idea: GiftIdea, visible: boolean) {
    try {
      await updateIdea(idea.id, { visible });
      refresh();
    } catch (e) {
      toast.error(errMsg(e));
    }
  }

  async function toggleFavorite(idea: GiftIdea) {
    try {
      await updateIdea(idea.id, { is_favorite: !idea.is_favorite });
      refresh();
    } catch (e) {
      toast.error(errMsg(e));
    }
  }

  async function remove(idea: GiftIdea) {
    try {
      await deleteIdea(idea.id);
      await deleteGiftPhotoByUrl(idea.photo_url);
      toast.success("Idée supprimée");
      refresh();
    } catch (e) {
      toast.error(errMsg(e));
    }
  }

  /** Échange la place de l'idée avec sa voisine, puis renumérote proprement la liste (sans filtre actif seulement). */
  async function move(idea: GiftIdea, dir: -1 | 1) {
    const list = [...all];
    const i = list.findIndex((x) => x.id === idea.id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    try {
      await Promise.all(list.map((x, index) => (x.sort_order === index ? null : updateIdea(x.id, { sort_order: index }))).filter(Boolean));
      refresh();
    } catch (e) {
      toast.error(errMsg(e));
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-3xl font-extrabold uppercase">Idées cadeaux</h1>
        <p className="text-sm text-muted-foreground">Tirage du Marché de Noël. Les idées visibles apparaissent pour tout le monde.</p>
      </div>

      <WhatsAppNumberCard onSaved={refresh} />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
          {ideas.data ? `${shown.length}${filtering ? ` sur ${all.length}` : ""} idée${shown.length > 1 ? "s" : ""}` : "Idées"}
        </p>
        <div className="flex gap-2">
          <ImportDialog existing={all} onDone={refresh} />
          <IdeaDialog categories={categoriesOf(all)} onDone={refresh} />
        </div>
      </div>

      {all.length > 0 && (
        <div className="space-y-2">
          <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Chercher une idée…" aria-label="Chercher une idée" />
          {tabs.length > 1 && (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant={tab === "tous" ? "default" : "secondary"} onClick={() => setTab("tous")}>
                Tout
              </Button>
              {tabs.map((t) => (
                <Button key={t.tab} size="sm" variant={tab === t.tab ? "default" : "secondary"} onClick={() => setTab(t.tab)}>
                  {t.label} ({t.count})
                </Button>
              ))}
            </div>
          )}
        </div>
      )}

      {ideas.isLoading ? (
        <LoadingList />
      ) : ideas.error ? (
        <ErrorBox error={ideas.error} onRetry={() => ideas.refetch()} />
      ) : !all.length ? (
        <Empty>Ajoute ta première idée, ou importe une liste complète avec « Importer une liste ».</Empty>
      ) : !shown.length ? (
        <Empty>Aucune idée ne correspond.</Empty>
      ) : (
        shown.map((idea, index) => (
          <div key={idea.id} className="flex items-center gap-2 rounded-2xl border bg-card p-3">
            <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-secondary">
              {idea.photo_url ? <img src={idea.photo_url} alt="" className="h-full w-full object-cover" loading="lazy" /> : <div className="flex h-full w-full items-center justify-center text-2xl">{idea.kind === "combinaison" ? "🎀" : "🎁"}</div>}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{idea.title}</p>
              <p className="truncate text-xs text-muted-foreground">
                {[idea.kind === "combinaison" ? "Combinaison" : AUDIENCE_LABEL[idea.audience], idea.category, formatPriceRange(idea.price_min, idea.price_max, idea.price_approx)].filter(Boolean).join(" · ")}
              </p>
            </div>
            <Button variant="ghost" size="icon" onClick={() => toggleFavorite(idea)} aria-label={idea.is_favorite ? "Retirer des coups de cœur" : "Marquer comme coup de cœur"} aria-pressed={idea.is_favorite}>
              <Star className={`h-4 w-4 ${idea.is_favorite ? "fill-yellow-400 text-yellow-400" : ""}`} />
            </Button>
            <div className="flex flex-col items-center gap-1 text-[10px]">
              Visible
              <Switch checked={idea.visible} onCheckedChange={(v) => setVisible(idea, v)} aria-label={`Rendre « ${idea.title} » visible`} />
            </div>
            {!filtering && (
              <div className="hidden flex-col sm:flex">
                <Button variant="ghost" size="icon" className="h-6 w-6" disabled={index === 0} onClick={() => move(idea, -1)} aria-label="Monter">
                  <ArrowUp className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="icon" className="h-6 w-6" disabled={index === shown.length - 1} onClick={() => move(idea, 1)} aria-label="Descendre">
                  <ArrowDown className="h-4 w-4" />
                </Button>
              </div>
            )}
            <IdeaDialog
              initial={idea}
              categories={categoriesOf(all)}
              onDone={refresh}
              trigger={
                <Button variant="ghost" size="icon" aria-label={`Modifier ${idea.title}`}>
                  <Pencil className="h-4 w-4" />
                </Button>
              }
            />
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="ghost" size="icon" aria-label={`Supprimer ${idea.title}`}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Supprimer « {idea.title} » ?</AlertDialogTitle>
                  <AlertDialogDescription>L’idée et sa photo seront supprimées définitivement. Pour la cacher sans la perdre, utilise plutôt « Visible ».</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Annuler</AlertDialogCancel>
                  <AlertDialogAction onClick={() => remove(idea)}>Supprimer</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        ))
      )}
    </div>
  );
}

/** Le numéro qui reçoit les messages « intéressé(e) » : modifiable sans toucher au code. */
function WhatsAppNumberCard({ onSaved }: { onSaved: () => void }) {
  const q = useQuery({ queryKey: [...GIFTS_KEY, "number"], queryFn: fetchWhatsAppNumber });
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (q.data) setValue(formatWhatsAppDisplay(q.data));
  }, [q.data]);

  async function save() {
    const normalized = normalizeWhatsAppNumber(value);
    if (!normalized) return toast.error("Numéro invalide. Exemple : +228 99 84 85 22");
    setBusy(true);
    try {
      await saveWhatsAppNumber(normalized);
      setValue(formatWhatsAppDisplay(normalized));
      toast.success("Numéro WhatsApp enregistré");
      onSaved();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2 rounded-2xl border bg-card p-3">
      <Label htmlFor="gift-wa">Numéro WhatsApp qui reçoit les messages</Label>
      <div className="flex gap-2">
        <Input id="gift-wa" inputMode="tel" value={value} onChange={(e) => setValue(e.target.value)} placeholder={formatWhatsAppDisplay(DEFAULT_WHATSAPP_NUMBER)} />
        <Button onClick={save} disabled={busy}>
          Enregistrer
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">Ce numéro est visible dans le lien WhatsApp : mets un numéro que tu acceptes de rendre public.</p>
    </div>
  );
}

/** Importer une liste collée au format du guide (publics, catégories, prix). */
function ImportDialog({ existing, onDone }: { existing: GiftIdea[]; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [defaultAudience, setDefaultAudience] = useState<GiftAudience>("mixte");
  const [result, setResult] = useState<ParseResult | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setText("");
      setResult(null);
    }
  }, [open]);

  const known = useMemo(() => new Set(existing.map(ideaKey)), [existing]);
  const fresh = useMemo(() => (result ? result.items.filter((i) => !known.has(ideaKey(i))) : []), [result, known]);
  const byGroup = useMemo(() => {
    const m = new Map<string, number>();
    for (const i of fresh) {
      const label = `${i.kind === "combinaison" ? "Combinaisons" : AUDIENCE_LABEL[i.audience]}${i.category ? ` · ${i.category}` : ""}`;
      m.set(label, (m.get(label) ?? 0) + 1);
    }
    return [...m.entries()];
  }, [fresh]);

  async function run() {
    if (!result) return;
    setBusy(true);
    try {
      const r = await importIdeas(result.items, existing);
      toast.success(`${r.added} idée${r.added > 1 ? "s" : ""} ajoutée${r.added > 1 ? "s" : ""}${r.skipped ? ` · ${r.skipped} déjà présente${r.skipped > 1 ? "s" : ""}` : ""}`);
      setOpen(false);
      onDone();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="secondary">
          <FileText className="h-4 w-4" /> Importer une liste
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Importer une liste d’idées</DialogTitle>
          <DialogDescription>Colle ton guide (depuis Word, WhatsApp…). Les idées déjà présentes ne sont pas ajoutées une deuxième fois.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Textarea
            rows={10}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setResult(null);
            }}
            placeholder={"1. Idées de cadeaux pour femme\n\nBijoux et accessoires\n- Bracelet fantaisie — 500 à 5 000 FCFA\n- Collier délicat — 500 à 5 000 FCFA\n\n2. Idées de cadeaux pour homme\n..."}
            aria-label="Liste à importer"
          />
          <div className="space-y-1.5">
            <Label>Public par défaut (si ta liste n’a pas de titres « pour femme / pour homme »)</Label>
            <Select value={defaultAudience} onValueChange={(v) => { setDefaultAudience(v as GiftAudience); setResult(null); }}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(AUDIENCE_LABEL) as GiftAudience[]).map((a) => (
                  <SelectItem key={a} value={a}>
                    {AUDIENCE_LABEL[a]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button className="w-full" variant="secondary" disabled={!text.trim()} onClick={() => setResult(parseGiftList(text, defaultAudience))}>
            Analyser la liste
          </Button>

          {result && (
            <div className="space-y-3 rounded-xl border p-3 text-sm">
              {result.items.length === 0 ? (
                <p>Aucune idée reconnue. Chaque ligne doit contenir un nom et un prix, par exemple « Bracelet — 1 500 FCFA ».</p>
              ) : (
                <>
                  <p className="font-semibold">
                    {fresh.length} nouvelle{fresh.length > 1 ? "s" : ""} idée{fresh.length > 1 ? "s" : ""}
                    {result.items.length - fresh.length > 0 && ` (${result.items.length - fresh.length} déjà présente${result.items.length - fresh.length > 1 ? "s" : ""})`}
                  </p>
                  <ul className="space-y-0.5 text-xs text-muted-foreground">
                    {byGroup.map(([label, n]) => (
                      <li key={label}>
                        {label} : {n}
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {result.warnings.length > 0 && (
                <div className="space-y-1">
                  <p className="text-xs font-bold uppercase text-muted-foreground">À vérifier ({result.warnings.length})</p>
                  <ul className="list-disc space-y-0.5 pl-4 text-xs text-muted-foreground">
                    {result.warnings.slice(0, 8).map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}
              <Button className="w-full" disabled={busy || fresh.length === 0} onClick={run}>
                {busy ? "Importation…" : fresh.length ? `Importer ${fresh.length} idée${fresh.length > 1 ? "s" : ""}` : "Rien de nouveau à importer"}
              </Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

type IdeaDialogProps = { initial?: GiftIdea; categories: string[]; onDone: () => void; trigger?: React.ReactNode };

function fromIdea(i?: GiftIdea) {
  return {
    title: i?.title ?? "",
    description: i?.description ?? "",
    audience: (i?.audience ?? "mixte") as GiftAudience,
    kind: (i?.kind ?? "idee") as GiftKind,
    category: i?.category ?? "",
    priceMin: i?.price_min == null ? "" : String(i.price_min),
    priceMax: i?.price_max == null ? "" : String(i.price_max),
    approx: i?.price_approx ?? false,
    favorite: i?.is_favorite ?? false,
    stand: i?.stand ?? "",
    visible: i?.visible ?? true,
  };
}

function IdeaDialog({ initial, categories, onDone, trigger }: IdeaDialogProps) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [f, setF] = useState(() => fromIdea(initial));

  useEffect(() => {
    if (open) {
      setF(fromIdea(initial));
      setFile(null);
      setRemovePhoto(false);
    }
  }, [open, initial]);

  const filePreview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => { if (filePreview) URL.revokeObjectURL(filePreview); }, [filePreview]);
  const shownPhoto = filePreview ?? (removePhoto ? null : (initial?.photo_url ?? null));

  function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0];
    e.target.value = "";
    if (!picked) return;
    const problem = validateGiftPhoto(picked);
    if (problem) return toast.error(problem);
    setFile(picked);
    setRemovePhoto(false);
  }

  async function save() {
    const problem = validateGiftForm(f);
    if (problem) return toast.error(problem);
    setBusy(true);
    let uploaded: string | null = null;
    try {
      if (file) uploaded = await uploadGiftPhoto(file);
      const old = initial?.photo_url ?? null;
      const photo_url = uploaded ?? (removePhoto ? null : old);
      const payload = {
        title: f.title.trim(),
        description: f.description.trim(),
        audience: f.audience,
        kind: f.kind,
        category: f.category.trim() || null,
        price_min: parsePrice(f.priceMin),
        price_max: parsePrice(f.priceMax),
        price_approx: f.approx,
        is_favorite: f.favorite,
        stand: f.stand.trim() || null,
        photo_url,
        visible: f.visible,
      };
      if (initial) await updateIdea(initial.id, payload);
      else await createIdea(payload);
      // L'ancienne photo n'est supprimée qu'une fois la nouvelle version bien enregistrée.
      if (old && old !== photo_url) await deleteGiftPhotoByUrl(old);
      toast.success(initial ? "Idée mise à jour" : "Idée ajoutée");
      setOpen(false);
      onDone();
    } catch (e) {
      if (uploaded) await deleteGiftPhotoByUrl(uploaded);
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button size="sm">
            <Plus className="h-4 w-4" /> Ajouter une idée
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{initial ? "Modifier l’idée" : "Nouvelle idée cadeau"}</DialogTitle>
          <DialogDescription>La photo est réduite automatiquement pour que la page reste rapide.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Photo</Label>
            <div className="flex items-center gap-3">
              <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed bg-secondary text-3xl">
                {shownPhoto ? <img src={shownPhoto} alt="" className="h-full w-full object-cover" /> : "📷"}
              </div>
              <div className="flex flex-col gap-2">
                <Button asChild variant="secondary" size="sm">
                  <label className="cursor-pointer">
                    <ImagePlus className="h-4 w-4" /> {shownPhoto ? "Changer la photo" : "Ajouter une photo"}
                    <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={pick} />
                  </label>
                </Button>
                {shownPhoto && (
                  <Button variant="ghost" size="sm" onClick={() => { setFile(null); setRemovePhoto(true); }}>
                    <Trash2 className="h-4 w-4" /> Retirer
                  </Button>
                )}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="gift-title">Titre</Label>
            <Input id="gift-title" value={f.title} maxLength={80} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Ex : Bracelet fantaisie" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Pour qui</Label>
              <Select value={f.audience} onValueChange={(v) => setF({ ...f, audience: v as GiftAudience })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(AUDIENCE_LABEL) as GiftAudience[]).map((a) => (
                    <SelectItem key={a} value={a}>
                      {AUDIENCE_LABEL[a]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Type</Label>
              <Select value={f.kind} onValueChange={(v) => setF({ ...f, kind: v as GiftKind })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(KIND_LABEL) as GiftKind[]).map((k) => (
                    <SelectItem key={k} value={k}>
                      {KIND_LABEL[k]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="gift-cat">Catégorie (facultatif)</Label>
            <Input id="gift-cat" list="gift-categories" value={f.category} maxLength={60} onChange={(e) => setF({ ...f, category: e.target.value })} placeholder="Ex : Bijoux et accessoires" />
            <datalist id="gift-categories">
              {categories.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="gift-desc">Description (facultatif)</Label>
            <Textarea id="gift-desc" rows={3} value={f.description} maxLength={300} onChange={(e) => setF({ ...f, description: e.target.value })} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="gift-pmin">Prix minimum (FCFA)</Label>
              <Input id="gift-pmin" inputMode="numeric" value={f.priceMin} onChange={(e) => setF({ ...f, priceMin: e.target.value })} placeholder="500" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="gift-pmax">Prix maximum (FCFA)</Label>
              <Input id="gift-pmax" inputMode="numeric" value={f.priceMax} onChange={(e) => setF({ ...f, priceMax: e.target.value })} placeholder="5000" />
            </div>
          </div>
          <p className="-mt-2 text-xs text-muted-foreground">Un seul prix : mets le même chiffre dans les deux cases. Laisse vide si le prix n’est pas connu.</p>

          <div className="space-y-1.5">
            <Label htmlFor="gift-stand">Stand (facultatif)</Label>
            <Input id="gift-stand" value={f.stand} maxLength={60} onChange={(e) => setF({ ...f, stand: e.target.value })} />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between rounded-xl border p-3">
              <Label htmlFor="gift-approx">Prix approximatif (« environ »)</Label>
              <Switch id="gift-approx" checked={f.approx} onCheckedChange={(v) => setF({ ...f, approx: v })} />
            </div>
            <div className="flex items-center justify-between rounded-xl border p-3">
              <Label htmlFor="gift-fav">⭐ Coup de cœur</Label>
              <Switch id="gift-fav" checked={f.favorite} onCheckedChange={(v) => setF({ ...f, favorite: v })} />
            </div>
            <div className="flex items-center justify-between rounded-xl border p-3">
              <Label htmlFor="gift-visible">Visible par tout le monde</Label>
              <Switch id="gift-visible" checked={f.visible} onCheckedChange={(v) => setF({ ...f, visible: v })} />
            </div>
          </div>

          <Button className="w-full" onClick={save} disabled={busy}>
            {busy ? "Enregistrement…" : "Enregistrer"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
