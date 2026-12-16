"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FIELD_TYPES, type FieldBox, type FieldType, type FormField, type FormPage, type FormTemplate } from "@/lib/forms/types";
import { boxStyle } from "@/lib/forms/page";
import { pageFromImage, pageFromPdf } from "@/lib/forms/page-image";
import { formBuilderSchema, type FormBuilderValues } from "@/lib/forms/validation";
import type { PaperDraft } from "@/lib/forms/from-paper";
import { Input as FileInput } from "@/components/ui/input";

const POSITION: [keyof FieldBox, string][] = [["x", "Left"], ["y", "Top"], ["w", "Width"], ["h", "Height"]];

const rid = () => `f-${Math.random().toString(36).slice(2, 8)}`;

interface Draft {
  name: string;
  description: string;
  fields: (Omit<FormField, "options"> & { optionsText: string })[];
  documentTemplate: string;
  page?: FormPage;
}

/** Where a field goes when it is first placed on the page: the middle, one line high. */
const DEFAULT_BOX: FieldBox = { x: 0.35, y: 0.45, w: 0.3, h: 0.04 };

function toDraft(form?: FormTemplate): Draft {
  if (!form) {
    return { name: "", description: "", fields: [{ id: rid(), label: "Name", type: "text", required: true, optionsText: "" }], documentTemplate: "" };
  }
  return {
    name: form.name, description: form.description, documentTemplate: form.documentTemplate, page: form.page,
    fields: form.fields.map((f) => ({ id: f.id, label: f.label, type: f.type, required: f.required, optionsText: f.options.join(", "), box: f.box })),
  };
}

/** Build or edit a form template. The dialog is keyed by the caller so each open starts from fresh state. */
function BuilderBody({ form, onClose, onSave }: { form?: FormTemplate; onClose: () => void; onSave: (values: FormBuilderValues) => void }) {
  const [draft, setDraft] = useState<Draft>(() => toDraft(form));
  const [problems, setProblems] = useState<string[]>([]);
  const [reading, setReading] = useState(false);
  const [readNote, setReadNote] = useState("");

  /** Reads a photo or PDF of a paper form into the draft. Only for a new form: the fields are replaced, and the person reviews them. */
  async function readFile(file: File) {
    setReading(true); setProblems([]); setReadNote("");
    try {
      // A photo or the first page of a PDF keeps its page: it is scaled down, stored with the form, and sent to the reader
      // so the boxes line up with it.
      const image = await (file.type === "application/pdf" ? pageFromPdf(file) : pageFromImage(file)).catch(() => null);
      const body = new FormData();
      body.append("file", image ? new File([image.blob], "page.jpg", { type: "image/jpeg" }) : file);
      const res = await fetch("/api/forms/from-paper", { method: "POST", body });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) { setProblems([json?.error?.message ?? "Could not read that file. Try again."]); return; }
      const d = json.data as PaperDraft;
      const page = image?.page;
      setDraft({
        name: d.name, description: d.description, documentTemplate: d.documentTemplate, page,
        fields: d.fields.map((f) => ({ id: rid(), label: f.label, type: f.type, required: f.required, optionsText: f.options.join(", "), box: page ? f.box : undefined })),
      });
      const placed = page ? d.fields.filter((f) => f.box).length : 0;
      const count = `Read ${d.fields.length} ${d.fields.length === 1 ? "field" : "fields"}.`;
      setReadNote(`${count}${page ? ` ${placed} of them placed on the page${placed < d.fields.length ? "; place the rest with Place on page" : ""}.` : " This file could not be drawn as a page, so the layout is rebuilt from the text. Try a photo or a PDF of the page for an exact copy."} Check the labels, types and places before you create the form. Nothing is saved yet.`);
    } catch {
      setProblems(["Could not reach the server. Try again."]);
    } finally {
      setReading(false);
    }
  }

  /** Sets, moves or clears one field's place on the page. Values are fractions of the page. */
  const setBox = (id: string, change: Partial<FieldBox> | null) =>
    setDraft((d) => ({
      ...d,
      fields: d.fields.map((f) => {
        if (f.id !== id) return f;
        if (change === null) return { ...f, box: undefined };
        const b = { ...(f.box ?? DEFAULT_BOX), ...change };
        // Keep the box on the page: its size first, then its position.
        const w = Math.min(Math.max(b.w, 0.01), 1);
        const h = Math.min(Math.max(b.h, 0.01), 1);
        const x = Math.min(Math.max(b.x, 0), 1 - w);
        const y = Math.min(Math.max(b.y, 0), 1 - h);
        return { ...f, box: { x, y, w, h } };
      }),
    }));

  const setField = (id: string, change: Partial<Draft["fields"][number]>) =>
    setDraft((d) => ({ ...d, fields: d.fields.map((f) => (f.id === id ? { ...f, ...change } : f)) }));
  const move = (i: number, by: -1 | 1) =>
    setDraft((d) => {
      const fields = [...d.fields];
      const j = i + by;
      if (j < 0 || j >= fields.length) return d;
      [fields[i], fields[j]] = [fields[j], fields[i]];
      return { ...d, fields };
    });

  const save = () => {
    const parsed = formBuilderSchema.safeParse({
      ...draft,
      fields: draft.fields.map(({ optionsText, ...f }) => ({
        ...f,
        options: f.type === "select" ? optionsText.split(",").map((o) => o.trim()).filter(Boolean) : [],
      })),
    });
    if (!parsed.success) {
      setProblems([...new Set(parsed.error.issues.map((i) => i.message))]);
      return;
    }
    onSave(parsed.data);
    onClose();
  };

  return (
    <>
      <div className="border-b px-5 py-4 pr-14">
        <DialogTitle>{form ? "Edit form" : "New form"}</DialogTitle>
        <DialogDescription className="mt-1">Add the fields people fill in. The printed document is laid out for you.</DialogDescription>
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="fb-name">Form name</Label>
            <Input id="fb-name" autoComplete="off" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="fb-description">Description</Label>
            <Input id="fb-description" autoComplete="off" value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
          </div>
        </div>

        {!form && (
          <div className="space-y-2 rounded-xl border border-dashed p-3">
            <Label htmlFor="fb-paper">Start from a paper form</Label>
            <p className="text-xs text-muted-foreground">Take a photo or upload a PDF of the form. AdFlo reads the fields and the wording into a draft you can change.</p>
            <FileInput
              id="fb-paper"
              type="file"
              accept="image/png,image/jpeg,image/webp,application/pdf"
              disabled={reading}
              aria-describedby="fb-paper-note"
              onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void readFile(f); }}
            />
            <p id="fb-paper-note" role="status" className="text-xs text-muted-foreground">{reading ? "Reading the form…" : readNote}</p>
          </div>
        )}

        {draft.page && (
          <div className="space-y-2">
            <p className="text-sm font-medium">Page</p>
            <div className="relative w-full overflow-hidden rounded-lg border bg-white" style={{ aspectRatio: `${draft.page.width} / ${draft.page.height}` }} data-testid="builder-page">
              {/* eslint-disable-next-line @next/next/no-img-element -- a stored data URL, not a remote image */}
              <img src={draft.page.src} alt="The paper form" className="absolute inset-0 size-full object-fill" />
              {draft.fields.map((f) => f.box && (
                <div key={f.id} className="absolute overflow-hidden rounded-sm border border-primary bg-primary/10" style={boxStyle(f.box)} data-testid="builder-box">
                  <span className="block truncate px-0.5 text-[10px] leading-tight text-primary">{f.label || "Field"}</span>
                </div>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">Each outlined box is where an answer is written. Adjust a field&apos;s place with its position controls below.</p>
          </div>
        )}

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Fields</legend>
          <ul className="space-y-2">
            {draft.fields.map((f, i) => (
              <li key={f.id} className="space-y-2 rounded-xl border p-3" data-testid="builder-field">
                <div className="grid gap-2 sm:grid-cols-[1fr_9rem_auto_auto]">
                  <Input value={f.label} onChange={(e) => setField(f.id, { label: e.target.value })} placeholder="Field label" aria-label={`Label of field ${i + 1}`} className="h-9" />
                  <Select value={f.type} onValueChange={(v) => setField(f.id, { type: v as FieldType })}>
                    <SelectTrigger aria-label={`Type of field ${i + 1}`} className="h-9 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>{FIELD_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}</SelectContent>
                  </Select>
                  <label className="flex items-center gap-1.5 text-sm">
                    <input type="checkbox" checked={f.required} onChange={(e) => setField(f.id, { required: e.target.checked })} className="size-4 rounded border-input accent-primary" />
                    Required
                  </label>
                  <div className="flex items-center">
                    <Button type="button" size="icon-sm" variant="ghost" aria-label={`Move field ${i + 1} up`} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp /></Button>
                    <Button type="button" size="icon-sm" variant="ghost" aria-label={`Move field ${i + 1} down`} disabled={i === draft.fields.length - 1} onClick={() => move(i, 1)}><ArrowDown /></Button>
                    <Button type="button" size="icon-sm" variant="ghost" aria-label={`Remove field ${i + 1}`} disabled={draft.fields.length === 1} onClick={() => setDraft((d) => ({ ...d, fields: d.fields.filter((x) => x.id !== f.id) }))}><Trash2 /></Button>
                  </div>
                </div>
                {draft.page && (f.box ? (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {POSITION.map(([k, name]) => (
                      <label key={k} className="flex items-center gap-1">
                        <span className="text-muted-foreground">{name}</span>
                        <Input
                          type="number" min={0} max={100} step={0.5}
                          aria-label={`${name} of field ${i + 1} (percent of the page)`}
                          value={Math.round(f.box![k] * 1000) / 10}
                          onChange={(e) => { const v = e.target.value === "" ? 0 : Number(e.target.value); if (Number.isFinite(v)) setBox(f.id, { [k]: v / 100 }); }}
                          className="h-7 w-16 px-1.5"
                        />
                      </label>
                    ))}
                    <Button type="button" size="sm" variant="ghost" onClick={() => setBox(f.id, null)}>Remove from page</Button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-muted-foreground">Not on the page, so it is listed below it.</span>
                    <Button type="button" size="sm" variant="outline" onClick={() => setBox(f.id, {})}>Place on page</Button>
                  </div>
                ))}
                {f.type === "select" && (
                  <Input value={f.optionsText} onChange={(e) => setField(f.id, { optionsText: e.target.value })} placeholder="Options, separated by commas" aria-label={`Options of field ${i + 1}`} className="h-9" />
                )}
              </li>
            ))}
          </ul>
          <Button type="button" size="sm" variant="outline" onClick={() => setDraft((d) => ({ ...d, fields: [...d.fields, { id: rid(), label: "", type: "text", required: false, optionsText: "" }] }))}>
            <Plus /> Add field
          </Button>
        </fieldset>

        {problems.length > 0 && (
          <ul role="alert" className="space-y-1 py-1 pl-3 text-sm border-l-2 border-red-500 text-destructive">
            {problems.map((p) => <li key={p}>{p}</li>)}
          </ul>
        )}
      </div>
      <div className="flex justify-end gap-2 border-t px-5 py-3">
        <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
        <Button type="button" onClick={save}>{form ? "Save changes" : "Create form"}</Button>
      </div>
    </>
  );
}

export function FormBuilderDialog({
  open, form, onOpenChange, onSave,
}: {
  open: boolean;
  form?: FormTemplate;
  onOpenChange: (open: boolean) => void;
  onSave: (values: FormBuilderValues) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        {open && <BuilderBody form={form} onClose={() => onOpenChange(false)} onSave={onSave} />}
      </DialogContent>
    </Dialog>
  );
}
