"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { BulkBar, useSelection } from "@/components/ui/bulk-bar";
import { readParam, useUrlFilters } from "@/lib/url-filters";
import { useRecordsLoading, useRecordsState } from "@/lib/records/storage";
import { PreviewNote } from "@/components/ui/preview-note";
import { useMemo, useState } from "react";
import { CheckCircle2, FileInput, Inbox, Plus, Search, Send } from "lucide-react";
import { useAudit } from "@/components/audit/use-audit";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { SummaryTile } from "@/components/modules/summary-tile";
import { useToday } from "@/components/modules/use-today";
import { formatDayLong } from "@/lib/dates";
import { createSubmission, generateDocument, markDone, submissionsToCsv, summarize } from "@/lib/forms/logic";
import { docBusiness } from "@/lib/forms/doc-business";
import { printDoc } from "@/lib/forms/doc-html";
import { blankFormDocument, formDocument } from "@/lib/forms/doc-model";
import { docToPdf } from "@/lib/forms/doc-pdf";
import { renameInTemplate } from "@/lib/forms/layout";
import { PAPERWORK, type Paperwork } from "@/lib/forms/paperwork";
import { industryForms } from "@/lib/setup/industries";
import { addContactLink, personFromSubmission, prefillFromPerson, type Person } from "@/lib/bridge";
import { starterForms } from "@/lib/forms/starter-forms";
import { e2eSeed } from "@/lib/e2e-seed";
import type { FormTemplate, Submission } from "@/lib/forms/types";
import { useSetupConfig } from "@/lib/setup/storage";
import { installedForms } from "@/lib/setup/templates";
import type { FormBuilderValues } from "@/lib/forms/validation";
import { AddResponsesDialog } from "./add-responses-dialog";
import { FillFormDialog } from "./fill-form-dialog";
import { FormBuilderDialog } from "./form-builder-dialog";
import { FormCard, type FormActions } from "./form-card";
import { SendFormDialog } from "./send-form-dialog";
import { PaperworkSection } from "@/components/paperwork/paperwork-section";
import { Packets } from "./packets";
import { SIGNED_FOLDER, Signatures } from "./signatures";
import { downloadXlsxFromCsv } from "@/components/import/csv-source";
import { useAutoSaveToDocuments, useSaveToDocuments } from "@/components/save-to-documents";
import { useSendDocument } from "@/components/send-document";
import { DocumentReadyDialog } from "./document-ready-dialog";
import { PaperworkDialog } from "./paperwork-dialog";
import { RecordBreadcrumb } from "@/components/records/record-layout";

const rid = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "form";
const fileName = (f: FormTemplate, s: Submission, ext: string) => `${slug(f.name)}-${slug(s.submittedBy)}-${s.submittedOn}.${ext}`;

function download(text: string | Uint8Array, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([text as BlobPart], { type: typeof text === "string" ? `${type};charset=utf-8` : type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Forms & Paperwork. Forms and submissions live in this component's state (starting empty)
 * until the database is connected, so nothing here is saved between visits and no notifications are sent.
 */
export function FormsPage({ preview, initialQuery = "", initialFill, startScan }: { preview?: string; startScan?: boolean; initialQuery?: string; initialFill?: { formId: string; person: Partial<Person> } }) {
  const today = useToday();
  const audit = useAudit();
  const saveToDocuments = useSaveToDocuments("Forms", "/app/forms");
  const autoSave = useAutoSaveToDocuments("Forms", "/app/forms");
  const saveSigned = useSaveToDocuments("Forms", "/app/forms", SIGNED_FOLDER);
  const autoSaveSigned = useAutoSaveToDocuments("Forms", "/app/forms", SIGNED_FOLDER);
  const { send: sendFile, dialog: sendDialog } = useSendDocument("Forms", "/app/forms");
  // Saved like the other services (in this browser, or the workspace database once signed in), so a deleted form stays deleted.
  const loading = useRecordsLoading();
  const [editedForms, setEditedForms] = useRecordsState<FormTemplate>("forms");
  const [editedSubs, setEditedSubs] = useRecordsState<Submission>("submissions");
  const [sort, setSort] = useState<"name" | "responses" | "new">(() => readParam<"name" | "responses" | "new">("sort", "name", ["name", "responses", "new"]));
  const [query, setQuery] = useState(() => initialQuery || readParam("q", ""));
  useUrlFilters({ q: query, sort }, { sort: "name" });
  const [builderFor, setBuilderFor] = useState<FormTemplate | "new" | null>(null);
  // A link from a contact opens its form straight away, with the contact's details in.
  const fromLink = initialFill ? [...starterForms(), ...PAPERWORK.map((p) => p.form)].find((f) => f.id === initialFill.formId) ?? null : null;
  const [filling, setFilling] = useState<FormTemplate | null>(fromLink);
  const [choosing, setChoosing] = useState(false);
  const [ready, setReady] = useState<{ form: FormTemplate; sub: Submission } | null>(null);
  const [sending, setSending] = useState<FormTemplate | null>(null);
  const [justCreated, setJustCreated] = useState<string | null>(null); // the form whose Send dialog opened straight after it was made
  const [adding, setAdding] = useState<FormTemplate | null>(null);
  const [deleting, setDeleting] = useState<FormTemplate | null>(null);
  const sel = useSelection();
  const [bulkDelete, setBulkDelete] = useState(false);
  const [notice, setNotice] = useState("");

  const setup = useSetupConfig();
  // Forms installed by Settings (only once setup is finished) sit alongside your own records.
  const forms = useMemo(() => {
    if (editedForms) return editedForms;
    const own = [...starterForms(), ...installedForms(setup?.completedOn ? setup.templates : [])];
    const base = [...own, ...industryForms(setup).filter((f) => !own.some((o) => o.name.toLowerCase() === f.name.toLowerCase()))];
    return fromLink && !base.some((f) => f.id === fromLink.id) ? [...base, fromLink] : base;
  }, [editedForms, setup, fromLink]);
  const subs = useMemo(() => editedSubs ?? e2eSeed<Submission>("submissions") ?? [], [editedSubs]);

  if (!today || loading) {
    return (
      <div className="space-y-4" aria-busy="true">
        <Skeleton className="h-10 w-64" />
        <div className="grid gap-3 sm:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div>
        <Skeleton className="h-40" />
      </div>
    );
  }

  const saveAndTell = async (title: string, pdf: Uint8Array, name: string) => setNotice((await saveToDocuments(title, pdf, name)).message);

  const actions: FormActions = {
    onSend: (f) => setSending(f),
    onFill: (f) => setFilling(f),
    onBlank: (f) => download(docToPdf(blankFormDocument(f, docBusiness())), `${slug(f.name)}-blank.pdf`, "application/pdf"),
    onAddResponses: (f) => setAdding(f),
    onEdit: (f) => setBuilderFor(f),
    onDelete: (f) => setDeleting(f),
    onMarkDone: (_f, s, done) => {
      setEditedSubs(subs.map((x) => (x.id === s.id ? markDone(x, done) : x)));
      audit(done ? "marked done a response to" : "reopened a response to", _f.name, "Forms", "/app/forms");
      setNotice(`Response by ${s.submittedBy} ${done ? "marked done" : "reopened"}.`);
    },
    onDocument: (f, s) => download(generateDocument(f, s, docBusiness()), fileName(f, s, "txt"), "text/plain"),
    onSave: (f, s) => void saveAndTell(`${f.name}, ${s.submittedBy}`, docToPdf(formDocument(f, s, docBusiness())), fileName(f, s, "pdf")),
    onSendResponse: (f, s) => sendFile({ title: `${f.name}, ${s.submittedBy}`, fileName: fileName(f, s, "pdf"), data: docToPdf(formDocument(f, s, docBusiness())) }),
    onPdf: (f, s) => { const pdf = docToPdf(formDocument(f, s, docBusiness())); autoSave(`${f.name}, ${s.submittedBy}`, pdf, fileName(f, s, "pdf")); download(pdf, fileName(f, s, "pdf"), "application/pdf"); },
    onPrint: (f, s) => printDoc(formDocument(f, s, docBusiness())),
    onExport: (f, list) => download(submissionsToCsv(f, list), `${slug(f.name)}-submissions-${today}.csv`, "text/csv"),
    onExportXlsx: (f, list) => void downloadXlsxFromCsv(submissionsToCsv(f, list), `${slug(f.name)}-submissions-${today}.xlsx`),
    onDeleteSubmission: (_f, s) => {
      audit("deleted a response to", _f.name, "Forms", "/app/forms");
      setEditedSubs(subs.filter((x) => x.id !== s.id));
      setNotice(`Response by ${s.submittedBy} deleted.`);
    },
  };

  const saveForm = (v: FormBuilderValues) => {
    const fields = v.fields.map((f) => ({ ...f, type: f.type as FormTemplate["fields"][number]["type"] }));
    const old = builderFor && builderFor !== "new" ? builderFor.fields : fields;
    const next = { name: v.name, description: v.description, fields, documentTemplate: renameInTemplate(v.documentTemplate, old, fields) };
    if (builderFor && builderFor !== "new") {
      const id = builderFor.id;
      setEditedForms(forms.map((f) => (f.id === id ? { ...f, ...next } : f)));
      audit("edited the form", v.name, "Forms", "/app/forms");
      setNotice(`${v.name} updated.`);
    } else {
      const created: FormTemplate = { ...next, id: rid("form"), sentCount: 0 };
      setEditedForms([...forms, created]);
      audit("created the form", v.name, "Forms", "/app/forms");
      setNotice(`${v.name} created.`);
      setJustCreated(created.id);
      setSending(created); // a new form is made to be sent, so offer that straight away
    }
  };

  const summary = summarize(forms, subs);
  const q = query.trim().toLowerCase();
  const responseText = (id: string) => subs.filter((x) => x.formId === id).map((x) => `${x.submittedBy} ${Object.values(x.values).join(" ")}`).join(" ").toLowerCase();
  const countFor = (id: string, status?: string) => subs.filter((x) => x.formId === id && (!status || x.status === status)).length;
  const visible = forms
    .filter((f) => !q || [f.name, f.description].some((x) => x.toLowerCase().includes(q)) || responseText(f.id).includes(q))
    .sort((a, b) => sort === "responses" ? countFor(b.id) - countFor(a.id) || a.name.localeCompare(b.name)
      : sort === "new" ? countFor(b.id, "new") - countFor(a.id, "new") || a.name.localeCompare(b.name)
      : a.name.localeCompare(b.name));

  return (
    <div className="space-y-5">
      <RecordBreadcrumb items={[{ label: "Dashboard", href: "/app/overview" }, { label: "Forms & Paperwork" }]} />
      <div className="flex flex-wrap items-end justify-between gap-3 border-b pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Forms &amp; Paperwork</h1>
          <p className="text-sm text-muted-foreground">Build the forms you need, send them to anyone and collect the answers.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setChoosing(true)}><Plus /> New form</Button>
        </div>
      </div>

      {preview && (
        <PreviewNote>{preview}</PreviewNote>
      )}
      <p role="status" aria-live="polite" className={notice ? "text-sm text-muted-foreground" : "sr-only"}>{notice}</p>

      <section aria-label="Summary" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryTile icon={FileInput} label="Forms" value={summary.forms} tone="text-primary" />
        <SummaryTile icon={Send} label="Times sent" value={summary.sent} tone="text-sky-600" />
        <SummaryTile icon={Inbox} label="Responses" value={summary.responses} tone="text-emerald-600" />
        <SummaryTile icon={CheckCircle2} label="New responses" value={summary.unread} tone="text-amber-600" />
      </section>

      <section aria-label="Forms" className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search forms and the responses people sent" aria-label="Search forms" className="pl-9" />
          </div>
          <div className="sm:w-48">
            <Select value={sort} onValueChange={(v) => setSort(v as "name" | "responses" | "new")}>
              <SelectTrigger aria-label="Sort forms"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="name">Sort: name</SelectItem>
                <SelectItem value="responses">Most responses</SelectItem>
                <SelectItem value="new">Most new responses</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        {visible.length === 0 ? (
          <div className="rounded-2xl border border-dashed bg-card/60 p-10 text-center text-sm text-muted-foreground">
            {forms.length === 0 ? "No forms yet. Create your first one." : "No forms match your search."}
          </div>
        ) : (
          <>
          <BulkBar count={sel.size} total={visible.length} onSelectAll={() => sel.set(visible.map((f) => f.id))} onClear={sel.clear}>
            <Button size="sm" variant="outline" onClick={() => { setEditedSubs(subs.map((x) => (sel.has(x.formId) && x.status === "new" ? markDone(x, true) : x))); audit("marked done the responses to", `${sel.size} forms`, "Forms", "/app/forms"); setNotice("Responses on the selected forms marked done."); sel.clear(); }}>Mark responses done</Button>
            <Button size="sm" variant="destructive" onClick={() => setBulkDelete(true)}>Delete</Button>
          </BulkBar>
          <h2 className="sr-only">Your forms</h2>
          <ul className="space-y-3">
            {visible.map((f) => <FormCard key={f.id} form={f} submissions={subs.filter((s) => s.formId === f.id)} actions={actions} selected={sel.has(f.id)} onSelect={() => sel.toggle(f.id)} />)}
          </ul>
          </>
        )}
      </section>

      <PaperworkSection startScan={startScan} />

      <Packets
        today={today}
        onSave={(t, pdf, n) => void saveAndTell(t, pdf, n)}
        onAutoSave={autoSave}
        onFillForm={(formId) => {
          const form = forms.find((x) => x.id === formId) ?? PAPERWORK.find((p) => p.form.id === formId)?.form;
          if (!form) return;
          if (!forms.some((x) => x.id === form.id)) setEditedForms([...forms, form]);
          setFilling(form);
        }}
      />

      <Signatures
        today={today}
        onSave={async (t, pdf, n) => setNotice((await saveSigned(t, pdf, n)).message)}
        onAutoSave={autoSaveSigned}
        by="You"
        submissions={subs.flatMap((s) => {
          const f = forms.find((x) => x.id === s.formId);
          return f ? [{ id: s.id, label: `${f.name}, ${s.submittedBy}, ${formatDayLong(s.submittedOn)}`, text: generateDocument(f, s, docBusiness()) }] : [];
        })}
      />

      <PaperworkDialog
        open={choosing}
        onOpenChange={setChoosing}
        onBlank={() => { setChoosing(false); setBuilderFor("new"); }}
        onPick={(p: Paperwork) => {
          setChoosing(false);
          // The form joins your list the first time you use it, so repeating paperwork stays one click away.
          if (!forms.some((x) => x.id === p.form.id)) setEditedForms([...forms, p.form]);
          setFilling(p.form);
        }}
      />

      <DocumentReadyDialog
        key={`ready-${ready?.sub.id ?? "none"}`}
        open={ready !== null}
        title={ready?.form.name ?? ""}
        contact={ready ? (() => { const p = personFromSubmission(ready.form, ready.sub.values, ready.sub.submittedBy); return p ? { name: p.name, href: addContactLink(p) } : null; })() : null}
        onOpenChange={(o) => !o && setReady(null)}
        onSave={() => (ready ? saveToDocuments(ready.form.name, docToPdf(formDocument(ready.form, ready.sub, docBusiness())), fileName(ready.form, ready.sub, "pdf")) : Promise.resolve({ ok: false, message: "Nothing to save." }))}
        onSend={() => ready && sendFile({ title: ready.form.name, fileName: fileName(ready.form, ready.sub, "pdf"), data: docToPdf(formDocument(ready.form, ready.sub, docBusiness())) })}
        onPrint={() => ready && printDoc(formDocument(ready.form, ready.sub, docBusiness()))}
        onPdf={() => { if (!ready) return; const pdf = docToPdf(formDocument(ready.form, ready.sub, docBusiness())); autoSave(ready.form.name, pdf, fileName(ready.form, ready.sub, "pdf")); download(pdf, fileName(ready.form, ready.sub, "pdf"), "application/pdf"); }}
        onText={() => ready && download(generateDocument(ready.form, ready.sub, docBusiness()), fileName(ready.form, ready.sub, "txt"), "text/plain")}
      />

      {sendDialog}
      <FormBuilderDialog
        open={builderFor !== null}
        form={builderFor && builderFor !== "new" ? builderFor : undefined}
        onOpenChange={(o) => !o && setBuilderFor(null)}
        onSave={saveForm}
      />

      <FillFormDialog
        key={filling?.id ?? "none"}
        open={filling !== null}
        form={filling}
        initialValues={filling && initialFill && filling.id === initialFill.formId ? prefillFromPerson(filling, initialFill.person) : undefined}
        initialBy={filling && initialFill && filling.id === initialFill.formId ? initialFill.person.name : undefined}
        onOpenChange={(o) => !o && setFilling(null)}
        onSubmit={(values, by) => {
          if (!filling) return;
          const s = createSubmission(filling, values, by, today, rid("s"));
          setEditedSubs([...subs, s]);
          setReady({ form: filling, sub: s });
          audit("filled in", filling.name, "Forms", "/app/forms");
          setNotice("Response added.");
        }}
      />

      <SendFormDialog
        form={sending}
        justCreated={sending !== null && sending.id === justCreated}
        onOpenChange={(o) => { if (!o) { setSending(null); setJustCreated(null); } }}
        onSent={(f, count) => {
          setEditedForms(forms.map((x) => (x.id === f.id ? { ...x, sentCount: x.sentCount + count } : x)));
          audit("sent", `${f.name} to ${count} ${count === 1 ? "person" : "people"}`, "Forms", "/app/forms");
          setNotice(`${f.name} sent.`);
        }}
      />

      <AddResponsesDialog
        form={adding}
        onOpenChange={(o) => !o && setAdding(null)}
        onAdd={(f, responses) => {
          const have = new Set(subs.filter((x) => x.formId === f.id).map((x) => JSON.stringify([x.submittedBy, x.values])));
          const fresh = responses
            .map((r) => createSubmission(f, r.values, r.submittedBy, today, rid("s")))
            .filter((s) => !have.has(JSON.stringify([s.submittedBy, s.values])));
          if (fresh.length > 0) {
            setEditedSubs([...subs, ...fresh]);
            setNotice(`Added ${fresh.length} response${fresh.length === 1 ? "" : "s"} to ${f.name}.`);
          }
          return fresh.length;
        }}
      />

      <ConfirmDialog
        open={bulkDelete} title={`Delete ${sel.size} form${sel.size === 1 ? "" : "s"}?`} confirmLabel="Delete"
        description="They and all of their responses will be removed."
        onCancel={() => setBulkDelete(false)}
        onConfirm={() => { setEditedForms(forms.filter((f) => !sel.has(f.id))); setEditedSubs(subs.filter((x) => !sel.has(x.formId))); audit("deleted", `${sel.size} forms`, "Forms", "/app/forms"); setNotice(`${sel.size} forms deleted.`); sel.clear(); setBulkDelete(false); }}
      />
      <ConfirmDialog open={!!deleting} title="Delete form?" description={<>{deleting?.name} and all of its responses will be removed.</>} confirmLabel="Delete" onCancel={() => setDeleting(null)} onConfirm={() => {
                if (deleting) {
                  setEditedForms(forms.filter((f) => f.id !== deleting.id));
                  setEditedSubs(subs.filter((s) => s.formId !== deleting.id));
                  audit("deleted the form", deleting.name, "Forms", "/app/forms");
                  setNotice(`${deleting.name} deleted.`);
                }
                setDeleting(null);
              }} />
    </div>
  );
}
