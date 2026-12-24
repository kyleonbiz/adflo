"use client";

import { BulkBar, useSelection } from "@/components/ui/bulk-bar";
import { vendorSummaryText } from "@/lib/vendors/summary";
import { useSendDocument } from "@/components/send-document";
import { safeFileBase } from "@/lib/dms/backfill";
import { useBackfillToEFiles, useFileAttachmentInEFiles, useSaveToDocuments } from "@/components/save-to-documents";
import { textToPdf } from "@/lib/forms/pdf";
import { printText } from "@/lib/forms/print";
import { PreviewNote } from "@/components/ui/preview-note";
import { useEffect, useMemo, useRef, useState } from "react";
import { downloadText, downloadXlsxFromCsv } from "@/components/import/csv-source";
import { AlertTriangle, BellRing, CheckCircle2, Copy, Download, FileInput, FileSpreadsheet, FileWarning, Merge, Plus, Printer, Save, Search, Send, Store, X } from "lucide-react";
import { useAudit } from "@/components/audit/use-audit";
import { useCurrentUserName } from "@/components/current-user";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ActionsMenu } from "@/components/ui/split-button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/modules/empty-state";
import { SummaryTile } from "@/components/modules/summary-tile";
import { replaceSearchSoon } from "@/lib/url-filters";
import { useToday } from "@/components/modules/use-today";
import {
  activate, defaultRequirements, documentCategory, duplicatePairs, fileProblem, hasDocumentIssues, mergeVendors, needsAttention, pairKey,
  setActive, summarize, vendorsToCsv,
} from "@/lib/vendors/logic";
import { e2eSeed } from "@/lib/e2e-seed";
import { VENDOR_CATEGORIES, type Vendor, type VendorCategory, type VendorStatus } from "@/lib/vendors/types";
import type { VendorFormValues } from "@/lib/vendors/validation";
import { addNote, dueFollowUps, logReminder, mailtoLink, reminderEmail } from "@/lib/vendors/follow-up";
import { readLicenseFile } from "@/lib/licenses/upload";
import { formatDayLong } from "@/lib/dates";
import { industryVendorDocs } from "@/lib/setup/industries";
import { useSetupConfig } from "@/lib/setup/storage";
import { ContactsTabs } from "@/components/contacts/contacts-tabs";
import { SEVERITY_BADGE, STATUS_LABEL } from "./status";
import { VendorCard, type VendorActions } from "./vendor-card";
import { VendorFormDialog, type VendorDraft } from "./vendor-form-dialog";
import { useRecordsLoading, useRecordsState } from "@/lib/records/storage";
import { RecordBreadcrumb } from "@/components/records/record-layout";

type SortKey = "name" | "status" | "newest";
const STATUS_ORDER: VendorStatus[] = ["onboarding", "active", "inactive"];
const SORT_LABEL: Record<SortKey, string> = { name: "Name", status: "Status", newest: "Newest first" };

const SORTS: SortKey[] = ["name", "status", "newest"];

/** Filters live in the address bar so a filtered list can be bookmarked or shared. */
function readFilters(): { q: string; status: "all" | VendorStatus; category: "all" | VendorCategory; sort: SortKey; issues: boolean } {
  const empty = { q: "", status: "all" as const, category: "all" as const, sort: "name" as SortKey, issues: false };
  if (typeof window === "undefined") return empty;
  const p = new URLSearchParams(window.location.search);
  const status = p.get("status");
  const sort = p.get("sort");
  const category = p.get("category");
  return {
    category: category && (VENDOR_CATEGORIES as readonly string[]).includes(category) ? (category as VendorCategory) : "all",
    q: p.get("q") ?? "",
    status: status && STATUS_ORDER.includes(status as VendorStatus) ? (status as VendorStatus) : "all",
    sort: sort && SORTS.includes(sort as SortKey) ? (sort as SortKey) : "name",
    issues: p.get("issues") === "1",
  };
}

const rid = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 10)}`;

const downloadCsv = (text: string, name: string) => downloadText(text, name);

/**
 * Vendor administration. Vendors live in this component's state (starting empty) until the
 * database is connected, so nothing here is saved between visits and no notifications are sent.
 */
export function VendorsPage({ preview, startNew, draft, initialQuery = "" }: { preview?: string; startNew?: boolean; draft?: VendorDraft; initialQuery?: string }) {
  const today = useToday();
  const loading = useRecordsLoading(); // saved vendors are still arriving from the database
  const audit = useAudit();
  const saveToDocuments = useSaveToDocuments("Vendors", "/app/vendors");
  const fileInEFiles = useFileAttachmentInEFiles("Vendors", "/app/vendors");
  const backfill = useBackfillToEFiles("Vendors", "/app/vendors");
  const { send: sendFile, dialog: sendDialog } = useSendDocument("Vendors", "/app/vendors");
  const me = useCurrentUserName();
  const [edited, setEdited] = useRecordsState<Vendor>("vendors");
  const [initial] = useState(readFilters);
  const [query, setQuery] = useState(initialQuery || initial.q);
  const [statusFilter, setStatusFilter] = useState<"all" | VendorStatus>(initial.status);
  const [formFor, setFormFor] = useState<Vendor | "new" | null>(startNew ? "new" : null);
  const [deleting, setDeleting] = useState<Vendor | null>(null);
  const sel = useSelection();
  const [bulkDelete, setBulkDelete] = useState(false);
  const [notice, setNotice] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"all" | VendorCategory>(initial.category);
  const [sort, setSort] = useState<SortKey>(initial.sort);
  const [issuesOnly, setIssuesOnly] = useState(initial.issues);
  const [undo, setUndo] = useState<Vendor[] | null>(null);
  const [merging, setMerging] = useState<{ keep: Vendor; drop: Vendor } | null>(null);
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [focus, setFocus] = useState<{ id: string; n: number } | null>(null);

  const seed = useMemo(() => e2eSeed<Vendor>("vendors") ?? [], []);
  const vendors = edited ?? seed;
  const summary = useMemo(() => (today ? summarize(vendors, today) : null), [vendors, today]);
  const attention = useMemo(() => (today ? needsAttention(vendors, today) : []), [vendors, today]);
  const setup = useSetupConfig();
  const latest = useRef(vendors);
  useEffect(() => { latest.current = vendors; }, [vendors]);
  const followUps = useMemo(() => (today ? dueFollowUps(vendors, today) : []), [vendors, today]);
  const allPairs = useMemo(() => duplicatePairs(vendors), [vendors]);
  const pairs = useMemo(() => allPairs.filter((p) => !dismissed.includes(pairKey(p.a, p.b))), [allPairs, dismissed]);

  // Action results stay visible long enough to read (longer when they can be undone), then clear.
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => { setNotice(""); setUndo(null); }, undo ? 12000 : 8000);
    return () => clearTimeout(t);
  }, [notice, undo]);

  useEffect(() => {
    const p = new URLSearchParams();
    if (query.trim()) p.set("q", query.trim());
    if (statusFilter !== "all") p.set("status", statusFilter);
    if (categoryFilter !== "all") p.set("category", categoryFilter);
    if (sort !== "name") p.set("sort", sort);
    if (issuesOnly) p.set("issues", "1");
    return replaceSearchSoon(() => p.toString());
  }, [query, statusFilter, categoryFilter, sort, issuesOnly]);

  if (!today || loading || !summary) {
    return (
      <div className="space-y-4" aria-busy="true">
        <Skeleton className="h-10 w-64" />
        <div className="grid gap-3 sm:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div>
        <Skeleton className="h-40" />
      </div>
    );
  }

  const say = (message: string, undoTo: Vendor[] | null = null) => { setNotice(message); setUndo(undoTo); };
  const dismiss = () => { setNotice(""); setUndo(null); };
  const update = (fn: (all: Vendor[]) => Vendor[]) => setEdited((prev) => fn(prev ?? seed));
  const patch = (id: string, change: (v: Vendor) => Vendor) => update((all) => all.map((v) => (v.id === id ? change(v) : v)));

  const actions: VendorActions = {
    onEdit: (v) => setFormFor(v),
    onDelete: (v) => setDeleting(v),
    onActivate: (v) => { patch(v.id, (x) => activate(x, today)); audit("activated", `the vendor ${v.name}`, "Vendors", "/app/vendors"); say(`${v.name} is now active.`); },
    onActive: (v, active) => { patch(v.id, (x) => setActive(x, active)); say(`${v.name} ${active ? "reactivated" : "deactivated"}.`); },
    onSetDocument: (v, d, dates) => {
      if (dates.receivedOn && dates.expiresOn && dates.expiresOn < dates.receivedOn) {
        say("The expiry date cannot be before the received date.");
        return;
      }
      if (dates.receivedOn && dates.receivedOn > today) {
        say("The received date cannot be in the future.");
        return;
      }
      patch(v.id, (x) => ({ ...x, documents: x.documents.map((y) => (y.id === d.id ? { ...y, ...dates } : y)) }));
    },
    onNote: (v, kind, text) => { patch(v.id, (x) => addNote(x, { id: rid("vn"), on: today, kind, text, by: me })); audit(kind === "reply" ? "logged a reply from" : "added a note on", `the vendor ${v.name}`, "Vendors", "/app/vendors"); say(kind === "reply" ? `Logged: ${v.name} replied.` : "Note added."); },
    onRemind: (v) => {
      const mail = reminderEmail(v, today);
      patch(v.id, (x) => logReminder(x, today, rid("vn"), me));
      audit("sent a reminder to", `the vendor ${v.name}`, "Vendors", "/app/vendors");
      say(`Reminder logged for ${v.name}. Your email app opens with the message ready to send.`);
      const a = document.createElement("a");
      a.href = mailtoLink(mail);
      a.click();
    },
    onAddDocument: (v, type, required) =>
      patch(v.id, (x) => ({ ...x, documents: [...x.documents, { id: rid("vd"), type, required, receivedOn: null, expiresOn: null }] })),
    onRemoveDocument: (v, d) => {
      const before = vendors;
      patch(v.id, (x) => ({ ...x, documents: x.documents.filter((y) => y.id !== d.id) }));
      say(`${d.type} removed from ${v.name}.`, before);
    },
    onAttachFile: (v, d, file) => {
      const problem = fileProblem(file);
      if (problem) { say(problem); return; }
      const url = URL.createObjectURL(file);
      if (d.file) URL.revokeObjectURL(d.file.url);
      patch(v.id, (x) => ({
        ...x,
        documents: x.documents.map((y) => (y.id === d.id ? { ...y, file: { name: file.name, size: file.size, url }, receivedOn: y.receivedOn ?? today } : y)),
      }));
      audit("uploaded", `${file.name} for ${v.name}`, "Vendors", "/app/vendors");
      fileInEFiles(file, `${v.name} - ${d.type}`, documentCategory(d.type));
      say(`${file.name} attached to ${d.type}${d.receivedOn ? "" : ", marked received today"}.`);
      // Photos, scans and PDFs are read for an expiry date, which fills in only when none is set yet.
      if (!d.expiresOn && /\.(pdf|docx|png|jpe?g)$/i.test(file.name)) {
        readLicenseFile(file).then(({ fields }) => {
          const found = fields.expiresOn;
          if (!found) return;
          setEdited(latest.current.map((x) => (x.id === v.id ? { ...x, documents: x.documents.map((y) => (y.id === d.id && !y.expiresOn ? { ...y, expiresOn: found } : y)) } : x)));
          say(`Read ${file.name}: expires ${formatDayLong(found)}. Check it against the document.`);
        }).catch(() => { /* reading is a convenience; the file is attached either way */ });
      }
    },
    onClearFile: (v, d) => {
      if (d.file) URL.revokeObjectURL(d.file.url);
      patch(v.id, (x) => ({ ...x, documents: x.documents.map((y) => (y.id === d.id ? { ...y, file: null } : y)) }));
      say(`File removed from ${d.type}. The received date was kept.`);
    },
  };

  const saveForm = (values: VendorFormValues) => {
    if (formFor && formFor !== "new") {
      // A new category brings its standard documents; ones the vendor already has are kept as they are.
      const current = formFor;
      const have = new Set(current.documents.map((d) => d.type));
      const extra = current.category === values.category ? [] : defaultRequirements(values.category)
        .filter((r) => !have.has(r.type))
        .map((r) => ({ id: rid("vd"), type: r.type, required: true, receivedOn: null, expiresOn: null }));
      patch(current.id, (x) => ({ ...x, ...values, documents: [...x.documents, ...extra] }));
      audit("edited", `the vendor ${values.name}`, "Vendors", "/app/vendors");
      say(extra.length > 0 ? `${values.name} updated. ${extra.length} required document${extra.length === 1 ? "" : "s"} added for ${values.category}.` : `${values.name} updated.`);
      return;
    }
    const extras = industryVendorDocs(setup).filter((t) => !defaultRequirements(values.category).some((r) => r.type.toLowerCase() === t.toLowerCase()));
    const documents = [...defaultRequirements(values.category).map((r) => r.type), ...extras].map((type) => ({
      id: rid("vd"), type, required: true, receivedOn: null, expiresOn: null,
    }));
    update((all) => [...all, {
      ...values, id: rid("v"), status: "onboarding", createdOn: today, documents,
    }]);
    audit("added", `the vendor ${values.name}`, "Vendors", "/app/vendors");
    say(`${values.name} added. Collect its ${documents.length} required documents, then activate it.`);
  };

  const q = query.trim().toLowerCase();
  const filtered = statusFilter !== "all" || categoryFilter !== "all" || issuesOnly || q !== "";
  const clearFilters = () => { setQuery(""); setStatusFilter("all"); setCategoryFilter("all"); setIssuesOnly(false); };
  const showVendor = (id: string) => {
    // The card might be filtered out; clear filters so it can be found, then open its documents.
    clearFilters();
    setFocus((f) => ({ id, n: (f?.n ?? 0) + 1 }));
  };
  const visible = vendors
    .filter((v) => statusFilter === "all" || v.status === statusFilter)
    .filter((v) => categoryFilter === "all" || v.category === categoryFilter)
    .filter((v) => !issuesOnly || hasDocumentIssues(v, today))
    .filter((v) => !q || [v.name, v.contactName, v.email, v.category].some((f) => f.toLowerCase().includes(q)))
    .sort((a, b) =>
      sort === "status" ? STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) || a.name.localeCompare(b.name)
      : sort === "newest" ? b.createdOn.localeCompare(a.createdOn) || a.name.localeCompare(b.name)
      : a.name.localeCompare(b.name));

  return (
    <div className="space-y-5">
      <ContactsTabs current="vendors" />
      <RecordBreadcrumb items={[{ label: "Dashboard", href: "/app/overview" }, { label: "Vendors" }]} />
      <div className="flex flex-wrap items-end justify-between gap-3 border-b pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Vendors</h1>
          <p className="text-sm text-muted-foreground">Onboard suppliers, collect their documents and catch expiries and duplicates.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ActionsMenu actions={[
            { label: "Save summary", icon: <Save />, disabled: vendors.length === 0, onSelect: async () => say((await saveToDocuments("Vendor compliance summary", textToPdf(vendorSummaryText(vendors, today)), `vendor-compliance-summary-${today}.pdf`)).message) },
            { label: "Send summary", icon: <Send />, disabled: vendors.length === 0, onSelect: () => sendFile({ title: "Vendor compliance summary", fileName: `vendor-compliance-summary-${today}.pdf`, data: textToPdf(vendorSummaryText(vendors, today)) }) },
            { label: "Print summary", icon: <Printer />, disabled: vendors.length === 0, onSelect: () => printText("Vendor compliance summary", vendorSummaryText(vendors, today)) },
            { label: "File documents in E-Files", icon: <FileInput />, disabled: vendors.every((v) => v.documents.every((d) => !d.file)), onSelect: async () => say(await backfill(
              vendors.flatMap((v) => v.documents.filter((d) => d.file).map((d) => ({
                name: `${v.name} - ${d.type}`, category: documentCategory(d.type),
                // The attached copy lives only in the browser that attached it, so one from an earlier visit is gone.
                file: async () => { try { const blob = await (await fetch(d.file!.url)).blob(); return new File([blob], `${safeFileBase(`${v.name} - ${d.type}`, "Vendor document")}${d.file!.name.match(/\.[A-Za-z0-9]{1,5}$/)?.[0] ?? ""}`, { type: blob.type }); } catch { return null; } },
              }))), "vendor documents")) },
            { label: "Export CSV", icon: <Download />, disabled: visible.length === 0, onSelect: () => downloadCsv(vendorsToCsv(visible, today), `vendors-${today}.csv`) },
            { label: "Export Excel / Sheets", icon: <FileSpreadsheet />, disabled: visible.length === 0, onSelect: () => void downloadXlsxFromCsv(vendorsToCsv(visible, today), `vendors-${today}.xlsx`) },
          ]} />
          {sendDialog}
          <Button onClick={() => setFormFor("new")}><Plus /> Add vendor</Button>
        </div>
      </div>

      {preview && (
        <PreviewNote>{preview}</PreviewNote>
      )}
      <div role="status" aria-live="polite" className={notice ? "sticky top-2 z-20 flex items-start justify-between gap-3 rounded-xl border bg-card px-4 py-2.5 text-sm shadow-float" : "sr-only"}>
        <span>{notice}</span>
        {notice && undo && (
          <button type="button" onClick={() => { setEdited(undo); say("Undone."); }} className="ml-auto shrink-0 rounded py-2 -my-2 font-medium text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            Undo
          </button>
        )}
        {notice && (
          <button type="button" aria-label="Dismiss message" onClick={dismiss} className="shrink-0 rounded text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <X className="size-4" aria-hidden />
          </button>
        )}
      </div>

      <section aria-label="Summary" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryTile icon={Store} label="Vendors" value={summary.vendors} tone="text-primary" onClick={clearFilters} />
        <SummaryTile icon={CheckCircle2} label="Onboarding" value={summary.onboarding} tone="text-amber-600" pressed={statusFilter === "onboarding"}
          onClick={() => { setIssuesOnly(false); setStatusFilter("onboarding"); }} />
        <SummaryTile icon={FileWarning} label="Document issues" value={summary.documentIssues} tone="text-red-600" pressed={issuesOnly}
          onClick={() => { setStatusFilter("all"); setIssuesOnly(true); }} />
        <SummaryTile icon={Copy} label="Possible duplicates" value={pairs.length} tone="text-sky-600" href="#vendor-duplicates" />
      </section>

      {followUps.length > 0 && (
        <section aria-labelledby="vendor-followups" className="rounded-2xl border bg-card p-4 shadow-panel" data-testid="followups">
          <h2 id="vendor-followups" className="flex items-center gap-2 text-base font-semibold"><BellRing className="size-4 text-amber-600" aria-hidden /> Follow up today</h2>
          <p className="mt-1 text-sm text-muted-foreground">Vendors who still owe documents. A reminder is due when none has gone out, or the last one is a week old with no reply.</p>
          <ul className="mt-2 divide-y">
            {followUps.map(({ vendor, state, sent, owes }) => (
              <li key={vendor.id} data-testid="followup-row" className="flex flex-wrap items-center gap-2 py-2 text-sm">
                <span className="min-w-0 flex-1">
                  <span className="font-medium">{vendor.name}</span>
                  <span className="text-muted-foreground"> · owes {owes.map((d) => d.type).join(", ")}</span>
                </span>
                {state === "ghosted" ? <Badge variant="danger">No reply after {sent} reminders</Badge> : sent > 0 ? <Badge variant="muted">{sent} sent</Badge> : <Badge variant="muted">Not chased yet</Badge>}
                {vendor.email
                  ? <Button size="sm" variant="outline" aria-label={`Send reminder to ${vendor.name}`} onClick={() => actions.onRemind(vendor)}>Send reminder</Button>
                  : <span className="text-xs text-muted-foreground">No email on file</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid min-w-0 gap-3 lg:grid-cols-2">
        <section aria-labelledby="vendor-attention" className="min-w-0 rounded-2xl border bg-card p-4 shadow-panel">
          <h2 id="vendor-attention" className="flex items-center gap-2 text-base font-semibold"><AlertTriangle className="size-4 text-amber-600" aria-hidden /> Needs attention</h2>
          {attention.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">No expired or expiring documents.</p>
          ) : (
            <ul className="mt-2 divide-y">
              {attention.map(({ vendor, alert, more }) => (
                <li key={vendor.id}>
                  <button
                    type="button"
                    onClick={() => showVendor(vendor.id)}
                    aria-label={`Open ${vendor.name} documents`}
                    className="flex w-full flex-wrap items-center justify-between gap-2 rounded-lg px-1 py-2 text-left text-sm hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className="font-medium">{vendor.name}</span>
                    <span className="flex flex-wrap items-center gap-1.5">
                      <Badge variant={SEVERITY_BADGE[alert.severity]}>{alert.message}</Badge>
                      {more > 0 && <span className="text-xs text-muted-foreground">+{more} more</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section id="vendor-duplicates" aria-labelledby="vendor-duplicates-title" className="min-w-0 scroll-mt-4 rounded-2xl border bg-card p-4 shadow-panel">
          <h2 id="vendor-duplicates-title" className="flex items-center gap-2 text-base font-semibold"><Copy className="size-4 text-sky-600" aria-hidden /> Possible duplicates</h2>
          {pairs.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">No matching vendors found.</p>
          ) : (
            <ul className="mt-2 divide-y">
              {pairs.map((p) => (
                <li key={`${p.a.id}-${p.b.id}`} className="space-y-1.5 py-2 text-sm" data-testid="duplicate-pair">
                  <p><span className="font-medium">{p.a.name}</span> and <span className="font-medium">{p.b.name}</span></p>
                  <p className="text-xs text-muted-foreground">{p.reasons.join(", ")}</p>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" aria-label={`Merge ${p.a.name} and ${p.b.name}`} onClick={() => setMerging({ keep: p.a, drop: p.b })}><Merge /> Merge</Button>
                    <Button size="sm" variant="ghost" aria-label={`${p.a.name} and ${p.b.name} are not duplicates`} onClick={() => { setDismissed((d) => [...d, pairKey(p.a, p.b)]); say("Marked as not a duplicate."); }}>Not a duplicate</Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {allPairs.length > pairs.length && (
            <button type="button" onClick={() => setDismissed([])} className="mt-2 text-xs font-medium text-primary underline-offset-2 hover:underline">
              Show {allPairs.length - pairs.length} dismissed
            </button>
          )}
        </section>
      </div>

      <section aria-labelledby="vendor-list-title" className="space-y-3">
        <h2 id="vendor-list-title" className="sr-only">Vendor list</h2>
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, contact, email or category" aria-label="Search vendors" className="px-9" />
            {query && (
              <button type="button" aria-label="Clear search" onClick={() => setQuery("")} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <X className="size-4" aria-hidden />
              </button>
            )}
          </div>
          <div className="sm:w-44">
            <Select value={sort} onValueChange={(v) => setSort(v as SortKey)}>
              <SelectTrigger aria-label="Sort vendors"><SelectValue /></SelectTrigger>
              <SelectContent>
                {(Object.keys(SORT_LABEL) as SortKey[]).map((k) => <SelectItem key={k} value={k}>Sort: {SORT_LABEL[k]}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="sm:w-56">
            <Select value={categoryFilter} onValueChange={(v) => setCategoryFilter(v as typeof categoryFilter)}>
              <SelectTrigger aria-label="Filter by category"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All categories</SelectItem>
                {VENDOR_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="sm:w-52">
            <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as typeof statusFilter)}>
              <SelectTrigger aria-label="Filter by status"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                {(Object.keys(STATUS_LABEL) as VendorStatus[]).map((s) => <SelectItem key={s} value={s}>{STATUS_LABEL[s]}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>
        {issuesOnly && (
          <p className="text-sm text-muted-foreground">Showing vendors with expiring or expired documents. <button type="button" onClick={() => setIssuesOnly(false)} className="font-medium text-primary underline-offset-2 hover:underline">Show all</button></p>
        )}
        {visible.length === 0 ? (
          vendors.length === 0 ? (
            <EmptyState icon={Store} title="Add your first vendor" description="Keep every supplier's details and paperwork together, and know who still owes you a document." points={["Required documents set by vendor type", "Reminders that get firmer when a vendor goes quiet", "Approval before a vendor is used"]}>
              <Button onClick={() => setFormFor("new")}><Plus /> Add vendor</Button>
            </EmptyState>
          ) : (
            <div className="space-y-3 rounded-2xl border border-dashed bg-card/60 p-10 text-center text-sm text-muted-foreground">
              <p>No vendors match these filters.</p>
              {filtered && <Button variant="outline" onClick={clearFilters}>Clear filters</Button>}
            </div>
          )
        ) : (
          <>
          <BulkBar count={sel.size} total={visible.length} onSelectAll={() => sel.set(visible.map((v) => v.id))} onClear={sel.clear}>
            <Button size="sm" variant="outline" onClick={() => downloadCsv(vendorsToCsv(vendors.filter((v) => sel.has(v.id)), today), `vendors-selected-${today}.csv`)}><Download /> Export</Button>
            <Button size="sm" variant="outline" onClick={() => void downloadXlsxFromCsv(vendorsToCsv(vendors.filter((v) => sel.has(v.id)), today), `vendors-selected-${today}.xlsx`)}><FileSpreadsheet /> Export Excel</Button>
            <Button size="sm" variant="destructive" onClick={() => setBulkDelete(true)}>Delete</Button>
          </BulkBar>
          <ul className="space-y-3">
            {visible.map((v) => <VendorCard key={v.id} vendor={v} today={today} actions={actions} focusKey={focus?.id === v.id ? focus.n : undefined} selected={sel.has(v.id)} onSelect={() => sel.toggle(v.id)} />)}
          </ul>
          </>
        )}
      </section>

      <VendorFormDialog
        open={formFor !== null}
        vendor={formFor && formFor !== "new" ? formFor : undefined}
        draft={draft}
        existing={vendors}
        onOpenChange={(o) => !o && setFormFor(null)}
        onSubmit={saveForm}
      />

      <Dialog open={!!merging} onOpenChange={(o) => !o && setMerging(null)}>
        <DialogContent variant="alert">
          <DialogTitle>Merge vendors</DialogTitle>
          <DialogDescription className="mt-1">
            {merging && <>Keep <strong>{merging.keep.name}</strong> and fold <strong>{merging.drop.name}</strong> into it. Blank details and missing documents are filled in from {merging.drop.name}, which is then removed.</>}
          </DialogDescription>
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={() => setMerging(null)}>Cancel</Button>
            <Button variant="outline" onClick={() => merging && setMerging({ keep: merging.drop, drop: merging.keep })}>Keep {merging?.drop.name} instead</Button>
            <Button
              onClick={() => {
                if (merging) {
                  const { keep, drop } = merging;
                  const before = vendors;
                  update((all) => all.filter((v) => v.id !== drop.id).map((v) => (v.id === keep.id ? mergeVendors(keep, drop) : v)));
                  audit("merged", `${drop.name} into ${keep.name}`, "Vendors", "/app/vendors");
                  say(`${drop.name} merged into ${keep.name}.`, before);
                }
                setMerging(null);
              }}
            >
              Merge
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={bulkDelete} title={`Delete ${sel.size} vendor${sel.size === 1 ? "" : "s"}?`} confirmLabel="Delete"
        description="They and their document records will be removed. You can undo right after."
        onCancel={() => setBulkDelete(false)}
        onConfirm={() => { const before = vendors; const ids = new Set(sel.ids); update((all) => all.filter((v) => !ids.has(v.id))); audit("deleted", `${ids.size} vendors`, "Vendors", "/app/vendors"); say(`${ids.size} vendors deleted.`, before); sel.clear(); setBulkDelete(false); }}
      />
      <ConfirmDialog open={!!deleting} title="Delete vendor?" description={<>{deleting?.name} and its document records will be removed. Deactivate it instead to keep the history.</>} confirmLabel="Delete" onCancel={() => setDeleting(null)} onConfirm={() => {
                if (deleting) {
                  const before = vendors;
                  update((all) => all.filter((v) => v.id !== deleting.id));
                  audit("deleted", `the vendor ${deleting.name}`, "Vendors", "/app/vendors");
                  say(`${deleting.name} deleted.`, before);
                }
                setDeleting(null);
              }} />
    </div>
  );
}
