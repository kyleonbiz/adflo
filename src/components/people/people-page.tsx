"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, ChevronDown, ClipboardList, Download, FileSpreadsheet, Pencil, Plus, Search, ShieldCheck, Trash2, UserCheck, Users } from "lucide-react";
import { useAudit } from "@/components/audit/use-audit";
import { useFileRecordInEFiles } from "@/components/save-to-documents";
import { useSaveToDocuments } from "@/components/save-to-documents";
import { textToPdf } from "@/lib/forms/pdf";
import { downloadText, downloadXlsxFromCsv } from "@/components/import/csv-source";
import { EmptyState } from "@/components/modules/empty-state";
import { SummaryTile } from "@/components/modules/summary-tile";
import { useToday } from "@/components/modules/use-today";
import { PersonDetails, PersonProfile } from "@/components/people/person-profile";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PreviewNote } from "@/components/ui/preview-note";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDayLong } from "@/lib/dates";
import type { Equipment } from "@/lib/equipment/types";
import type { License } from "@/lib/licenses/types";
import { credentialSummary, equipmentOf, kindLabel, markFormer, peopleToCsv, personFromForm, summarize, validatePerson, type PersonForm } from "@/lib/people/logic";
import { fileText, reviewState, withRecord } from "@/lib/people/records";
import { PERSON_KINDS, PERSON_STATUSES, type Person, type PersonRecord } from "@/lib/people/types";
import { useRecordsLoading, useRecordsState, useStoredRecords } from "@/lib/records/storage";
import { cn } from "@/lib/utils";
import { RecordBreadcrumb } from "@/components/records/record-layout";

const rid = () => `pe-${Math.random().toString(36).slice(2, 10)}`;
/** Details a document in E-Files can start a person with. */
export interface PersonDraft { name?: string; startedOn?: string }

const EMPTY: PersonForm = { name: "", role: "", kind: "employee", status: "active", email: "", phone: "", startedOn: "", endedOn: "", notes: "", nextReviewOn: "" };
const fromPerson = (p: Person): PersonForm => ({ name: p.name, role: p.role, kind: p.kind, status: p.status, email: p.email, phone: p.phone, startedOn: p.startedOn ?? "", endedOn: p.endedOn ?? "", notes: p.notes, nextReviewOn: p.nextReviewOn ?? "" });

function PersonDialog({ open, item, draft, onClose, onSave }: { open: boolean; item: Person | null; draft?: PersonDraft; onClose: () => void; onSave: (v: PersonForm) => void }) {
  const [form, setForm] = useState<PersonForm>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [seen, setSeen] = useState<string | null>(null);
  const key = open ? (item?.id ?? "new") : null;
  if (key !== seen) { setSeen(key); if (key) { setForm(item ? fromPerson(item) : { ...EMPTY, ...(draft ?? {}) }); setErrors({}); } }
  const set = <K extends keyof PersonForm>(k: K, v: PersonForm[K]) => setForm((f) => ({ ...f, [k]: v }));
  const field = (id: keyof PersonForm, label: string, props: React.ComponentProps<typeof Input> = {}) => (
    <div className="space-y-1.5">
      <Label htmlFor={`pe-${id}`}>{label}</Label>
      <Input id={`pe-${id}`} value={form[id]} onChange={(e) => set(id, e.target.value)} aria-invalid={!!errors[id]} aria-describedby={errors[id] ? `pe-${id}-err` : undefined} {...props} />
      {errors[id] && <p id={`pe-${id}-err`} role="alert" className="text-xs text-destructive">{errors[id]}</p>}
    </div>
  );
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl p-6">
        <DialogTitle>{item ? "Edit person" : "Add a person"}</DialogTitle>
        <DialogDescription className="mt-1">Names and basic details only. Pay, tax and HR records stay in your payroll system.</DialogDescription>
        <form noValidate className="mt-4 space-y-4" onSubmit={(e) => { e.preventDefault(); const errs = validatePerson(form); setErrors(errs); if (Object.keys(errs).length === 0) onSave(form); }}>
          <div className="grid gap-3 sm:grid-cols-2">
            {field("name", "Name", { maxLength: 120, autoComplete: "off", placeholder: "e.g. Jane Smith" })}
            {field("role", "Role or trade", { maxLength: 80, placeholder: "e.g. Lead electrician, office manager" })}
            <div className="space-y-1.5">
              <Label htmlFor="pe-kind">Type</Label>
              <Select value={form.kind} onValueChange={(v) => set("kind", v)}>
                <SelectTrigger id="pe-kind"><SelectValue /></SelectTrigger>
                <SelectContent>{PERSON_KINDS.map((k) => <SelectItem key={k.value} value={k.value}>{k.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pe-status">Status</Label>
              <Select value={form.status} onValueChange={(v) => set("status", v)}>
                <SelectTrigger id="pe-status"><SelectValue /></SelectTrigger>
                <SelectContent>{PERSON_STATUSES.map((k) => <SelectItem key={k.value} value={k.value}>{k.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            {field("email", "Email", { type: "email", maxLength: 160, placeholder: "e.g. jane@company.com" })}
            {field("phone", "Phone", { maxLength: 40, inputMode: "tel", placeholder: "e.g. 555-123-4567" })}
            {field("startedOn", "Started", { type: "date" })}
            {form.status === "former" && field("endedOn", "Left", { type: "date" })}
            {field("nextReviewOn", "Next review due", { type: "date" })}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pe-notes">Notes</Label>
            <textarea id="pe-notes" placeholder="Anything worth remembering" value={form.notes} maxLength={1000} onChange={(e) => set("notes", e.target.value)} rows={3} className="w-full rounded-lg border bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit">{item ? "Save changes" : "Add person"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** The team roster: who works with you, what credentials and training they hold, and what equipment they have. */
export function PeoplePage({ preview, startNew, draft, initialQuery = "" }: { preview?: string; startNew?: boolean; draft?: PersonDraft; initialQuery?: string }) {
  const today = useToday();
  const loading = useRecordsLoading();
  const audit = useAudit();
  const fileInEFiles = useFileRecordInEFiles("People", "/app/people");
  const saveToDocuments = useSaveToDocuments("People", "/app/people");
  const [saved, setSaved] = useRecordsState<Person>("people");
  const licenses = useStoredRecords<License>("licenses");
  const equipment = useStoredRecords<Equipment>("equipment");
  const list = useMemo(() => saved ?? [], [saved]);
  const lic = useMemo(() => licenses ?? [], [licenses]);
  const gear = useMemo(() => equipment ?? [], [equipment]);
  const [query, setQuery] = useState(initialQuery);
  const [filter, setFilter] = useState<"active" | "former" | "attention" | "all">("active");
  const [editing, setEditing] = useState<Person | "new" | null>(startNew ? "new" : null);
  const [viewing, setViewing] = useState<string | null>(null);
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  const toggle = (id: string) => setOpen((cur) => { const next = new Set(cur); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const [deleting, setDeleting] = useState<Person | null>(null);
  const [notice, setNotice] = useState<{ text: string; undo?: () => void } | null>(null);

  if (!today || loading) {
    return <div className="space-y-4" aria-busy="true"><Skeleton className="h-10 w-64" /><Skeleton className="h-24" /><Skeleton className="h-40" /></div>;
  }

  const say = (text: string, before?: Person[]) => setNotice({ text, undo: before ? () => { setSaved(before); setNotice({ text: "Restored." }); } : undefined });
  const q = query.trim().toLowerCase();
  const summary = summarize(list, lic, today);
  const needsAttention = (p: Person) => p.status === "active" && (() => { const s = credentialSummary(p, lic, today); return s.expired > 0 || s.expiring > 0 || reviewState(p, today) !== null; })();
  const visible = list
    .filter((p) => filter === "all" || (filter === "attention" ? needsAttention(p) : p.status === filter))
    .filter((p) => !q || [p.name, p.role, p.email, p.phone].some((f) => f.toLowerCase().includes(q)))
    .sort((a, b) => a.name.localeCompare(b.name));

  const addRecord = (personId: string, record: PersonRecord, nextReviewOn?: string) => {
    const who = list.find((p) => p.id === personId);
    if (!who) return;
    setSaved(list.map((p) => (p.id === personId ? withRecord(p, record, nextReviewOn) : p)));
    audit("added to the file of", who.name, "People", "/app/people");
    say(`Added to ${who.name}'s file.`);
  };
  const saveFile = async (p: Person) => {
    const slug = p.name.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).join("-") || "person";
    return (await saveToDocuments(`Personnel file of ${p.name}`, textToPdf(fileText(p, today)), `personnel-file-${slug}-${today}.pdf`)).message;
  };

  const save = (v: PersonForm) => {
    if (editing && editing !== "new") {
      const next = personFromForm(v, editing.id, today, editing.createdOn, editing);
      setSaved(list.map((p) => (p.id === editing.id ? next : p)));
      audit("updated", next.name, "People", "/app/people");
      const holding = next.status === "former" ? equipmentOf(next, gear).length : 0;
      say(holding > 0 ? `${next.name} updated. They still have ${holding} piece${holding === 1 ? "" : "s"} of equipment assigned.` : `${next.name} updated.`);
    } else {
      const next = personFromForm(v, rid(), today);
      setSaved([next, ...list]);
      audit("added", next.name, "People", "/app/people");
      fileInEFiles(next.name, [
        `${next.name}`, "Team member record", "",
        ...[["Role", next.role], ["Type", next.kind], ["Status", next.status], ["Started", next.startedOn ?? ""], ["Added", next.createdOn]].filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`),
      ].join("\n") + "\n", "hr");
      say(`${next.name} added.`);
    }
    setEditing(null);
  };

  return (
    <div className="space-y-5">
      <RecordBreadcrumb items={[{ label: "Dashboard", href: "/app/overview" }, { label: "People" }]} />
      <div className="flex flex-wrap items-end justify-between gap-3 border-b pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">People</h1>
          <p className="text-sm text-muted-foreground">Your team, with the credentials and training each person holds and the equipment they have, so nothing lapses unnoticed.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={visible.length === 0} onClick={() => downloadText(peopleToCsv(visible), `people-${today}.csv`, "text/csv")}><Download /> Export CSV</Button>
          <Button variant="outline" disabled={visible.length === 0} onClick={() => void downloadXlsxFromCsv(peopleToCsv(visible), `people-${today}.xlsx`)}><FileSpreadsheet /> Export Excel / Sheets</Button>
          <Button onClick={() => setEditing("new")}><Plus /> Add person</Button>
        </div>
      </div>

      {preview && <PreviewNote>{preview}</PreviewNote>}
      <p role="status" aria-live="polite" className={notice ? "flex items-center gap-2 text-sm text-muted-foreground" : "sr-only"}>
        {notice?.text}
        {notice?.undo && <Button size="sm" variant="outline" className="h-7" onClick={notice.undo}>Undo</Button>}
      </p>

      {list.length === 0 ? (
        <EmptyState
          icon={Users} title="Add your team"
          description="Keep a simple record of each person, then link their licenses, certifications and training to them."
          points={["Credential expiry reminders use the same rules as licenses", "See every credential and piece of equipment per person", "Mark people as former to keep their history"]}
        >
          <Button onClick={() => setEditing("new")}><Plus /> Add person</Button>
        </EmptyState>
      ) : (
        <>
          <section aria-label="Summary" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <SummaryTile icon={UserCheck} label="Active people" value={summary.active} tone="text-primary" onClick={() => setFilter("active")} pressed={filter === "active"} />
            <SummaryTile icon={AlertTriangle} label="Expired credentials" value={summary.withExpired} tone="text-red-600" onClick={() => setFilter("attention")} pressed={filter === "attention"} />
            <SummaryTile icon={ShieldCheck} label="Expiring soon" value={summary.withExpiring} tone="text-amber-600" onClick={() => setFilter("attention")} />
            <SummaryTile icon={ClipboardList} label="Reviews due" value={summary.reviewsDue} tone="text-sky-600" onClick={() => setFilter("attention")} />
          </section>

          <section aria-label="People list" className="space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, role or email" aria-label="Search people" className="pl-9" />
              </div>
              <div className="sm:w-48">
                <Select value={filter} onValueChange={(v) => setFilter(v as typeof filter)}>
                  <SelectTrigger aria-label="Filter people"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="attention">Credentials or reviews need attention</SelectItem>
                    <SelectItem value="former">Former</SelectItem>
                    <SelectItem value="all">Everyone</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {visible.length === 0 ? (
              <div className="rounded-2xl border border-dashed bg-card/60 p-10 text-center text-sm text-muted-foreground">No one matches these filters.</div>
            ) : (
              <ul className="divide-y overflow-hidden rounded-2xl border bg-card shadow-panel">
                {visible.map((p) => {
                  const s = credentialSummary(p, lic, today);
                  const expanded = open.has(p.id);
                  const panelId = `person-${p.id}-details`;
                  return (
                    <li key={p.id} data-testid="person-row">
                      <div className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-4">
                      <button
                        type="button" aria-expanded={expanded} aria-controls={panelId} onClick={() => toggle(p.id)}
                        aria-label={`${expanded ? "Hide" : "Show"} details for ${p.name}`} title={expanded ? "Hide details" : "Show details"}
                        className="-ml-1 hidden size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-primary/10 hover:text-primary focus-visible:ring-2 focus-visible:ring-ring sm:inline-flex"
                      >
                        <ChevronDown className={cn("size-4 transition-transform", expanded && "rotate-180")} aria-hidden />
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <button type="button" className="font-semibold hover:underline" onClick={() => setViewing(p.id)}>{p.name}</button>
                          <Badge variant="muted">{kindLabel(p.kind)}</Badge>
                          {p.status === "former" && <Badge variant="outline">Former</Badge>}
                          {p.status === "active" && s.expired > 0 && <Badge variant="danger">{s.expired} expired</Badge>}
                          {p.status === "active" && s.expired === 0 && s.expiring > 0 && <Badge variant="warning">{s.expiring} expiring soon</Badge>}
                          {reviewState(p, today) === "overdue" && <Badge variant="danger">Review overdue</Badge>}
                          {reviewState(p, today) === "soon" && <Badge variant="warning">Review due soon</Badge>}
                        </div>
                        <p className="truncate text-sm text-muted-foreground">
                          {[p.role, s.total > 0 ? `${s.total} credential${s.total === 1 ? "" : "s"}` : "No credentials yet", s.nextExpiry && `Next expiry ${formatDayLong(s.nextExpiry.on)}`].filter(Boolean).join(" · ")}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {p.status === "active" && (
                          <Button size="sm" variant="outline" aria-label={`Mark ${p.name} as former`} onClick={() => { const before = list; setSaved(list.map((x) => (x.id === p.id ? markFormer(x, today) : x))); audit("marked former", p.name, "People", "/app/people"); const n = equipmentOf(p, gear).length; say(n > 0 ? `${p.name} marked as former. They still have ${n} piece${n === 1 ? "" : "s"} of equipment assigned.` : `${p.name} marked as former.`, before); }}>Mark former</Button>
                        )}
                        <Button size="icon-sm" variant="ghost" aria-label={`Edit ${p.name}`} onClick={() => setEditing(p)}><Pencil /></Button>
                        <Button size="icon-sm" variant="ghost" aria-label={`Delete ${p.name}`} onClick={() => setDeleting(p)}><Trash2 /></Button>
                        <button
                          type="button" aria-expanded={expanded} aria-controls={panelId} onClick={() => toggle(p.id)}
                          className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-primary outline-none hover:bg-primary/10 focus-visible:ring-2 focus-visible:ring-ring sm:hidden"
                        >
                          {expanded ? "Hide details" : "Show details"} <ChevronDown className={cn("size-3.5 transition-transform", expanded && "rotate-180")} aria-hidden />
                        </button>
                      </div>
                      </div>
                      <div id={panelId} hidden={!expanded} className="border-t bg-muted/30 px-4 py-4 sm:pl-16">
                        {expanded && <PersonDetails person={p} licenses={lic} equipment={gear} today={today} />}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}

      <PersonProfile person={list.find((p) => p.id === viewing) ?? null} licenses={lic} equipment={gear} today={today} onClose={() => setViewing(null)} onEdit={(p) => { setViewing(null); setEditing(p); }} onAddRecord={addRecord} onSaveFile={saveFile} />
      <PersonDialog draft={editing === "new" ? draft : undefined} open={editing !== null} item={editing && editing !== "new" ? editing : null} onClose={() => setEditing(null)} onSave={save} />
      <ConfirmDialog
        open={!!deleting} title="Delete this person?" description={<>{deleting?.name} will be removed. Mark them as former instead to keep their record. Credentials linked to them stay in Licenses.</>}
        onCancel={() => setDeleting(null)}
        onConfirm={() => { if (deleting) { const before = list; setSaved(list.filter((p) => p.id !== deleting.id)); audit("deleted", deleting.name, "People", "/app/people"); say(`${deleting.name} deleted.`, before); } setDeleting(null); }}
      />
    </div>
  );
}
