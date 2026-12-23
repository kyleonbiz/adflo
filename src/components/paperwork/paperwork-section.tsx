"use client";

import { useMemo, useState } from "react";
import { Download, PenLine, Pencil, ScanLine, Send, Trash2 } from "lucide-react";
import { useAudit } from "@/components/audit/use-audit";
import { useIsPreview } from "@/components/save-to-documents";
import { useSendDocument } from "@/components/send-document";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { formatDayLong } from "@/lib/dates";
import { useRecordsState } from "@/lib/records/storage";
import { COMPLETED_FOLDER, loadFile, storeFile } from "@/lib/paperwork/files";
import { STATUS_LABELS, newPaperwork, statusFor } from "@/lib/paperwork/logic";
import { stampPdf } from "@/lib/paperwork/stamp";
import type { PaperworkDoc, PaperworkStatus, ScanTemplate } from "@/lib/paperwork/types";
import { FillDialog, startingValues } from "./fill-dialog";
import { ScanDialog } from "./scan-dialog";

const FILTERS: { value: "all" | PaperworkStatus; label: string }[] = [
  { value: "all", label: "All" }, { value: "draft", label: STATUS_LABELS.draft },
  { value: "awaiting_signature", label: STATUS_LABELS.awaiting_signature }, { value: "completed", label: STATUS_LABELS.completed },
];
const BADGE = { draft: "muted", awaiting_signature: "warning", completed: "success" } as const;
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "form";

function download(bytes: Uint8Array, name: string) {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

/** Scan to Template: the business's own forms as reusable templates, and the paperwork filled in from them. */
export function PaperworkSection({ startScan = false }: { startScan?: boolean }) {
  const preview = useIsPreview();
  const audit = useAudit();
  const { send, dialog } = useSendDocument("Forms", "/app/forms");
  const [savedTemplates, setTemplates] = useRecordsState<ScanTemplate>("scantemplates");
  const [savedDocs, setDocs] = useRecordsState<PaperworkDoc>("paperwork");
  const templates = useMemo(() => savedTemplates ?? [], [savedTemplates]);
  const docs = useMemo(() => savedDocs ?? [], [savedDocs]);
  const [scanning, setScanning] = useState<ScanTemplate | "new" | null>(startScan ? "new" : null);
  const [filling, setFilling] = useState<PaperworkDoc | null>(null);
  const [filter, setFilter] = useState<"all" | PaperworkStatus>("all");
  const [deleting, setDeleting] = useState<{ kind: "template" | "doc"; id: string; name: string } | null>(null);
  const [notice, setNotice] = useState("");
  const note = (what: string, name: string) => audit(what, name, "Forms", "/app/forms");

  const saveDoc = (doc: PaperworkDoc) => setDocs((prev) => ((prev ?? []).some((d) => d.id === doc.id) ? (prev ?? []).map((d) => (d.id === doc.id ? doc : d)) : [doc, ...(prev ?? [])]));

  const onSave = async (doc: PaperworkDoc, finish: boolean): Promise<string | null> => {
    const at = new Date().toISOString();
    const ready = statusFor(doc.fields, doc.values);
    const status: PaperworkStatus = finish ? ready : ready === "awaiting_signature" ? "awaiting_signature" : "draft";
    let next: PaperworkDoc = { ...doc, status, history: [...doc.history, { at, what: status === "completed" ? "Completed" : "Saved" }].slice(-50) };
    if (status === "completed") {
      try {
        const pdf = await stampPdf(await loadFile(doc.background), doc);
        const output = await storeFile(pdf, `${slug(doc.name)}-${at.slice(0, 10)}-${doc.id.slice(-4)}.pdf`, "application/pdf", preview, COMPLETED_FOLDER);
        next = { ...next, output, completedAt: at };
      } catch (e) {
        return `Could not finish: ${e instanceof Error ? e.message : "try again."}`;
      }
    }
    saveDoc(next);
    note(status === "completed" ? "completed" : "saved", doc.name);
    setNotice(status === "completed" ? `${doc.name} completed${preview ? "." : ` and saved to E-Files, ${COMPLETED_FOLDER}.`}` : status === "awaiting_signature" ? `${doc.name} is waiting for a signature.` : `${doc.name} saved to finish later.`);
    setFilling(null);
    return null;
  };

  const withFile = async (doc: PaperworkDoc, apply: (bytes: Uint8Array) => void) => {
    try { apply(await loadFile(doc.output!)); }
    catch (e) { setNotice(e instanceof Error ? e.message : "Could not open that file."); }
  };

  const shown = docs.filter((d) => filter === "all" || d.status === filter);
  const byCategory = [...new Set(templates.map((t) => t.category))].sort();

  return (
    <section aria-labelledby="paperwork-heading" className="space-y-3" data-testid="paperwork">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="paperwork-heading" className="text-base font-semibold">Scan to Template</h2>
          <p className="text-sm text-muted-foreground">Photograph or upload a form you already use, and fill it in here from now on. It keeps its own look.</p>
        </div>
        <Button variant="outline" onClick={() => setScanning("new")}><ScanLine /> Scan a document</Button>
      </div>
      {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}

      {templates.length === 0 ? (
        <p className="rounded-2xl border border-dashed bg-card/60 p-6 text-center text-sm text-muted-foreground">No scanned templates yet.</p>
      ) : byCategory.map((category) => (
        <div key={category} className="space-y-2">
          <h3 className="text-sm font-medium text-muted-foreground">{category}</h3>
          <ul className="space-y-2">
            {templates.filter((t) => t.category === category).map((t) => (
              <li key={t.id} data-testid="scan-template" className="flex flex-wrap items-center gap-2 rounded-2xl border bg-card p-3 shadow-panel">
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{t.name}</span>
                  <span className="text-xs text-muted-foreground">Version {t.version} · {t.fields.length} field{t.fields.length === 1 ? "" : "s"} · {t.pages.length} page{t.pages.length === 1 ? "" : "s"}{t.cleanedScan ? " · cleaned scan" : ""}</span>
                </span>
                <Button size="sm" aria-label={`Fill out ${t.name}`} onClick={() => { const d = newPaperwork(t, `pw-${crypto.randomUUID().slice(0, 12)}`, new Date().toISOString()); setFilling({ ...d, values: startingValues(d) }); }}><PenLine /> Fill out</Button>
                <Button size="sm" variant="outline" aria-label={`Edit ${t.name}`} onClick={() => setScanning(t)}><Pencil /> Edit</Button>
                <Button size="icon-sm" variant="ghost" aria-label={`Delete template ${t.name}`} onClick={() => setDeleting({ kind: "template", id: t.id, name: t.name })}><Trash2 /></Button>
              </li>
            ))}
          </ul>
        </div>
      ))}

      {docs.length > 0 && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">My paperwork</h3>
            <div role="group" aria-label="Show paperwork" className="flex flex-wrap gap-1">
              {FILTERS.map((f) => <Button key={f.value} size="sm" variant={filter === f.value ? "default" : "ghost"} aria-pressed={filter === f.value} onClick={() => setFilter(f.value)}>{f.label}</Button>)}
            </div>
          </div>
          {shown.length === 0 && <p className="text-sm text-muted-foreground">Nothing here.</p>}
          <ul className="space-y-2">
            {shown.map((d) => (
              <li key={d.id} data-testid="paperwork-doc" className="flex flex-wrap items-center gap-2 rounded-2xl border bg-card p-3 shadow-panel">
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2 font-medium">{d.name} <Badge variant={BADGE[d.status]}>{STATUS_LABELS[d.status]}</Badge></span>
                  <span className="text-xs text-muted-foreground">
                    Started {formatDayLong(d.createdOn)} · version {d.templateVersion}
                    {Object.values(d.signed).length > 0 && ` · signed by ${[...new Set(Object.values(d.signed).map((s) => s.name))].join(", ")}`}
                  </span>
                </span>
                {d.status !== "completed" && <Button size="sm" variant="outline" aria-label={`Continue ${d.name}`} onClick={() => setFilling(d)}><PenLine /> Continue</Button>}
                {d.output && (
                  <>
                    <Button size="sm" variant="outline" aria-label={`Download ${d.name}`} onClick={() => void withFile(d, (b) => download(b, d.output!.name))}><Download /> PDF</Button>
                    <Button size="sm" variant="outline" aria-label={`Send ${d.name}`} onClick={() => void withFile(d, (b) => send({ title: d.name, fileName: d.output!.name, data: b }))}><Send /> Send</Button>
                  </>
                )}
                <Button size="icon-sm" variant="ghost" aria-label={`Delete ${d.name}`} onClick={() => setDeleting({ kind: "doc", id: d.id, name: d.name })}><Trash2 /></Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {scanning && (
        <ScanDialog
          open
          template={scanning === "new" ? null : scanning}
          onClose={() => setScanning(null)}
          onSave={(t) => {
            const existing = templates.some((x) => x.id === t.id);
            setTemplates(existing ? templates.map((x) => (x.id === t.id ? t : x)) : [...templates, t]);
            note(existing ? "edited the template" : "approved the template", t.name);
            setNotice(`${t.name} saved as a template.`);
            setScanning(null);
          }}
        />
      )}
      {filling && <FillDialog key={filling.id} doc={filling} onClose={() => setFilling(null)} onSave={onSave} />}
      {dialog}
      <ConfirmDialog
        open={!!deleting}
        title={deleting?.kind === "template" ? "Delete template?" : "Delete paperwork?"}
        confirmLabel="Delete"
        description={deleting?.kind === "template" ? <>{deleting.name} will no longer be offered. Paperwork already made from it stays, and its files stay in E-Files.</> : <>{deleting?.name} will be removed from this list. A finished PDF already filed in E-Files stays there.</>}
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (deleting?.kind === "template") setTemplates(templates.filter((t) => t.id !== deleting.id));
          else if (deleting) setDocs(docs.filter((d) => d.id !== deleting.id));
          if (deleting) { note(deleting.kind === "template" ? "deleted the template" : "deleted", deleting.name); setNotice(`${deleting.name} deleted.`); }
          setDeleting(null);
        }}
      />
    </section>
  );
}
