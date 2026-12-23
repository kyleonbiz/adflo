"use client";

import { BulkBar, useSelection } from "@/components/ui/bulk-bar";
import { parseReminderDays } from "@/lib/reminders/days";
import { licenseSummaryText, licensesToCsv } from "@/lib/licenses/summary";
import { useSendDocument } from "@/components/send-document";
import { safeFileBase } from "@/lib/dms/backfill";
import { useBackfillToEFiles, useIsPreview, useSaveToDocuments } from "@/components/save-to-documents";
import { createHttpApi } from "@/lib/dms/client/http-api";
import { textToPdf } from "@/lib/forms/pdf";
import { printText } from "@/lib/forms/print";
import { readParam, useUrlFilters } from "@/lib/url-filters";
import { PreviewNote } from "@/components/ui/preview-note";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, BellRing, CalendarClock, CalendarPlus, Download, FileSpreadsheet, FileInput, FileText, FileWarning, Hourglass, Plus, Printer, Save, Search, Send, ShieldCheck, Upload } from "lucide-react";
import { useAudit } from "@/components/audit/use-audit";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SplitButton, ActionsMenu } from "@/components/ui/split-button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/modules/empty-state";
import { SummaryTile } from "@/components/modules/summary-tile";
import { useToday } from "@/components/modules/use-today";
import { formatDayLong } from "@/lib/dates";
import { toIcs } from "@/lib/ics";
import { dueLicenseFollowUps, licenseReminderEmail, logLicenseReminder } from "@/lib/licenses/follow-up";
import { downloadText, downloadXlsxFromCsv } from "@/components/import/csv-source";
import { compliance, expiryText, licenseCalendarEvents, renewalSpend, licenseStatus, missingDocuments, needsReview, renewalTasks, renewLicense, summarize, type RenewalInput } from "@/lib/licenses/logic";
import { TemplateDialog } from "./template-dialog";
import { draftTemplate, type LicenseDraft, type LicenseTemplate } from "@/lib/licenses/templates";
import { LICENSE_CATEGORIES, type License, type LicenseStatus, type RenewalStage } from "@/lib/licenses/types";
import type { LicenseFormValues } from "@/lib/licenses/validation";
import { useSetupConfig } from "@/lib/setup/storage";
import { LicenseCard, type LicenseActions } from "./license-card";
import { LicenseRecord } from "./license-record";
import { LICENSE_UPLOAD_ACCEPT } from "@/lib/licenses/upload";
import { LicenseFormDialog } from "./license-form-dialog";
import { RenewDialog } from "./renew-dialog";
import { SEVERITY_BADGE, STAGE_LABEL, STATUS_LABEL } from "./status";
import { useRecordsLoading, useRecordsState, useStoredRecords } from "@/lib/records/storage";
import type { Person } from "@/lib/people/types";
import { licenseRecords } from "@/lib/records/sources";
import { RecordBreadcrumb } from "@/components/records/record-layout";

const newId = () => `lic-${Math.random().toString(36).slice(2, 10)}`;

type Filter = "all" | "attention" | "missing_docs" | "needs_review" | LicenseStatus;
type Sort = "expiry" | "name";
const NOTICE_MS = 8000;

/**
 * Licenses & Renewals. Records live in this component's state (starting empty) until the
 * database is connected, so nothing here is saved between visits.
 */
export function LicensesPage({ preview, initialQuery = "", startNew, draft }: { preview?: string; initialQuery?: string; startNew?: boolean; draft?: LicenseDraft }) {
  const today = useToday();
  const audit = useAudit();
  const saveToDocuments = useSaveToDocuments("Licenses", "/app/licenses");
  const preview_ = useIsPreview();
  const backfill = useBackfillToEFiles("Licenses", "/app/licenses");
  const { send: sendFile, dialog: sendDialog } = useSendDocument("Licenses", "/app/licenses");
  const uploadInput = useRef<HTMLInputElement>(null);
  const loading = useRecordsLoading();
  const [edited, setEdited] = useRecordsState<License>("licenses");
  const people = useStoredRecords<Person>("people");
  const [query, setQuery] = useState(() => initialQuery || readParam("q", ""));
  const [statusFilter, setStatusFilter] = useState<Filter>(() => readParam<Filter>("status", "all"));
  const [sort, setSort] = useState<Sort>(() => readParam<Sort>("sort", "expiry", ["expiry", "name"]));
  const [categoryFilter, setCategoryFilter] = useState<string>(() => readParam<string>("category", "all"));
  useUrlFilters({ q: query, status: statusFilter, sort, category: categoryFilter }, { status: "all", sort: "expiry", category: "all" });
  const [formFor, setFormFor] = useState<License | "new" | null>(startNew ? "new" : null);
  const [deleting, setDeleting] = useState<License | null>(null);
  const [picking, setPicking] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [template, setTemplate] = useState<LicenseTemplate | undefined>(() => (draft ? draftTemplate(draft) : undefined));
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [formSession, setFormSession] = useState(0); // new key per opening, so notes from a previous upload never linger
  const [renewing, setRenewing] = useState<License | null>(null);
  const [focus, setFocus] = useState<{ id: string; token: number }>({ id: "", token: 0 });
  const sel = useSelection();
  const [bulkDelete, setBulkDelete] = useState(false);
  const [bulkDays, setBulkDays] = useState("");
  const [bulkDaysError, setBulkDaysError] = useState("");
  const [notice, setNotice] = useState<{ id: number; text: string; undo?: () => void } | null>(null);

  const setup = useSetupConfig();
  // Starter records installed by Settings (only once setup is finished) sit alongside your own records.
  const licenses = useMemo(() => licenseRecords(edited, today, setup), [edited, today, setup]);

  // The confirmation fades on its own so it never lingers as stale text.
  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), NOTICE_MS);
    return () => window.clearTimeout(t);
  }, [notice]);
  const say = useCallback((text: string, undo?: () => void) => setNotice({ id: Date.now(), text, undo }), []);

  if (!today || loading) {
    return (
      <div className="space-y-4" aria-busy="true">
        <Skeleton className="h-10 w-64" />
        <div className="grid gap-3 sm:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div>
        <Skeleton className="h-40" />
      </div>
    );
  }

  const openForm = (target: License | "new", file: File | null = null, tpl?: LicenseTemplate) => {
    setUploadFile(file);
    setTemplate(tpl);
    setFormSession((n) => n + 1);
    setFormFor(target);
  };
  const patch = (id: string, change: (l: License) => License) => setEdited(licenses.map((l) => (l.id === id ? change(l) : l)));
  /** Applies a change that can be undone from the confirmation. */
  const commit = (next: License[], text: string) => {
    const before = licenses;
    setEdited(next);
    say(text, () => { setEdited(before); setNotice(null); });
  };

  const confirmRenewal = (l: License, input: Required<RenewalInput>) => {
    const renewed = renewLicense(l, today, input);
    commit(licenses.map((x) => (x.id === l.id ? renewed : x)), `${l.name} renewed. New expiry ${formatDayLong(renewed.expiresOn)}.`);
    audit("renewed", `${l.name}`, "Licenses", "/app/licenses");
    setRenewing(null);
  };

  // A license opened from the list is shown as its own record page, in place of the list.
  const openItem = licenses.find((l) => l.id === openId) ?? null;
  const actions: LicenseActions = {
    onOpen: (l) => setOpenId(l.id),
    onEdit: (l) => openForm(l),
    onDelete: (l) => setDeleting(l),
    onRenew: (l) => setRenewing(l),
    onStage: (l, stage: RenewalStage) =>
      commit(licenses.map((x) => (x.id === l.id ? { ...x, stage } : x)), `${l.name}: renewal ${STAGE_LABEL[stage].toLowerCase()}.`),
    onToggleDocument: (l, id) =>
      patch(l.id, (x) => ({ ...x, requiredDocuments: x.requiredDocuments.map((d) => (d.id === id ? { ...d, received: !d.received } : d)) })),
    onAddDocument: (l, label) =>
      patch(l.id, (x) => ({ ...x, requiredDocuments: [...x.requiredDocuments, { id: `${x.id}-d${Math.random().toString(36).slice(2, 8)}`, label, received: false }] })),
    onRemoveDocument: (l, id) =>
      patch(l.id, (x) => ({ ...x, requiredDocuments: x.requiredDocuments.filter((d) => d.id !== id) })),
  };

  /** Files a new license in E-Files: the photo or scan it was read from, or else a one-page PDF of its details, named after the license so the card's E-Files link finds it. */
  const fileInEFiles = (l: License, source: File | null) => {
    if (preview_) return;
    const base = l.name.replace(/[\\/:*?"<>|]+/g, " ").trim() || "License";
    const ext = source?.name.match(/\.[A-Za-z0-9]{1,5}$/)?.[0] ?? "";
    const file = source
      ? new File([source], `${base}${ext}`, { type: source.type })
      : new File([textToPdf(licenseSummaryText([l], today)) as BlobPart], `${base}.pdf`, { type: "application/pdf" });
    void createHttpApi("live").uploadFile({ file, folderId: null, category: "license" })
      .then(() => audit("saved to E-Files", l.name, "Licenses", "/app/licenses"))
      .catch(() => {}); // the license is already saved; filing is a convenience
  };

  const saveForm = (values: LicenseFormValues) => {
    const { documents, reviewed, personId, ...rest } = values;
    const fields = { ...rest, personId: personId || null };
    if (!reviewed) return; // the form already refuses this; never save a license nobody checked
    const category = values.category as License["category"];
    if (formFor && formFor !== "new") {
      patch(formFor.id, (x) => ({ ...x, ...fields, category, verifiedOn: today }));
      audit("edited", `${values.name}`, "Licenses", "/app/licenses");
      say(`${values.name} updated.`);
    } else {
      const id = newId();
      const requiredDocuments = documents.map((label, i) => ({ id: `${id}-d${i}`, label, received: false }));
      const added: License = { ...fields, category, id, stage: "not_started", requiredDocuments, verifiedOn: today };
      setEdited([...licenses, added]);
      fileInEFiles(added, uploadFile);
      audit("added", `${values.name}`, "Licenses", "/app/licenses");
      say(`${values.name} added.`);
    }
  };

  /** Clears the filters, then reveals a license's card (the renewal task list uses this). */
  const reveal = (id: string) => {
    setQuery(""); setStatusFilter("all"); setCategoryFilter("all");
    setFocus((f) => ({ id, token: f.token + 1 }));
  };
  const toggleFilter = (f: Filter) => setStatusFilter((cur) => (cur === f ? "all" : f));

  const summary = summarize(licenses, today);
  const standing = compliance(licenses, today);
  const spend = renewalSpend(licenses, today);
  const tasks = renewalTasks(licenses, today);
  const followUps = dueLicenseFollowUps(licenses, today);
  const chase = (l: License) => {
    const mail = licenseReminderEmail(l, today);
    patch(l.id, (x) => logLicenseReminder(x, today));
    audit("prepared a renewal reminder for", `the ${l.name} license`, "Licenses", "/app/licenses");
    say(`Reminder logged for ${l.name}. Your email app opens with the message ready to send.`);
    const a = document.createElement("a");
    a.href = `mailto:?subject=${encodeURIComponent(mail.subject)}&body=${encodeURIComponent(mail.body)}`;
    a.click();
  };
  const q = query.trim().toLowerCase();
  const matchesFilter = (l: License) => {
    if (statusFilter === "all") return true;
    if (statusFilter === "attention") return licenseStatus(l, today) !== "active";
    if (statusFilter === "missing_docs") return missingDocuments(l) > 0;
    if (statusFilter === "needs_review") return needsReview(l);
    return licenseStatus(l, today) === statusFilter;
  };
  const visible = licenses
    .filter(matchesFilter)
    .filter((l) => categoryFilter === "all" || l.category === categoryFilter)
    .filter((l) => !q || [l.name, l.issuer, l.number, l.holder].some((f) => f.toLowerCase().includes(q)))
    .sort((a, b) => (sort === "name" ? a.name.localeCompare(b.name) : a.expiresOn < b.expiresOn ? -1 : a.expiresOn > b.expiresOn ? 1 : 0));

  return (
    <div className="space-y-5">
      {!openItem && <><RecordBreadcrumb items={[{ label: "Dashboard", href: "/app/overview" }, { label: "Licenses & Renewals" }]} /><div className="flex flex-wrap items-end justify-between gap-3 border-b pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Licenses &amp; Renewals</h1>
          <p className="text-sm text-muted-foreground">Track expiry dates, collect required documents and stay ahead of every renewal.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ActionsMenu actions={[
            { label: "Save summary", icon: <Save />, disabled: licenses.length === 0, onSelect: async () => say((await saveToDocuments("Licenses and renewals summary", textToPdf(licenseSummaryText(licenses, today)), `licenses-and-renewals-summary-${today}.pdf`)).message) },
            { label: "File all in E-Files", icon: <FileInput />, disabled: licenses.length === 0, onSelect: async () => say(await backfill(
              licenses.map((l) => ({ name: l.name, category: "license" as const, file: async () => new File([textToPdf(licenseSummaryText([l], today)) as BlobPart], `${safeFileBase(l.name, "License")}.pdf`, { type: "application/pdf" }) })), "licenses")) },
            { label: "Send summary", icon: <Send />, disabled: licenses.length === 0, onSelect: () => sendFile({ title: "Licenses and renewals summary", fileName: `licenses-and-renewals-summary-${today}.pdf`, data: textToPdf(licenseSummaryText(licenses, today)) }) },
            { label: "Print summary", icon: <Printer />, disabled: licenses.length === 0, onSelect: () => printText("Licenses and renewals summary", licenseSummaryText(licenses, today)) },
            { label: "Add to calendar", icon: <CalendarPlus />, disabled: licenses.length === 0, onSelect: () => downloadText(toIcs(licenseCalendarEvents(licenses, today), today), `renewals-${today}.ics`, "text/calendar") },
          ]} />
          {sendDialog}
          <input
            ref={uploadInput}
            type="file"
            accept={LICENSE_UPLOAD_ACCEPT}
            className="sr-only"
            aria-label="Upload a license file to add"
            tabIndex={-1}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) openForm("new", f);
            }}
          />
          <SplitButton
            onClick={() => openForm("new")}
            menuLabel="More ways to add a license"
            actions={[
              { label: "From a template", icon: <FileText />, onSelect: () => setPicking(true) },
              { label: "From a photo or scan", icon: <Upload />, onSelect: () => uploadInput.current?.click() },
            ]}
          >
            <Plus /> Add license
          </SplitButton>
        </div>
      </div></>}

      {preview && (
        <PreviewNote>{preview}</PreviewNote>
      )}
      <div
        role="status"
        aria-live="polite"
        className={notice ? "fixed inset-x-4 bottom-20 z-40 flex items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3 text-sm shadow-float sm:left-auto sm:max-w-md" : "sr-only"}
      >
        {notice && (
          <>
            <span>{notice.text}</span>
            <span className="flex shrink-0 items-center gap-1">
              {notice.undo && <Button size="sm" variant="outline" onClick={notice.undo}>Undo</Button>}
              <Button size="sm" variant="ghost" onClick={() => setNotice(null)}>Dismiss</Button>
            </span>
          </>
        )}
      </div>

      {openItem ? (
        <LicenseRecord license={openItem} today={today} people={people ?? []} actions={actions} onBack={() => setOpenId(null)} />
      ) : (<>
      {followUps.length > 0 && (
        <section aria-labelledby="license-followups" className="rounded-2xl border bg-card p-4 shadow-panel" data-testid="license-followups">
          <h2 id="license-followups" className="flex items-center gap-2 text-base font-semibold"><BellRing className="size-4 text-amber-600" aria-hidden /> Follow up today</h2>
          <p className="mt-1 text-sm text-muted-foreground">Renewals that are not submitted yet. A reminder is due when none has gone out, or the last one is a week old.</p>
          <ul className="mt-2 divide-y">
            {followUps.map(({ license, sent, left }) => (
              <li key={license.id} data-testid="license-followup-row" className="flex flex-wrap items-center gap-2 py-2 text-sm">
                <span className="min-w-0 flex-1">
                  <span className="font-medium">{license.name}</span>
                  <span className="text-muted-foreground"> · {expiryText(left)}</span>
                </span>
                <Badge variant="muted">{sent === 0 ? "Not chased yet" : `${sent} sent`}</Badge>
                <Button size="sm" variant="outline" aria-label={`Send renewal reminder for ${license.name}`} onClick={() => chase(license)}>Send reminder</Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {summary.needsReview > 0 && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1 pl-3 text-sm border-l-2 border-amber-500 text-foreground" data-testid="review-banner">
          <span>
            {summary.needsReview === 1 ? "1 license still needs" : `${summary.needsReview} licenses still need`} review. Every license must be checked against its document before you rely on it.
          </span>
          <button type="button" className="py-2 -my-2 font-medium underline" onClick={() => setStatusFilter("needs_review")}>Show them</button>
        </p>
      )}

      <section aria-label="Summary" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <SummaryTile icon={ShieldCheck} label="Active" value={summary.active} tone="text-emerald-600" pressed={statusFilter === "active"} onClick={() => toggleFilter("active")} />
        <SummaryTile icon={Hourglass} label="Renewal window" value={summary.renewalWindow} tone="text-sky-600" pressed={statusFilter === "renewal_window"} onClick={() => toggleFilter("renewal_window")} />
        <SummaryTile icon={CalendarClock} label="Expiring in 30 days" value={summary.expiring} tone="text-amber-600" pressed={statusFilter === "expiring"} onClick={() => toggleFilter("expiring")} />
        <SummaryTile icon={AlertTriangle} label="Expired" value={summary.expired} tone="text-red-600" pressed={statusFilter === "expired"} onClick={() => toggleFilter("expired")} />
        <SummaryTile icon={FileWarning} label="Documents missing" value={summary.missingDocuments} tone="text-primary" pressed={statusFilter === "missing_docs"} onClick={() => toggleFilter("missing_docs")} />
      </section>

      {licenses.length > 0 && (
        <p className="text-sm text-muted-foreground" data-testid="compliance">
          <span className="font-medium text-foreground">Compliance {standing.percent}%</span> · {standing.inGoodStanding} of {standing.total} in date with every document on file
          {spend.count > 0 && <span data-testid="renewal-spend"> · {spend.count} to renew in 90 days{spend.dollars > 0 ? `, about $${spend.dollars.toLocaleString("en-US")}` : ""}{spend.unknown > 0 ? ` (${spend.unknown} without a fee entered)` : ""}</span>}
        </p>
      )}

      <section aria-labelledby="tasks-heading" className="rounded-2xl border bg-card p-4 shadow-panel">
        <h2 id="tasks-heading" className="text-base font-semibold">Renewal tasks</h2>
        {tasks.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">Nothing to renew right now. Tasks appear automatically when a license enters its renewal window.</p>
        ) : (
          <ul className="mt-2 divide-y">
            {tasks.map((t) => (
              <li key={t.licenseId} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span className="font-medium">{t.title}</span>
                <span className="flex flex-wrap items-center gap-2">
                  <Badge variant="muted">{STAGE_LABEL[t.stage]}</Badge>
                  <Badge variant={SEVERITY_BADGE[t.severity]}>
                    {t.daysLeft < 0 ? expiryText(t.daysLeft) : `due ${formatDayLong(t.dueOn)} · ${expiryText(t.daysLeft)}`}
                  </Badge>
                  {t.stage === "not_started" && (
                    <Button size="sm" variant="outline" aria-label={`Start renewal: ${t.title}`} onClick={() => {
                      const l = licenses.find((x) => x.id === t.licenseId);
                      if (l) actions.onStage(l, "in_progress");
                      reveal(t.licenseId);
                    }}>Start renewal</Button>
                  )}
                  <Button size="sm" variant="ghost" aria-label={`View ${t.title}`} onClick={() => reveal(t.licenseId)}>View</Button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-label="Licenses" className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, issuer, number or holder"
              aria-label="Search licenses"
              className="pl-9"
            />
          </div>
          <div className="sm:w-48">
            <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as Filter)}>
              <SelectTrigger aria-label="Filter by status"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="attention">Needs attention</SelectItem>
                <SelectItem value="missing_docs">Documents missing</SelectItem>
                <SelectItem value="needs_review">Needs review</SelectItem>
                {(Object.keys(STATUS_LABEL) as LicenseStatus[]).map((s) => <SelectItem key={s} value={s}>{STATUS_LABEL[s]}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="sm:w-52">
            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger aria-label="Filter by category"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All categories</SelectItem>
                {LICENSE_CATEGORIES.map((c) => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="sm:w-44">
            <Select value={sort} onValueChange={(v) => setSort(v as Sort)}>
              <SelectTrigger aria-label="Sort licenses"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="expiry">Soonest expiry</SelectItem>
                <SelectItem value="name">Name A–Z</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {visible.length === 0 ? (
          licenses.length === 0 ? (
            <EmptyState icon={ShieldCheck} title="Track your first license" description="Add a license, permit, insurance policy or certification with its expiry date, and renewals are tracked for you." points={["Start from a template for your kind of business", "Reminders 60, 30 and 7 days out", "A checklist of documents each renewal needs"]} />
          ) : (
            <div className="rounded-2xl border border-dashed bg-card/60 p-10 text-center text-sm text-muted-foreground">
              No licenses match these filters.{" "}
              <button type="button" className="font-medium text-primary hover:underline" onClick={() => { setQuery(""); setStatusFilter("all"); setCategoryFilter("all"); }}>Clear filters</button>
            </div>
          )
        ) : (
          <>
          <BulkBar count={sel.size} total={visible.length} onSelectAll={() => sel.set(visible.map((l) => l.id))} onClear={sel.clear}>
            <form className="flex items-center gap-1" onSubmit={(e) => {
              e.preventDefault();
              const r = parseReminderDays(bulkDays);
              if (r.error) { setBulkDaysError(r.error); return; }
              const ids = new Set(sel.ids);
              commit(licenses.map((l) => (ids.has(l.id) ? { ...l, reminderDays: r.days } : l)), `Reminders set to ${r.days.join(", ")} days for ${sel.size} license${sel.size === 1 ? "" : "s"}.`);
              audit("set reminders for", `${sel.size} licenses`, "Licenses", "/app/licenses");
              setBulkDays(""); setBulkDaysError("");
            }}>
              <Input value={bulkDays} onChange={(e) => { setBulkDays(e.target.value); setBulkDaysError(""); }} placeholder="Remind me: 60, 30, 7" aria-label="Reminder days to set on selected" aria-invalid={!!bulkDaysError} className="h-8 w-40 text-xs" />
              <Button type="submit" size="sm" variant="outline" disabled={!bulkDays.trim()}>Set reminders</Button>
            </form>
            {bulkDaysError && <span role="alert" className="text-xs text-destructive">{bulkDaysError}</span>}
            <Button size="sm" variant="outline" onClick={() => { const ids = new Set(sel.ids); commit(licenses.map((l) => (ids.has(l.id) && !l.verifiedOn ? { ...l, verifiedOn: today } : l)), `${sel.size} marked as reviewed.`); audit("marked as reviewed", `${sel.size} licenses`, "Licenses", "/app/licenses"); sel.clear(); }}>Mark reviewed</Button>
            <Button size="sm" variant="outline" onClick={() => downloadText(licensesToCsv(licenses.filter((l) => sel.has(l.id)), today), `licenses-selected-${today}.csv`, "text/csv")}><Download /> Export</Button>
            <Button size="sm" variant="outline" onClick={() => void downloadXlsxFromCsv(licensesToCsv(licenses.filter((l) => sel.has(l.id)), today), `licenses-selected-${today}.xlsx`)}><FileSpreadsheet /> Export Excel</Button>
            <Button size="sm" variant="destructive" onClick={() => setBulkDelete(true)}>Delete</Button>
          </BulkBar>
          <ul className="space-y-3">
            {visible.map((l) => <LicenseCard key={l.id} license={l} today={today} actions={actions} focusToken={focus.id === l.id ? focus.token : 0} selected={sel.has(l.id)} onSelect={() => sel.toggle(l.id)} />)}
          </ul>
          </>
        )}
      </section>
      </>)}

      <LicenseFormDialog
        key={formSession}
        open={formFor !== null}
        license={formFor && formFor !== "new" ? formFor : undefined}
        template={template}
        today={today}
        initialFile={uploadFile}
        people={people ?? []}
        onOpenChange={(o) => { if (!o) { setFormFor(null); setUploadFile(null); } }}
        onSubmit={saveForm}
      />

      <TemplateDialog open={picking} onOpenChange={setPicking} onPick={(tpl) => { setPicking(false); openForm("new", null, tpl); }} />

      <RenewDialog license={renewing} today={today} onCancel={() => setRenewing(null)} onConfirm={confirmRenewal} />

      <ConfirmDialog
        open={bulkDelete} title={`Delete ${sel.size} license${sel.size === 1 ? "" : "s"}?`} confirmLabel="Delete"
        description="They and their reminders will be removed. You can undo right after."
        onCancel={() => setBulkDelete(false)}
        onConfirm={() => { audit("deleted", `${sel.size} licenses`, "Licenses", "/app/licenses"); commit(licenses.filter((l) => !sel.has(l.id)), `${sel.size} licenses deleted.`); sel.clear(); setBulkDelete(false); }}
      />
      <ConfirmDialog open={!!deleting} title="Delete license?" description={<>
            {deleting?.name} and its reminders will be removed.
          </>} confirmLabel="Delete" onCancel={() => setDeleting(null)} onConfirm={() => {
                if (deleting) {
                  audit("deleted", `${deleting.name}`, "Licenses", "/app/licenses");
                  commit(licenses.filter((l) => l.id !== deleting.id), `${deleting.name} deleted.`);
                }
                setDeleting(null);
              }} />
    </div>
  );
}

