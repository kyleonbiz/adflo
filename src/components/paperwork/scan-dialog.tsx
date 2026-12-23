"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, FileUp, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useIsPreview } from "@/components/save-to-documents";
import { detectFromPixels, nearbyLabel } from "@/lib/paperwork/detect";
import { loadFile, sha256, storeFile } from "@/lib/paperwork/files";
import { MAX_FIELDS, MAX_FILE_BYTES, MAX_PAGES, makeField, reviseTemplate, sanitizeFields, templateProblem } from "@/lib/paperwork/logic";
import { renderPdf, type Rendered } from "@/lib/paperwork/render";
import { scanToPdf } from "@/lib/paperwork/stamp";
import { TEMPLATE_CATEGORIES, type FileRef, type ScanField, type ScanTemplate } from "@/lib/paperwork/types";
import { FieldEditor } from "./field-editor";
import { PhotoPrep, cleanPhoto, readPhoto, type Photo } from "./photo-prep";
import { NativeSelect } from "./select";

type Picked = { name: string; mime: string; bytes: Uint8Array };
type Step =
  | { at: "upload" }
  | { at: "prepare"; originals: Picked[]; photos: Photo[] }
  | { at: "busy"; what: string }
  | { at: "review"; pages: Rendered[]; originals: Picked[]; background: Picked | null; cleaned: boolean };

/** The page image as a file, without fetching its data address (which the security policy does not allow). */
const jpegBlob = (url: string) => new Blob([Uint8Array.from(atob(url.slice(url.indexOf(",") + 1)), (c) => c.charCodeAt(0))], { type: "image/jpeg" });

/** Addy's reading of each page, falling back to the blanks the browser finds by itself. */
async function findFields(pages: Rendered[], say: (s: string) => void): Promise<{ fields: ScanField[]; note: string }> {
  const fields: ScanField[] = [];
  let byAddy = true, message = "";
  for (const [i, page] of pages.entries()) {
    say(`Finding the blanks on page ${i + 1} of ${pages.length}`);
    if (page.boxes.length) {
      fields.push(...page.boxes.map((f) => ({ ...f, label: nearbyLabel(f, page.text, f.type === "checkbox") || f.label })));
      continue;
    }
    let found: ScanField[] | null = null;
    if (byAddy) {
      try {
        const form = new FormData();
        form.set("image", jpegBlob(page.url), "page.jpg");
        form.set("width", String(page.pixelWidth));
        form.set("height", String(page.pixelHeight));
        const res = await fetch("/api/paperwork/detect", { method: "POST", body: form });
        const body = (await res.json()) as { ok: boolean; data?: { fields: unknown[] | null; message?: string } };
        if (body.ok && body.data?.fields) found = sanitizeFields(body.data.fields, i, { width: page.pixelWidth, height: page.pixelHeight }, `p${i}`);
        else message = body.data?.message ?? "";
      } catch { /* offline or not available: use the built-in reader */ }
      if (!found) byAddy = false; // do not ask again for the other pages
    }
    fields.push(...(found ?? detectFromPixels(page.image, i, page.text)));
  }
  const how = byAddy ? "Addy placed these fields." : `${message ? `${message} ` : ""}The built-in reader found lines and boxes to fill.`;
  return { fields: fields.slice(0, MAX_FIELDS), note: `${how} Check each one: move, resize, add or remove fields before saving.` };
}

export function ScanDialog({ open, template, onClose, onSave }: {
  open: boolean;
  /** An existing template to edit, or null to scan a new document. */
  template: ScanTemplate | null;
  onClose: () => void;
  onSave: (t: ScanTemplate) => void;
}) {
  const preview = useIsPreview();
  const [step, setStep] = useState<Step>(template ? { at: "busy", what: "Opening the template" } : { at: "upload" });
  const [fields, setFields] = useState<ScanField[]>(template?.fields ?? []);
  const [name, setName] = useState(template?.name ?? "");
  const [category, setCategory] = useState<string>(template?.category ?? TEMPLATE_CATEGORIES[0]);
  const [approved, setApproved] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const opened = useRef(false);

  useEffect(() => {
    if (!template || opened.current) return;
    opened.current = true;
    void loadFile(template.background)
      .then(renderPdf)
      .then((pages) => setStep({ at: "review", pages, originals: [], background: null, cleaned: template.cleanedScan }))
      .catch((e: Error) => setError(e.message));
  }, [template]);

  const fail = (e: unknown, back: Step) => { setError(e instanceof Error ? e.message : "Something went wrong."); setStep(back); };

  const analyze = async (originals: Picked[], background: Picked, cleaned: boolean, back: Step) => {
    try {
      setStep({ at: "busy", what: "Opening your document" });
      const pages = await renderPdf(background.bytes);
      const found = await findFields(pages, (what) => setStep({ at: "busy", what }));
      setFields(found.fields);
      setNote(found.note);
      setStep({ at: "review", pages, originals, background, cleaned });
    } catch (e) {
      fail((e as { name?: string })?.name === "PasswordException" ? new Error("That PDF is locked with a password. Upload an unlocked copy.") : e, back);
    }
  };

  const choose = async (list: FileList | null) => {
    const files = [...(list ?? [])];
    if (!files.length) return;
    setError("");
    try {
      if (files.length > MAX_PAGES) throw new Error(`Choose up to ${MAX_PAGES} pages at a time.`);
      if (files.some((f) => f.size > MAX_FILE_BYTES)) throw new Error("Each file must be under 10 MB.");
      const originals = await Promise.all(files.map(async (f) => ({ name: f.name, mime: f.type, bytes: new Uint8Array(await f.arrayBuffer()) })));
      if (!name) setName(files[0]!.name.replace(/\.[A-Za-z0-9]+$/, "").replace(/[_-]+/g, " ").slice(0, 80));
      if (files.length === 1 && files[0]!.type === "application/pdf") return void analyze(originals, originals[0]!, false, { at: "upload" });
      if (!files.every((f) => f.type === "image/jpeg" || f.type === "image/png")) throw new Error("Choose one PDF, or one or more JPG or PNG photos.");
      setStep({ at: "prepare", originals, photos: await Promise.all(files.map(readPhoto)) });
    } catch (e) {
      fail(e, { at: "upload" });
    }
  };

  const continueWithPhotos = async (s: Extract<Step, { at: "prepare" }>) => {
    setError("");
    try {
      setStep({ at: "busy", what: "Cleaning up your photos" });
      const pages = [];
      for (const p of s.photos) pages.push(await cleanPhoto(p));
      await analyze(s.originals, { name: "cleaned-scan.pdf", mime: "application/pdf", bytes: await scanToPdf(pages) }, true, s);
    } catch (e) {
      fail(e, s);
    }
  };

  const save = async (s: Extract<Step, { at: "review" }>) => {
    const clean = fields.map((f) => ({ ...f, label: f.label.trim(), options: f.options.map((o) => o.trim()).filter(Boolean), columns: f.columns.map((c) => c.trim()).filter(Boolean) }))
      .map((f) => (f.type === "table" && !f.columns.length ? { ...f, columns: makeField(f.id, f.page, "table").columns } : f));
    const problem = templateProblem(name, clean);
    if (problem) return setError(problem);
    setSaving(true);
    setError("");
    try {
      const now = new Date().toISOString();
      if (template) {
        onSave(reviseTemplate(template, { ...template, name: name.trim(), category, fields: clean }, now));
        return;
      }
      const base = name.trim().replace(/[\\/:*?"<>|]+/g, " ");
      const sources: FileRef[] = [];
      let same: FileRef | null = null;
      const backgroundHash = await sha256(s.background!.bytes);
      for (const [i, o] of s.originals.entries()) {
        const ext = o.mime === "application/pdf" ? "pdf" : o.mime === "image/png" ? "png" : "jpg";
        const ref = await storeFile(o.bytes, `${base} original${s.originals.length > 1 ? ` ${i + 1}` : ""}.${ext}`, o.mime, preview);
        sources.push(ref);
        if (ref.sha256 === backgroundHash) same = ref;
      }
      const background = same ?? (await storeFile(s.background!.bytes, `${base} cleaned scan.pdf`, "application/pdf", preview));
      onSave({
        id: `scan-${crypto.randomUUID().slice(0, 12)}`, name: name.trim(), category, description: "", sources, background,
        cleanedScan: s.cleaned, pages: s.pages.map((p) => ({ width: p.width, height: p.height })), fields: clean,
        version: 1, createdOn: now.slice(0, 10), updatedOn: now.slice(0, 10), approvedAt: now,
      });
    } catch (e) {
      setError(e instanceof Error ? `Could not save: ${e.message}` : "Could not save the template.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent variant="details" className={step.at === "review" ? "p-5 sm:max-w-6xl lg:right-auto lg:left-1/2 lg:w-[min(1100px,calc(100vw-3rem))] lg:-translate-x-1/2" : "p-5 sm:max-w-2xl lg:right-auto lg:left-1/2 lg:w-[min(42rem,calc(100vw-3rem))] lg:-translate-x-1/2"}>
        <DialogTitle>{template ? `Edit ${template.name}` : "Scan to Template"}</DialogTitle>
        <DialogDescription className="mt-1">
          Keep the paperwork you already use. Its look is not changed; fillable fields are laid over it.
        </DialogDescription>
        {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}

        {step.at === "upload" && (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border border-dashed p-6 text-center text-sm focus-within:ring-2 focus-within:ring-ring">
              <FileUp className="size-6 text-primary" aria-hidden />
              <span className="font-medium">Upload a PDF or scan</span>
              <span className="text-muted-foreground">PDF, JPG or PNG, up to {MAX_PAGES} pages</span>
              <input type="file" className="sr-only" data-testid="scan-file" multiple accept="application/pdf,image/jpeg,image/png" onChange={(e) => void choose(e.target.files)} />
            </label>
            <label className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border border-dashed p-6 text-center text-sm focus-within:ring-2 focus-within:ring-ring">
              <Camera className="size-6 text-primary" aria-hidden />
              <span className="font-medium">Take a photo</span>
              <span className="text-muted-foreground">Lay the paper flat in good light</span>
              <input type="file" className="sr-only" accept="image/jpeg,image/png" capture="environment" onChange={(e) => void choose(e.target.files)} />
            </label>
          </div>
        )}

        {step.at === "prepare" && (
          <div className="mt-4 space-y-4">
            <p className="text-sm text-muted-foreground">Drag the circles to the corners of the paper to straighten it. Your original photos are kept unchanged.</p>
            {step.photos.map((p, i) => (
              <PhotoPrep key={i} index={i} photo={p} onChange={(next) => setStep({ ...step, photos: step.photos.map((x, n) => (n === i ? next : x)) })} />
            ))}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setStep({ at: "upload" })}>Back</Button>
              <Button type="button" onClick={() => void continueWithPhotos(step)}>Continue</Button>
            </div>
          </div>
        )}

        {step.at === "busy" && !error && (
          <p role="status" className="mt-8 flex items-center justify-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" aria-hidden /> {step.what}…</p>
        )}

        {step.at === "review" && (
          <div className="mt-4 space-y-4">
            {note && <p role="status" className="text-sm text-muted-foreground">{note}</p>}
            {step.cleaned && <p className="text-sm text-muted-foreground">This background is a cleaned scan of your photo, not the camera file itself. The original is kept too.</p>}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="template-name">Template name</Label>
                <Input id="template-name" value={name} onChange={(e) => setName(e.target.value.slice(0, 80))} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="template-category">Category</Label>
                <NativeSelect id="template-category" value={category} onChange={(e) => setCategory(e.target.value)}>
                  {TEMPLATE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                </NativeSelect>
              </div>
            </div>
            <FieldEditor pages={step.pages} fields={fields} onChange={setFields} />
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={approved} onChange={(e) => setApproved(e.target.checked)} />
              I have checked the fields against the original and approve this template.
            </label>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
              <Button type="button" disabled={!approved || saving} onClick={() => void save(step)}>{saving ? "Saving…" : "Save template"}</Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
