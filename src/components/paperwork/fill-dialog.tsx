"use client";

/* eslint-disable @next/next/no-img-element -- page images drawn in the browser */
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { docBusiness } from "@/lib/forms/doc-business";
import { useStoredRecords } from "@/lib/records/storage";
import type { Contact } from "@/lib/contacts/types";
import type { Equipment } from "@/lib/equipment/types";
import type { Person } from "@/lib/people/types";
import type { Project } from "@/lib/projects/types";
import type { Vendor } from "@/lib/vendors/types";
import { todayLocal } from "@/lib/dates";
import { AUTOFILL_GROUPS, autofillValues, groupsUsed, type PickedGroup } from "@/lib/paperwork/autofill";
import { loadFile } from "@/lib/paperwork/files";
import { cellKey, missingRequired, setValue } from "@/lib/paperwork/logic";
import { renderPdf, type Rendered } from "@/lib/paperwork/render";
import type { PaperworkDoc, ScanField } from "@/lib/paperwork/types";
import { NativeSelect, textareaClass } from "./select";
import { SignaturePad } from "./signature-pad";

/** What a new form starts with: the business's own details and today's date. */
export function startingValues(doc: PaperworkDoc): Record<string, string> {
  return { ...doc.values, ...autofillValues(doc.fields, "business", docBusiness() as Record<string, unknown>), ...autofillValues(doc.fields, "today", todayLocal()) };
}

function Overlay({ f, values }: { f: ScanField; values: Record<string, string> }) {
  const value = values[f.id] ?? "";
  const style = { left: `${f.x * 100}%`, top: `${f.y * 100}%`, width: `${f.w * 100}%`, height: `${f.h * 100}%` };
  if (f.type === "signature" || f.type === "initials") return <div className="absolute" style={style}>{value && <img src={value} alt="" className="h-full object-contain object-left" />}</div>;
  if (f.type === "table") {
    return (
      <div className="absolute grid" style={{ ...style, gridTemplateColumns: `repeat(${f.columns.length}, 1fr)`, gridTemplateRows: `repeat(${f.rows}, 1fr)` }}>
        {Array.from({ length: f.rows * f.columns.length }, (_, i) => <span key={i} className="truncate px-0.5">{values[cellKey(f.id, Math.floor(i / f.columns.length), i % f.columns.length)]}</span>)}
      </div>
    );
  }
  return (
    <div className={f.type === "multiline" ? "absolute overflow-hidden whitespace-pre-wrap px-0.5" : "absolute flex items-end overflow-hidden whitespace-nowrap px-0.5"} style={style}>
      {f.type === "checkbox" ? (value === "true" ? "✓" : "") : value}
    </div>
  );
}

export function FillDialog({ doc, onClose, onSave }: { doc: PaperworkDoc; onClose: () => void; onSave: (doc: PaperworkDoc, finish: boolean) => Promise<string | null> }) {
  const [values, setValues] = useState(doc.values);
  const [signed, setSigned] = useState(doc.signed);
  const [pages, setPages] = useState<Rendered[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const contacts = useStoredRecords<Contact>("contacts");
  const people = useStoredRecords<Person>("people");
  const vendors = useStoredRecords<Vendor>("vendors");
  const equipment = useStoredRecords<Equipment>("equipment");
  const projects = useStoredRecords<Project>("projects");
  const records: Record<PickedGroup, { id: string; name: string }[]> = { contact: contacts ?? [], person: people ?? [], vendor: vendors ?? [], asset: equipment ?? [], project: projects ?? [] };

  useEffect(() => {
    void loadFile(doc.background).then(renderPdf).then(setPages).catch((e: Error) => setError(e.message));
  }, [doc.background]);

  const set = (key: string, value: string) => setValues((v) => setValue(doc.fields, v, key, value));

  const submit = async (finish: boolean) => {
    setError("");
    if (finish) {
      const missing = missingRequired(doc.fields, values);
      if (missing.fields.length) return setError(`Still to fill in: ${missing.fields.map((f) => f.label).join(", ")}.`);
    }
    setBusy(true);
    const problem = await onSave({ ...doc, values, signed }, finish);
    setBusy(false);
    if (problem) setError(problem);
  };

  const control = (f: ScanField) => {
    const id = `pw-${f.id}`, value = values[f.id] ?? "";
    switch (f.type) {
      case "multiline": return <textarea id={id} rows={3} className={textareaClass} value={value} onChange={(e) => set(f.id, e.target.value.slice(0, 4000))} />;
      case "choice": return (
        <NativeSelect id={id} value={value} onChange={(e) => set(f.id, e.target.value)}>
          <option value="">Choose one</option>
          {f.options.map((o) => <option key={o}>{o}</option>)}
        </NativeSelect>
      );
      case "checkbox": return <input id={id} type="checkbox" className="size-4 accent-primary" checked={value === "true"} onChange={(e) => set(f.id, e.target.checked ? "true" : "")} />;
      case "signature":
      case "initials": return (
        <SignaturePad
          label={f.label}
          value={value}
          signedBy={signed[f.id]?.name ?? ""}
          onSign={(image, name) => { set(f.id, image); setSigned((s) => ({ ...s, [f.id]: { name, at: new Date().toISOString() } })); }}
          onClear={() => { set(f.id, ""); setSigned((s) => Object.fromEntries(Object.entries(s).filter(([k]) => k !== f.id))); }}
        />
      );
      case "table": return (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr>{f.columns.map((c, i) => <th key={i} className="px-1 text-left text-xs font-medium">{c}</th>)}</tr></thead>
            <tbody>
              {Array.from({ length: f.rows }, (_, r) => (
                <tr key={r}>{f.columns.map((c, i) => (
                  <td key={i} className="p-0.5"><Input aria-label={`${f.label}, row ${r + 1}, ${c}`} className="min-w-24" value={values[cellKey(f.id, r, i)] ?? ""} onChange={(e) => set(cellKey(f.id, r, i), e.target.value.slice(0, 200))} /></td>
                ))}</tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      default: return <Input id={id} type={f.type === "date" ? "date" : "text"} value={value} autoComplete="off" onChange={(e) => set(f.id, e.target.value.slice(0, 500))} />;
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent variant="details" className="p-5 sm:max-w-6xl lg:right-auto lg:left-1/2 lg:w-[min(1100px,calc(100vw-3rem))] lg:-translate-x-1/2">
        <DialogTitle>{doc.name}</DialogTitle>
        <DialogDescription className="mt-1">Fill in the fields. Your answers appear on your own form as you type.</DialogDescription>
        <div className="mt-4 grid gap-5 lg:grid-cols-2">
          <form className="space-y-3" noValidate onSubmit={(e) => { e.preventDefault(); void submit(true); }}>
            {groupsUsed(doc.fields).map((g) => (
              <div key={g} className="space-y-1">
                <Label htmlFor={`from-${g}`}>Fill from {AUTOFILL_GROUPS[g].label.toLowerCase()}</Label>
                <NativeSelect id={`from-${g}`} defaultValue="" onChange={(e) => {
                  const record = records[g].find((r) => r.id === e.target.value);
                  if (record) setValues((v) => ({ ...v, ...autofillValues(doc.fields, g, record as unknown as Record<string, unknown>) }));
                }}>
                  <option value="">Choose {AUTOFILL_GROUPS[g].label.toLowerCase()}</option>
                  {records[g].map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </NativeSelect>
              </div>
            ))}
            {doc.fields.map((f) => f.type === "checkbox" ? (
              <label key={f.id} className="flex items-center gap-2 text-sm font-medium">{control(f)} {f.label}{f.required && " *"}</label>
            ) : (
              <div key={f.id} className="space-y-1">
                {f.type === "table" || f.type === "signature" || f.type === "initials"
                  ? <p className="text-sm font-medium">{f.label}{f.required && " *"}</p>
                  : <Label htmlFor={`pw-${f.id}`}>{f.label}{f.required && " *"}</Label>}
                {control(f)}
              </div>
            ))}
            {doc.fields.some((f) => f.type === "signature") && <p className="text-xs text-muted-foreground">AdFlo records who signed and when. It does not decide whether a signature is legally enough for a particular document.</p>}
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="outline" disabled={busy} onClick={() => void submit(false)}>Save and finish later</Button>
              <Button type="submit" disabled={busy || !pages}>{busy ? "Saving…" : "Complete"}</Button>
            </div>
          </form>
          <div className="space-y-3" aria-label="Preview">
            {!pages && !error && <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" aria-hidden /> Opening your form…</p>}
            {pages?.map((p, i) => (
              <div key={i} className="relative overflow-hidden rounded-lg border bg-white text-[#0d1240] [container-type:inline-size]">
                <img src={p.url} alt={`Page ${i + 1} of ${doc.name}`} className="block w-full" />
                <div className="text-[1.65cqw] leading-none">{doc.fields.filter((f) => f.page === i).map((f) => <Overlay key={f.id} f={f} values={values} />)}</div>
              </div>
            ))}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
