import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, ImagePlus, Pencil, Plus, Trash2 } from "lucide-react";
import { errMsg } from "@/components/admin-ui";
import { Empty, ErrorBox, LoadingList } from "@/components/common";
import { GiftFilterBar, useGiftFilters } from "@/components/GiftFilters";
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
  DEFAULT_WHATSAPP_NUMBER,
  formatPrice,
  formatWhatsAppDisplay,
  normalizeWhatsAppNumber,
  parsePrice,
  validateGiftForm,
  validateGiftPhoto,
  type GiftIdea,
} from "@/lib/mdn-gifts-core";
import {
  GIFTS_KEY,
  createIdea,
  deleteGiftPhotoByUrl,
  deleteIdea,
  fetchAllIdeas,
  fetchWhatsAppNumber,
  saveWhatsAppNumber,
  updateIdea,
  uploadGiftPhoto,
} from "@/lib/mdn-gifts";

/** Espace admin des idées cadeaux : numéro WhatsApp, liste, ajout, modification, masquage, suppression. */
export function GiftIdeasAdmin() {
  const qc = useQueryClient();
  const ideas = useQuery({ queryKey: [...GIFTS_KEY, "all"], queryFn: fetchAllIdeas });
  const all = useMemo(() => ideas.data ?? [], [ideas.data]);
  const filters = useGiftFilters(all, "/admin/idees-cadeaux");
  const refresh = () => qc.invalidateQueries({ queryKey: GIFTS_KEY });

  async function setVisible(idea: GiftIdea, visible: boolean) {
    try {
      await updateIdea(idea.id, { visible });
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

  /** Échange la place de l'idée avec sa voisine, puis renumérote proprement la liste. */
  async function move(idea: GiftIdea, dir: -1 | 1) {
    const list = [...(ideas.data ?? [])];
    const i = list.findIndex((x) => x.id === idea.id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    const current = list[i];
    const neighbor = list[j];
    if (!current || !neighbor) return;
    list[i] = neighbor;
    list[j] = current;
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

      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">{ideas.data ? `${ideas.data.length} idée${ideas.data.length > 1 ? "s" : ""}` : "Idées"}</p>
        <IdeaDialog onDone={refresh} />
      </div>

      {all.length > 0 && (
        <div className="min-w-0 rounded-2xl p-4" style={{ background: "#5e080c" }}>
          <GiftFilterBar f={filters} />
        </div>
      )}

      {ideas.isLoading ? (
        <LoadingList />
      ) : ideas.error ? (
        <ErrorBox error={ideas.error} onRetry={() => ideas.refetch()} />
      ) : !ideas.data?.length ? (
        <Empty>Ajoute ta première idée cadeau.</Empty>
      ) : (
        filters.results.map((idea) => (
          <div key={idea.id} className="flex items-center gap-3 rounded-2xl border bg-card p-3">
            <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-secondary">
              {idea.photo_url ? <img src={idea.photo_url} alt="" className="h-full w-full object-cover" loading="lazy" /> : <div className="flex h-full w-full items-center justify-center text-2xl">🎁</div>}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{idea.title}</p>
              <p className="truncate text-xs text-muted-foreground">
                {[formatPrice(idea.price_fcfa), idea.stand].filter(Boolean).join(" · ") || "Sans prix"}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {[idea.kind === "combinaison" ? "Combinaison" : idea.audience === "femme" ? "Pour elle" : idea.audience === "homme" ? "Pour lui" : "Pour tous", idea.category, idea.is_favorite ? "⭐ Coup de cœur" : null].filter(Boolean).join(" · ")}
              </p>
            </div>
            <div className="flex flex-col items-center gap-1 text-[10px]">
              Visible
              <Switch checked={idea.visible} onCheckedChange={(v) => setVisible(idea, v)} aria-label={`Rendre « ${idea.title} » visible`} />
            </div>
            <div className="flex flex-col">
              <Button variant="ghost" size="icon" className="h-6 w-6" disabled={filters.filtered || all[0]?.id === idea.id} onClick={() => move(idea, -1)} aria-label="Monter">
                <ArrowUp className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="icon" className="h-6 w-6" disabled={filters.filtered || all[all.length - 1]?.id === idea.id} onClick={() => move(idea, 1)} aria-label="Descendre">
                <ArrowDown className="h-4 w-4" />
              </Button>
            </div>
            <IdeaDialog
              initial={idea}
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

type IdeaDialogProps = { initial?: GiftIdea; onDone: () => void; trigger?: React.ReactNode };

function IdeaDialog({ initial, onDone, trigger }: IdeaDialogProps) {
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
        price_fcfa: parsePrice(f.price),
        stand: f.stand.trim() || null,
        photo_url,
        visible: f.visible,
        audience: f.audience,
        category: f.category.trim() || null,
        kind: f.kind,
        is_favorite: f.favorite,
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
            <Input id="gift-title" value={f.title} maxLength={80} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Ex : Bracelet en perles" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="gift-desc">Description (facultatif)</Label>
            <Textarea id="gift-desc" rows={3} value={f.description} maxLength={300} onChange={(e) => setF({ ...f, description: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="gift-audience">Pour qui ?</Label>
              <Select value={f.audience} onValueChange={(value) => {
                if (value === "femme" || value === "homme" || value === "mixte") setF({ ...f, audience: value });
              }}>
                <SelectTrigger id="gift-audience"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="femme">Pour elle</SelectItem>
                  <SelectItem value="homme">Pour lui</SelectItem>
                  <SelectItem value="mixte">Pour tous</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="gift-kind">Type</Label>
              <Select value={f.kind} onValueChange={(value) => {
                if (value === "idee" || value === "combinaison") setF({ ...f, kind: value });
              }}>
                <SelectTrigger id="gift-kind"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="idee">Idée</SelectItem>
                  <SelectItem value="combinaison">Combinaison</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="gift-category">Catégorie (facultatif)</Label>
            <Input id="gift-category" value={f.category} maxLength={60} onChange={(e) => setF({ ...f, category: e.target.value })} placeholder="Ex : Bijoux et accessoires" />
          </div>
          <div className="flex items-center justify-between rounded-xl border p-3">
            <Label htmlFor="gift-favorite">Coup de cœur</Label>
            <Switch id="gift-favorite" checked={f.favorite} onCheckedChange={(favorite) => setF({ ...f, favorite })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="gift-price">Prix (FCFA)</Label>
              <Input id="gift-price" inputMode="numeric" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} placeholder="1500" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="gift-stand">Stand (facultatif)</Label>
              <Input id="gift-stand" value={f.stand} maxLength={60} onChange={(e) => setF({ ...f, stand: e.target.value })} />
            </div>
          </div>
          <div className="flex items-center justify-between rounded-xl border p-3">
            <Label htmlFor="gift-visible">Visible par tout le monde</Label>
            <Switch id="gift-visible" checked={f.visible} onCheckedChange={(v) => setF({ ...f, visible: v })} />
          </div>
          <Button className="w-full" onClick={save} disabled={busy}>
            {busy ? "Enregistrement…" : "Enregistrer"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function fromIdea(i?: GiftIdea) {
  return {
    title: i?.title ?? "",
    description: i?.description ?? "",
    price: i?.price_fcfa == null ? "" : String(i.price_fcfa),
    stand: i?.stand ?? "",
    visible: i?.visible ?? true,
    audience: i?.audience ?? "mixte",
    category: i?.category ?? "",
    kind: i?.kind ?? "idee",
    favorite: i?.is_favorite ?? false,
  };
}
