import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { ImagePlus, Plus, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { errMsg } from "@/components/admin-ui";
import { EventLogo } from "@/components/EventTheme";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  DEFAULT_EVENT_COLORS,
  EVENT_STATUS_LABEL,
  eventThemeStyle,
  fromLocalInput,
  toLocalInput,
  validateEventForm,
  validateLogoFile,
  type EventStatus,
} from "@/lib/events";
import { deleteEventLogoByUrl, uploadEventLogo, type EventRow } from "@/lib/queries";
import { useAuth } from "@/lib/auth";

type Props = { initial?: EventRow; onDone: () => void; trigger?: React.ReactNode };

function blank() {
  return {
    title: "",
    description: "",
    starts_at: "",
    ends_at: "",
    location: "",
    registration_enabled: true,
    max_participants: "",
    status: "brouillon" as EventStatus,
    color_primary: DEFAULT_EVENT_COLORS.color_primary as string,
    color_secondary: DEFAULT_EVENT_COLORS.color_secondary as string,
    color_background: DEFAULT_EVENT_COLORS.color_background as string,
  };
}

function fromRow(e: EventRow) {
  return {
    title: e.title,
    description: e.description,
    starts_at: toLocalInput(e.starts_at),
    ends_at: toLocalInput(e.ends_at),
    location: e.location ?? "",
    registration_enabled: e.registration_enabled,
    max_participants: e.max_participants == null ? "" : String(e.max_participants),
    status: e.status as EventStatus,
    color_primary: e.color_primary,
    color_secondary: e.color_secondary,
    color_background: e.color_background,
  };
}

export function EventDialog({ initial, onDone, trigger }: Props) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(initial ? fromRow(initial) : blank());
  const [file, setFile] = useState<File | null>(null);
  const [removeLogo, setRemoveLogo] = useState(false);
  const [busy, setBusy] = useState(false);
  const isSanta = initial?.kind === "santa";

  // À chaque ouverture, on repart des valeurs enregistrées.
  useEffect(() => {
    if (open) {
      setF(initial ? fromRow(initial) : blank());
      setFile(null);
      setRemoveLogo(false);
    }
  }, [open, initial]);

  const filePreview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => { if (filePreview) URL.revokeObjectURL(filePreview); }, [filePreview]);

  const previewEvent = {
    title: f.title || "Titre de l'événement",
    logo_url: filePreview ?? (removeLogo ? null : (initial?.logo_url ?? null)),
    color_primary: f.color_primary,
    color_secondary: f.color_secondary,
    color_background: f.color_background,
  };

  function set<K extends keyof ReturnType<typeof blank>>(k: K, v: ReturnType<typeof blank>[K]) {
    setF((p) => ({ ...p, [k]: v }));
  }

  function pickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0];
    e.target.value = "";
    if (!picked) return;
    const problem = validateLogoFile(picked);
    if (problem) return toast.error(problem);
    setFile(picked);
    setRemoveLogo(false);
  }

  async function save() {
    const problem = validateEventForm(f);
    if (problem) return toast.error(problem);
    setBusy(true);
    let uploaded: string | null = null;
    try {
      if (file) uploaded = await uploadEventLogo(file);
      const oldLogo = initial?.logo_url ?? null;
      const logo_url = uploaded ?? (removeLogo ? null : oldLogo);
      const payload = {
        title: f.title.trim(),
        description: f.description.trim(),
        logo_url,
        color_primary: f.color_primary,
        color_secondary: f.color_secondary,
        color_background: f.color_background,
        starts_at: fromLocalInput(f.starts_at)!,
        ends_at: fromLocalInput(f.ends_at),
        location: f.location.trim() || null,
        registration_enabled: f.registration_enabled,
        max_participants: f.max_participants.trim() === "" ? null : Number(f.max_participants),
        status: f.status,
      };
      const res = initial
        ? await supabase.from("events").update(payload).eq("id", initial.id)
        : await supabase.from("events").insert({ ...payload, kind: "standard", created_by: user?.id ?? null });
      if (res.error) throw res.error;
      // L'ancien logo n'est supprimé qu'une fois le nouvel état bien enregistré.
      if (oldLogo && oldLogo !== logo_url) await deleteEventLogoByUrl(oldLogo);
      toast.success(initial ? "Événement mis à jour" : "Événement créé");
      setOpen(false);
      onDone();
    } catch (e) {
      if (uploaded) await deleteEventLogoByUrl(uploaded);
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
            <Plus className="h-4 w-4" /> Nouvel événement
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{initial ? "Modifier l'événement" : "Nouvel événement"}</DialogTitle>
          <DialogDescription>Le titre, le logo et les couleurs représentent l'événement partout sur le site.</DialogDescription>
        </DialogHeader>

        {/* Aperçu en direct */}
        <div
          className="flex items-center gap-3 rounded-2xl border p-3"
          style={{ ...eventThemeStyle(previewEvent), background: "var(--ev-bg)", color: "var(--ev-on-bg)", borderColor: "var(--ev-primary)" }}
        >
          <EventLogo event={previewEvent} size={56} />
          <p className="font-display text-xl font-bold" style={{ color: "var(--ev-secondary)" }}>
            {previewEvent.title}
          </p>
        </div>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="ev-title">Titre</Label>
            <Input id="ev-title" value={f.title} maxLength={100} onChange={(e) => set("title", e.target.value)} placeholder="Ex : Soirée jeux Vioum" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ev-desc">Description</Label>
            <Textarea id="ev-desc" rows={5} value={f.description} maxLength={4000} onChange={(e) => set("description", e.target.value)} placeholder="Explique l'événement, les règles, ce qu'il faut apporter…" />
          </div>

          <div className="space-y-2">
            <Label>Logo</Label>
            <div className="flex items-center gap-2">
              <Button asChild variant="secondary" size="sm">
                <label className="cursor-pointer">
                  <ImagePlus className="h-4 w-4" /> {previewEvent.logo_url ? "Changer le logo" : "Ajouter un logo"}
                  <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={pickFile} />
                </label>
              </Button>
              {previewEvent.logo_url && (
                <Button variant="ghost" size="sm" onClick={() => { setFile(null); setRemoveLogo(true); }}>
                  <Trash2 className="h-4 w-4" /> Retirer
                </Button>
              )}
            </div>
            <p className="text-xs text-muted-foreground">PNG, JPEG ou WebP, 2 Mo maximum.</p>
          </div>

          <div className="grid grid-cols-3 gap-3">
            {(
              [
                ["color_primary", "Principale"],
                ["color_secondary", "Accent"],
                ["color_background", "Fond"],
              ] as const
            ).map(([key, label]) => (
              <div key={key} className="space-y-1.5">
                <Label htmlFor={`ev-${key}`} className="text-xs">{label}</Label>
                <input
                  id={`ev-${key}`}
                  type="color"
                  value={f[key]}
                  onChange={(e) => set(key, e.target.value)}
                  className="h-10 w-full cursor-pointer rounded-lg border bg-transparent p-1"
                />
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="ev-start">Début</Label>
              <Input id="ev-start" type="datetime-local" value={f.starts_at} onChange={(e) => set("starts_at", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ev-end">Fin (facultatif)</Label>
              <Input id="ev-end" type="datetime-local" value={f.ends_at} onChange={(e) => set("ends_at", e.target.value)} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ev-loc">Lieu (facultatif)</Label>
            <Input id="ev-loc" value={f.location} maxLength={200} onChange={(e) => set("location", e.target.value)} />
          </div>

          {isSanta ? (
            <p className="rounded-xl bg-secondary p-3 text-xs text-muted-foreground">
              YOU ARE SANTA a sa propre page de jeu (code de classe) : les inscriptions se font là-bas. Tu peux ici changer sa description, son logo, ses couleurs et ses dates.
            </p>
          ) : (
            <>
              <div className="flex items-center justify-between rounded-xl border p-3">
                <Label htmlFor="ev-reg">Inscriptions ouvertes</Label>
                <Switch id="ev-reg" checked={f.registration_enabled} onCheckedChange={(v) => set("registration_enabled", v)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ev-max">Nombre maximum de participants (facultatif)</Label>
                <Input id="ev-max" type="number" inputMode="numeric" min={1} value={f.max_participants} onChange={(e) => set("max_participants", e.target.value)} />
              </div>
            </>
          )}

          <div className="space-y-1.5">
            <Label>Visibilité</Label>
            <Select value={f.status} onValueChange={(v) => set("status", v as EventStatus)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(EVENT_STATUS_LABEL) as EventStatus[]).map((s) => (
                  <SelectItem key={s} value={s}>
                    {EVENT_STATUS_LABEL[s]}
                    {s === "brouillon" ? " (visible par les admins seulement)" : s === "publie" ? " (visible par tous)" : " (masqué)"}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Button className="w-full" onClick={save} disabled={busy}>
            {busy ? "Enregistrement…" : initial ? "Enregistrer" : "Créer l'événement"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
