"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { AlertTriangle, CalendarClock, Download, FileSpreadsheet, History, Pencil, Plus, Save, Search, Send, Trash2, Wrench } from "lucide-react";
import { useAudit } from "@/components/audit/use-audit";
import { useSendDocument } from "@/components/send-document";
import { useIsPreview, useSaveToDocuments } from "@/components/save-to-documents";
import { textToPdf } from "@/lib/forms/pdf";
import { EmptyState } from "@/components/modules/empty-state";
import { SummaryTile } from "@/components/modules/summary-tile";
import { useToday } from "@/components/modules/use-today";
import { Badge } from "@/components/ui/badge";
import { BulkBar, SelectBox, useSelection } from "@/components/ui/bulk-bar";
import { Button } from "@/components/ui/button";
import { ActionsMenu } from "@/components/ui/split-button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PreviewNote } from "@/components/ui/preview-note";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { downloadText, downloadXlsxFromCsv } from "@/components/import/csv-source";
import { EquipmentHistory } from "@/components/equipment/equipment-history";
import { EquipmentRecord } from "@/components/equipment/equipment-record";
import { WarrantyDocumentsDialog, warrantyDocHref } from "@/components/equipment/warranty-documents-dialog";
import { historyText, recordChanges, withEvent } from "@/lib/equipment/history";
import { DEFAULT_REMINDER_DAYS, REMINDER_PRESETS, equipmentAlerts, equipmentReminderDays, equipmentRegisterText, equipmentToCsv, logService, nextEquipmentReminder, parseReminderDays, statusLabel, summarize, typeLabel, validateEquipment } from "@/lib/equipment/logic";
import { EQUIPMENT_STATUSES, EQUIPMENT_TYPES, type Equipment, type EquipmentStatus, type EquipmentType } from "@/lib/equipment/types";
import { readParam, useUrlFilters } from "@/lib/url-filters";
import { formatDayLong } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { useRecordsLoading, useRecordsState, useStoredRecords } from "@/lib/records/storage";
import type { Person } from "@/lib/people/types";
import { RecordBreadcrumb } from "@/components/records/record-layout";

const rid = () => `eq-${Math.random().toString(36).slice(2, 10)}`;
const SEVERITY_BADGE = { critical: "danger", warning: "warning", info: "muted" } as const;

interface FormState {
  name: string; type: EquipmentType; identifier: string; location: string; assignedTo: string; status: EquipmentStatus;
  purchasedOn: string; warrantyEndsOn: string; nextServiceOn: string; serviceEveryDays: string; nextInspectionOn: string; reminderDays: string; serviceVendor: string; notes: string;
}
const EMPTY: FormState = { name: "", type: "tool", identifier: "", location: "", assignedTo: "", status: "in_service", purchasedOn: "", warrantyEndsOn: "", nextServiceOn: "", serviceEveryDays: "", nextInspectionOn: "", reminderDays: DEFAULT_REMINDER_DAYS.join(", "), serviceVendor: "", notes: "" };
const fromEquipment = (e: Equipment): FormState => ({
  name: e.name, type: e.type, identifier: e.identifier, location: e.location, assignedTo: e.assignedTo, status: e.status,
  purchasedOn: e.purchasedOn ?? "", warrantyEndsOn: e.warrantyEndsOn ?? "", nextServiceOn: e.nextServiceOn ?? "", serviceEveryDays: e.serviceEveryDays ? String(e.serviceEveryDays) : "",
  nextInspectionOn: e.nextInspectionOn ?? "", reminderDays: equipmentReminderDays(e).join(", "), serviceVendor: e.serviceVendor, notes: e.notes,
});

function EquipmentDialog({ open, item, draft, people = [], onClose, onSave }: { open: boolean; people?: Person[]; draft?: Record<string, string>; item: Equipment | null; onClose: () => void; onSave: (v: FormState) => void }) {
  const [form, setForm] = useState<FormState>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [seen, setSeen] = useState<string | null>(null);
  const key = open ? (item?.id ?? "new") : null;
  if (key !== seen) { setSeen(key); if (key) { setForm(item ? fromEquipment(item) : { ...EMPTY, ...(draft ?? {}) } as FormState); setErrors({}); } }
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }));
  const field = (id: keyof FormState, label: string, props: React.ComponentProps<typeof Input> = {}) => (
    <div className="space-y-1.5">
      <Label htmlFor={`eq-${id}`}>{label}</Label>
      <Input id={`eq-${id}`} value={form[id]} onChange={(e) => set(id, e.target.value as never)} aria-invalid={!!errors[id]} aria-describedby={errors[id] ? `eq-${id}-err` : undefined} {...props} />
      {errors[id] && <p id={`eq-${id}-err`} role="alert" className="text-xs text-destructive">{errors[id]}</p>}
    </div>
  );
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl p-6">
        <DialogTitle>{item ? "Edit equipment" : "Add equipment"}</DialogTitle>
        <DialogDescription className="mt-1">Tools, vehicles, appliances, HVAC units and keys, with the dates that matter.</DialogDescription>
        <form
          noValidate className="mt-4 space-y-4"
          onSubmit={(e) => { e.preventDefault(); const errs = validateEquipment(form); setErrors(errs); if (Object.keys(errs).length === 0) onSave(form); }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            {field("name", "Name", { maxLength: 120, placeholder: "e.g. Ford F-150, rooftop unit 2" })}
            <div className="space-y-1.5">
              <Label htmlFor="eq-type">Type</Label>
              <Select value={form.type} onValueChange={(v) => set("type", v as EquipmentType)}>
                <SelectTrigger id="eq-type"><SelectValue /></SelectTrigger>
                <SelectContent>{EQUIPMENT_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            {field("identifier", "Serial, VIN, plate or key tag", { maxLength: 80, placeholder: "e.g. 1FTFW1E50NFA12345" })}
            <div className="space-y-1.5">
              <Label htmlFor="eq-status">Status</Label>
              <Select value={form.status} onValueChange={(v) => set("status", v as EquipmentStatus)}>
                <SelectTrigger id="eq-status"><SelectValue /></SelectTrigger>
                <SelectContent>{EQUIPMENT_STATUSES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            {field("location", "Where it is kept", { maxLength: 80, placeholder: "e.g. Shop shelf B, Truck 2" })}
            {field("assignedTo", "Assigned to", { maxLength: 80, list: "eq-people", placeholder: "e.g. Jane Smith" })}
            <datalist id="eq-people">{people.filter((p) => p.status === "active").map((p) => <option key={p.id} value={p.name} />)}</datalist>
            {field("purchasedOn", "Purchased", { type: "date" })}
            {field("warrantyEndsOn", "Warranty ends", { type: "date" })}
            {field("nextServiceOn", "Next service", { type: "date" })}
            {field("serviceEveryDays", "Repeat service every (days)", { inputMode: "numeric", placeholder: "e.g. 90 (optional)" })}
            {field("nextInspectionOn", "Next inspection", { type: "date" })}
            {field("serviceVendor", "Serviced by", { maxLength: 80, placeholder: "e.g. Joe's Auto Repair" })}
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="eq-reminderDays">Remind me (days before a service, inspection or warranty end)</Label>
              <Input id="eq-reminderDays" value={form.reminderDays} onChange={(e) => set("reminderDays", e.target.value)} placeholder="e.g. 30, 7" aria-invalid={!!errors.reminderDays} />
              <div className="flex flex-wrap gap-1.5 pt-1" role="group" aria-label="Common reminder times">
                {REMINDER_PRESETS.map((d) => {
                  const chosen = new Set(parseReminderDays(form.reminderDays).days);
                  const toggle = () => { const next = new Set(parseReminderDays(form.reminderDays).days); if (next.has(d)) next.delete(d); else next.add(d); set("reminderDays", [...next].sort((a, b) => b - a).join(", ")); };
                  return (
                    <button key={d} type="button" aria-pressed={chosen.has(d)} onClick={toggle}
                      className={cn("rounded-md border px-2.5 py-1 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring", chosen.has(d) ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-muted")}>
                      {d} {d === 1 ? "day" : "days"}
                    </button>
                  );
                })}
              </div>
              {errors.reminderDays && <p role="alert" className="text-xs text-destructive">{errors.reminderDays}</p>}
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="eq-notes">Notes</Label>
            <textarea id="eq-notes" placeholder="Anything worth remembering" value={form.notes} maxLength={1000} onChange={(e) => set("notes", e.target.value)} rows={3} className="w-full rounded-lg border bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit">{item ? "Save changes" : "Add equipment"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Equipment and assets: tools, vehicles, appliances, HVAC units and keys, with service, inspection and warranty dates that feed the calendar and dashboard. */
type EquipmentSort = "name" | "next";

/** The earliest day something on this item is due next (service, inspection or the end of its warranty), or Infinity when none is set. */
function nextDue(e: Equipment): number {
  const days = [e.nextServiceOn, e.nextInspectionOn, e.warrantyEndsOn].filter((d): d is string => !!d).map((d) => Date.parse(`${d}T00:00:00Z`)).filter((n) => !Number.isNaN(n));
  return days.length ? Math.min(...days) : Number.POSITIVE_INFINITY;
}

export function EquipmentPage({ preview, draft, startNew, initialQuery = "" }: { preview?: string; draft?: Record<string, string>; startNew?: boolean; initialQuery?: string }) {
  const today = useToday();
  const loading = useRecordsLoading();
  const audit = useAudit();
  const saveToDocuments = useSaveToDocuments("Equipment", "/app/equipment");
  const { send: sendFile, dialog: sendDialog } = useSendDocument("Equipment", "/app/equipment");
  const isPreview = useIsPreview();
  const [saved, setSaved] = useRecordsState<Equipment>("equipment");
  const people = useStoredRecords<Person>("people");
  const list = useMemo(() => saved ?? [], [saved]);
  const [query, setQuery] = useState(() => initialQuery || readParam("q", ""));
  const [type, setType] = useState<"all" | EquipmentType>(() => readParam<"all" | EquipmentType>("type", "all", ["all", ...EQUIPMENT_TYPES.map((t) => t.value)]));
  const [status, setStatus] = useState<"all" | EquipmentStatus | "attention">(() => readParam<"all" | EquipmentStatus | "attention">("status", "all", ["all", "attention", ...EQUIPMENT_STATUSES.map((t) => t.value)]));
  const [sort, setSort] = useState<EquipmentSort>(() => readParam<EquipmentSort>("sort", "name", ["name", "next"]));
  useUrlFilters({ q: query, type, status, sort }, { type: "all", status: "all", sort: "name" });
  const [editing, setEditing] = useState<Equipment | "new" | null>(startNew ? "new" : null);
  const [deleting, setDeleting] = useState<Equipment | null>(null);
  const [historyOf, setHistoryOf] = useState<string | null>(null);
  const [docsOf, setDocsOf] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [bulkDelete, setBulkDelete] = useState(false);
  const [notice, setNotice] = useState<{ text: string; undo?: () => void } | null>(null);
  const sel = useSelection();

  if (!today || loading) {
    return <div className="space-y-4" aria-busy="true"><Skeleton className="h-10 w-64" /><Skeleton className="h-24" /><Skeleton className="h-40" /></div>;
  }

  const say = (text: string, before?: Equipment[]) => setNotice({ text, undo: before ? () => { setSaved(before); setNotice({ text: "Restored." }); } : undefined });
  const q = query.trim().toLowerCase();
  const summary = summarize(list, today);
  const visible = list
    .filter((e) => type === "all" || e.type === type)
    .filter((e) => status === "all" || (status === "attention" ? equipmentAlerts(e, today).some((a) => a.severity !== "info") : e.status === status))
    .filter((e) => !q || [e.name, e.identifier, e.location, e.assignedTo, e.serviceVendor].some((f) => f.toLowerCase().includes(q)))
    .sort((a, b) => (sort === "next" ? nextDue(a) - nextDue(b) || a.name.localeCompare(b.name) : a.name.localeCompare(b.name)));
  // An item opened from the list is shown as its own record page, in place of the list.
  const openItem = list.find((e) => e.id === openId) ?? null;

  const saveHistory = async (i: Equipment) => {
    const slug = i.name.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).join("-") || "item";
    return (await saveToDocuments(`History of ${i.name}`, textToPdf(historyText(i, today)), `equipment-history-${slug}-${today}.pdf`)).message;
  };

  const save = (v: FormState) => {
    const fields = {
      name: v.name.trim(), type: v.type, identifier: v.identifier.trim(), location: v.location.trim(), assignedTo: v.assignedTo.trim(), status: v.status,
      purchasedOn: v.purchasedOn || null, warrantyEndsOn: v.warrantyEndsOn || null, nextServiceOn: v.nextServiceOn || null,
      serviceEveryDays: v.serviceEveryDays ? Number(v.serviceEveryDays) : null, nextInspectionOn: v.nextInspectionOn || null, serviceVendor: v.serviceVendor.trim(), notes: v.notes.trim(),
      reminderDays: parseReminderDays(v.reminderDays).days,
    };
    if (editing && editing !== "new") {
      // Where it is kept, who has it and its status are written into its history when they change.
      setSaved(list.map((e) => (e.id === editing.id ? recordChanges(e, { ...e, ...fields }, today, rid) : e)));
      audit("updated", fields.name, "Equipment", "/app/equipment");
      say(`${fields.name} updated.`);
    } else {
      setSaved([{ id: rid(), ...fields, createdOn: today }, ...list]);
      audit("added", fields.name, "Equipment", "/app/equipment");
      say(`${fields.name} added.`);
    }
    setEditing(null);
  };

  return (
    <div className="space-y-5">
      {!openItem && <><RecordBreadcrumb items={[{ label: "Dashboard", href: "/app/overview" }, { label: "Equipment" }]} /><div className="flex flex-wrap items-end justify-between gap-3 border-b pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Equipment</h1>
          <p className="text-sm text-muted-foreground">Keep track of tools, vehicles, appliances, HVAC units and keys, and never miss a service, inspection or warranty date.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ActionsMenu actions={[
            { label: "Save list", icon: <Save />, disabled: visible.length === 0, onSelect: async () => say((await saveToDocuments("Equipment register", textToPdf(equipmentRegisterText(visible, today)), `equipment-register-${today}.pdf`)).message) },
            { label: "Send list", icon: <Send />, disabled: visible.length === 0, onSelect: () => sendFile({ title: "Equipment register", fileName: `equipment-register-${today}.pdf`, data: textToPdf(equipmentRegisterText(visible, today)), alternatives: [{ label: "CSV", fileName: `equipment-${today}.csv`, data: equipmentToCsv(visible, today) }] }) },
            { label: "Export CSV", icon: <Download />, disabled: visible.length === 0, onSelect: () => downloadText(equipmentToCsv(visible, today), `equipment-${today}.csv`, "text/csv") },
            { label: "Export Excel / Sheets", icon: <FileSpreadsheet />, disabled: visible.length === 0, onSelect: () => void downloadXlsxFromCsv(equipmentToCsv(visible, today), `equipment-${today}.xlsx`) },
          ]} />
          {sendDialog}
          <Button onClick={() => setEditing("new")}><Plus /> Add equipment</Button>
        </div>
      </div></>}

      {preview && <PreviewNote>{preview}</PreviewNote>}
      <p role="status" aria-live="polite" className={notice ? "flex items-center gap-2 text-sm text-muted-foreground" : "sr-only"}>
        {notice?.text}
        {notice?.undo && <Button size="sm" variant="outline" className="h-7" onClick={notice.undo}>Undo</Button>}
      </p>

      {openItem ? (
        <EquipmentRecord
          item={openItem} today={today}
          onBack={() => setOpenId(null)} onEdit={(i) => setEditing(i)} onDelete={(i) => setDeleting(i)}
          onHistory={(i) => setHistoryOf(i.id)} onDocs={(i) => setDocsOf(i.id)}
          onService={(i) => { setSaved(list.map((x) => (x.id === i.id ? logService(x, today) : x))); audit("logged service on", i.name, "Equipment", "/app/equipment"); say(`Service logged for ${i.name}.${i.serviceEveryDays ? ` Next one in ${i.serviceEveryDays} days.` : ""}`, list); }}
        />
      ) : list.length === 0 ? (
        <EmptyState
          icon={Wrench} title="Add your first piece of equipment"
          description="Keep each tool, vehicle, appliance, HVAC unit and key in one place, with who has it and when it needs attention."
          points={["Service and inspection dates show on your calendar and dashboard", "Warranty end dates are flagged before they pass", "Know who has what, and where it is kept"]}
        >
          <Button onClick={() => setEditing("new")}><Plus /> Add equipment</Button>
        </EmptyState>
      ) : (
        <>
          <section aria-label="Summary" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <SummaryTile icon={Wrench} label="Items tracked" value={summary.total} tone="text-primary" onClick={() => setStatus("all")} pressed={status === "all"} />
            <SummaryTile icon={AlertTriangle} label="Needs attention" value={summary.attention} tone="text-red-600" onClick={() => setStatus("attention")} pressed={status === "attention"} />
            <SummaryTile icon={CalendarClock} label="Due in 30 days" value={summary.dueSoon} tone="text-amber-600" onClick={() => setStatus("attention")} />
            <SummaryTile icon={Wrench} label="In repair" value={summary.inRepair} tone="text-sky-600" onClick={() => setStatus("in_repair")} pressed={status === "in_repair"} />
          </section>

          <section aria-label="Equipment list" className="space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, serial, location or person" aria-label="Search equipment" className="pl-9" />
              </div>
              <div className="sm:w-40">
                <Select value={type} onValueChange={(v) => setType(v as "all" | EquipmentType)}>
                  <SelectTrigger aria-label="Filter by type"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All types</SelectItem>
                    {EQUIPMENT_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="sm:w-44">
                <Select value={status} onValueChange={(v) => setStatus(v as typeof status)}>
                  <SelectTrigger aria-label="Filter by status"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All statuses</SelectItem>
                    <SelectItem value="attention">Needs attention</SelectItem>
                    {EQUIPMENT_STATUSES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="sm:w-44">
                <Select value={sort} onValueChange={(v) => setSort(v as EquipmentSort)}>
                  <SelectTrigger aria-label="Sort equipment"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="name">Sort: Name</SelectItem>
                    <SelectItem value="next">Sort: Next due</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <BulkBar count={sel.size} total={visible.length} onSelectAll={() => sel.set(visible.map((e) => e.id))} onClear={sel.clear}>
              <Button size="sm" variant="outline" onClick={() => downloadText(equipmentToCsv(list.filter((e) => sel.has(e.id)), today), `equipment-selected-${today}.csv`, "text/csv")}><Download /> Export</Button>
              <Button size="sm" variant="outline" onClick={() => void downloadXlsxFromCsv(equipmentToCsv(list.filter((e) => sel.has(e.id)), today), `equipment-selected-${today}.xlsx`)}><FileSpreadsheet /> Export Excel</Button>
              <Button size="sm" variant="destructive" onClick={() => setBulkDelete(true)}>Delete</Button>
            </BulkBar>

            {visible.length === 0 ? (
              <div className="rounded-2xl border border-dashed bg-card/60 p-10 text-center text-sm text-muted-foreground">No equipment matches these filters.</div>
            ) : (
              <ul className="divide-y overflow-hidden rounded-2xl border bg-card shadow-panel">
                {visible.map((e) => {
                  const alerts = equipmentAlerts(e, today);
                  return (
                    <li key={e.id} data-testid="equipment-row" className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-4">
                      <SelectBox checked={sel.has(e.id)} onChange={() => sel.toggle(e.id)} label={`Select ${e.name}`} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <button type="button" onClick={() => setOpenId(e.id)} className="truncate rounded-sm text-left font-semibold outline-none hover:text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring">{e.name}</button>
                          <Badge variant="muted">{typeLabel(e.type)}</Badge>
                          {e.status !== "in_service" && <Badge variant={e.status === "retired" ? "outline" : "warning"}>{statusLabel(e.status)}</Badge>}
                          {alerts.filter((a) => a.message !== "In repair").map((a) => <Badge key={a.message} variant={SEVERITY_BADGE[a.severity]}>{a.message}</Badge>)}
                        </div>
                        {(() => {
                          const facts: [string, string][] = [];
                          if (e.identifier) facts.push(["ID", e.identifier]);
                          if (e.location) facts.push(["Kept at", e.location]);
                          if (e.assignedTo) facts.push(["With", e.assignedTo]);
                          if (e.nextServiceOn) facts.push(["Next service", formatDayLong(e.nextServiceOn)]);
                          return facts.length > 0 ? (
                            <dl className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
                              {facts.map(([k, v]) => (
                                <div key={k} className="flex min-w-0 gap-1.5"><dt className="text-muted-foreground">{k}</dt><dd className="min-w-0 truncate font-medium">{v}</dd></div>
                              ))}
                            </dl>
                          ) : <p className="text-sm text-muted-foreground">No details yet</p>;
                        })()}
                        {(() => { const r = nextEquipmentReminder(e, today); return r ? <p className="mt-0.5 text-sm text-muted-foreground" data-testid="equipment-reminder">Next reminder {formatDayLong(r.on)} ({r.label.toLowerCase()} in {r.daysBefore} {r.daysBefore === 1 ? "day" : "days"})</p> : null; })()}
                        {(e.warrantyEndsOn || (e.warrantyDocs?.length ?? 0) > 0) && (
                          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm" data-testid="equipment-warranty">
                            {e.warrantyEndsOn && <span><span className="text-muted-foreground">Warranty {e.warrantyEndsOn < today ? "ended" : "ends"} </span><span className="font-medium">{formatDayLong(e.warrantyEndsOn)}</span></span>}
                            {(e.warrantyDocs ?? []).map((d) => <Link key={d.id} href={warrantyDocHref(d)} className="max-w-48 truncate text-primary hover:underline" data-testid="equipment-warranty-doc">{d.name}</Link>)}
                            <button type="button" onClick={() => setDocsOf(e.id)} className="text-primary hover:underline" aria-label={`Warranty documents for ${e.name}`}>{(e.warrantyDocs?.length ?? 0) > 0 ? "Manage documents" : "Warranty documents"}</button>
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {(e.status === "in_service" || e.status === "in_repair") && (
                          <Button size="sm" variant="outline" aria-label={`Log service for ${e.name}`} onClick={() => { setSaved(list.map((x) => (x.id === e.id ? logService(x, today) : x))); audit("logged service on", e.name, "Equipment", "/app/equipment"); say(`Service logged for ${e.name}.${e.serviceEveryDays ? ` Next one in ${e.serviceEveryDays} days.` : ""}`, list); }}><Wrench /> Log service</Button>
                        )}
                        <Button size="icon-sm" variant="ghost" aria-label={`History of ${e.name}`} title="History" onClick={() => setHistoryOf(e.id)}><History /></Button>
                        <Button size="icon-sm" variant="ghost" aria-label={`Edit ${e.name}`} onClick={() => setEditing(e)}><Pencil /></Button>
                        <Button size="icon-sm" variant="ghost" aria-label={`Delete ${e.name}`} onClick={() => setDeleting(e)}><Trash2 /></Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}

      {docsOf && list.find((e) => e.id === docsOf) && (
        <WarrantyDocumentsDialog
          item={list.find((e) => e.id === docsOf)!} live={!isPreview} onClose={() => setDocsOf(null)}
          onChange={(docs) => { const item = list.find((e) => e.id === docsOf)!; setSaved(list.map((e) => (e.id === docsOf ? { ...e, warrantyDocs: docs } : e))); audit("updated the warranty documents of", item.name, "Equipment", "/app/equipment"); }}
        />
      )}
      <EquipmentHistory item={list.find((e) => e.id === historyOf) ?? null} today={today} onClose={() => setHistoryOf(null)} onSave={(i) => saveHistory(i)} onAdd={(id, ev) => { setSaved(list.map((e) => (e.id === id ? withEvent(e, ev) : e))); audit("added a history line to", list.find((e) => e.id === id)?.name ?? "equipment", "Equipment", "/app/equipment"); }} />
      <EquipmentDialog people={people ?? []} draft={editing === "new" ? draft : undefined} open={editing !== null} item={editing && editing !== "new" ? editing : null} onClose={() => setEditing(null)} onSave={save} />
      <ConfirmDialog
        open={!!deleting} title="Delete equipment?" description={<>{deleting?.name} will be removed. Mark it retired instead to keep the record.</>}
        onCancel={() => setDeleting(null)}
        onConfirm={() => { if (deleting) { const before = list; setSaved(list.filter((e) => e.id !== deleting.id)); audit("deleted", deleting.name, "Equipment", "/app/equipment"); say(`${deleting.name} deleted.`, before); } setDeleting(null); }}
      />
      <ConfirmDialog
        open={bulkDelete} title={`Delete ${sel.size} item${sel.size === 1 ? "" : "s"}?`} description="They will be removed. You can undo right after."
        onCancel={() => setBulkDelete(false)}
        onConfirm={() => { const before = list; setSaved(list.filter((e) => !sel.has(e.id))); audit("deleted", `${sel.size} equipment items`, "Equipment", "/app/equipment"); say(`${sel.size} items deleted.`, before); sel.clear(); setBulkDelete(false); }}
      />
    </div>
  );
}
