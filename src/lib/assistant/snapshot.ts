import type { Contact } from "@/lib/contacts/types";
import type { Person } from "@/lib/people/types";
import type { PaperworkDoc } from "@/lib/paperwork/types";
import { credentialSummary } from "@/lib/people/logic";
import type { DashboardSources } from "@/lib/dashboard/logic";
import { daysBetween, isDay } from "@/lib/dates";
import { daysOverdue, invoiceState } from "@/lib/invoices/logic";
import { licenseStatus } from "@/lib/licenses/logic";
import { projectHealth } from "@/lib/projects/logic";

/**
 * What Addy may READ about the business, so she can answer "which licenses expire next month?" or "who owes us money?".
 *
 * The browser already holds the owner's records (under that person's own access), so it sends a trimmed copy with each
 * message. It carries names, dates, statuses and amounts only: no email addresses, phone numbers, tax IDs, license or
 * serial numbers, notes, payment details or document text. Claude never receives the whole snapshot: it asks for rows
 * through `find_records` and `workspace_overview` and gets back a few at a time. Everything here is read-only and pure.
 */
export const SNAPSHOT_KINDS = ["license", "vendor", "equipment", "invoice", "contact", "project", "task", "person", "paperwork"] as const;
export type SnapshotKind = (typeof SNAPSHOT_KINDS)[number];

/** Rows kept per kind. The soonest-dated ones are kept first; `totals` says how many exist, so Addy can say a list is partial. */
export const MAX_ROWS_PER_KIND = 60;
const MAX_NAME = 80;
const MAX_SHORT = 60;
const MAX_STATUS = 20;

export interface SnapRow {
  kind: SnapshotKind;
  name: string;
  /** Who it belongs to or is for: the client, company, holder or assignee. */
  who: string;
  /** A plain status such as expired, expiring, overdue, paid or on_track. */
  status: string;
  /** The date that matters (expiry, due, next service), `YYYY-MM-DD`, or null. */
  date: string | null;
  /** Dollars, for invoices. */
  amount: number | null;
  /** One short detail: a category, the project a task belongs to. */
  extra: string;
}

export interface Snapshot { rows: SnapRow[]; totals: Record<SnapshotKind, number> }

const clip = (v: unknown, max: number): string => (typeof v === "string" ? v.replace(/[\u0000-\u001f]+/g, " ").trim().slice(0, max) : "");

const emptyTotals = (): Record<SnapshotKind, number> => ({ license: 0, vendor: 0, equipment: 0, invoice: 0, contact: 0, project: 0, task: 0, person: 0, paperwork: 0 });

const soonest = (a: SnapRow, b: SnapRow) => (a.date ?? "9999-99-99").localeCompare(b.date ?? "9999-99-99") || a.name.localeCompare(b.name);

/** Builds the trimmed copy of the owner's records. Run in the browser, where the records are. */
export function buildSnapshot(src: DashboardSources & { contacts?: Contact[]; people?: Person[]; paperwork?: PaperworkDoc[] }, today: string): Snapshot {
  const byKind: Record<SnapshotKind, SnapRow[]> = { license: [], vendor: [], equipment: [], invoice: [], contact: [], project: [], task: [], person: [], paperwork: [] };
  const row = (r: Partial<SnapRow> & { kind: SnapshotKind; name: string }): SnapRow => ({
    kind: r.kind, name: clip(r.name, MAX_NAME), who: clip(r.who, MAX_SHORT), status: clip(r.status, MAX_STATUS),
    date: r.date && isDay(r.date) ? r.date : null, amount: typeof r.amount === "number" && Number.isFinite(r.amount) ? r.amount : null, extra: clip(r.extra, MAX_SHORT),
  });

  for (const l of src.licenses) byKind.license.push(row({ kind: "license", name: l.name, who: l.holder || l.issuer, status: licenseStatus(l, today), date: l.expiresOn, extra: l.category }));
  for (const v of src.vendors) {
    const docDates = v.documents.filter((d) => d.required && d.expiresOn).map((d) => d.expiresOn as string).sort();
    byKind.vendor.push(row({ kind: "vendor", name: v.name, who: v.contactName, status: v.status, date: docDates[0] ?? v.contractEndsOn ?? null, extra: v.category }));
  }
  for (const e of src.equipment ?? []) {
    const dates = [e.nextServiceOn, e.nextInspectionOn].filter((d): d is string => !!d).sort();
    byKind.equipment.push(row({ kind: "equipment", name: e.name, who: e.assignedTo || e.location, status: e.status, date: dates[0] ?? null, extra: e.type }));
  }
  for (const i of src.invoices) {
    const state = invoiceState(i, today);
    byKind.invoice.push(row({ kind: "invoice", name: `${i.number} ${i.client}`, who: i.client, status: state, date: i.status === "sent" ? i.dueOn : null, amount: i.amountCents / 100, extra: i.status === "sent" && daysOverdue(i, today) > 0 ? `${daysOverdue(i, today)} days overdue` : "" }));
  }
  for (const c of src.contacts ?? []) byKind.contact.push(row({ kind: "contact", name: c.name, who: c.company, status: "", extra: c.category }));
  for (const p of src.people ?? []) {
    // Credentials are licenses linked to the person; the row carries their soonest expiry and how many need attention (former people raise none).
    const c = p.status === "active" ? credentialSummary(p, src.licenses, today) : null;
    const attention = c ? c.expired + c.expiring : 0;
    byKind.person.push(row({ kind: "person", name: p.name, who: p.role, status: p.status, date: c?.nextExpiry?.on ?? null, extra: attention ? `${attention} credential${attention === 1 ? "" : "s"} need attention` : p.kind }));
  }
  for (const p of src.projects) {
    byKind.project.push(row({ kind: "project", name: p.name, who: p.client, status: projectHealth(p, today), date: p.dueOn }));
    for (const t of p.tasks) if (!t.done) byKind.task.push(row({ kind: "task", name: t.title, who: t.assignee ?? "", status: "open", date: t.dueOn ?? null, extra: p.name }));
  }

  // Scanned paperwork: its name and where it stands, never what was written on it.
  for (const d of src.paperwork ?? []) byKind.paperwork.push(row({ kind: "paperwork", name: d.name, status: d.status, date: d.createdOn, extra: d.category }));

  const totals = emptyTotals();
  const rows: SnapRow[] = [];
  for (const k of SNAPSHOT_KINDS) {
    totals[k] = byKind[k].length;
    rows.push(...byKind[k].sort(soonest).slice(0, MAX_ROWS_PER_KIND));
  }
  return { rows, totals };
}

/** Checks what a browser sent: right shape, short strings, bounded size. Anything else is dropped, never trusted. */
export function sanitizeSnapshot(raw: unknown): Snapshot | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as { rows?: unknown; totals?: unknown };
  if (!Array.isArray(r.rows)) return null;
  const rows: SnapRow[] = [];
  const seen = emptyTotals();
  for (const item of r.rows.slice(0, MAX_ROWS_PER_KIND * SNAPSHOT_KINDS.length)) {
    const x = (item ?? {}) as Record<string, unknown>;
    const kind = SNAPSHOT_KINDS.find((k) => k === x.kind);
    const name = clip(x.name, MAX_NAME);
    if (!kind || !name || seen[kind] >= MAX_ROWS_PER_KIND) continue;
    seen[kind]++;
    rows.push({
      kind, name, who: clip(x.who, MAX_SHORT), status: clip(x.status, MAX_STATUS),
      date: typeof x.date === "string" && isDay(x.date) ? x.date : null,
      amount: typeof x.amount === "number" && Number.isFinite(x.amount) ? Math.round(x.amount * 100) / 100 : null,
      extra: clip(x.extra, MAX_SHORT),
    });
  }
  const totals = emptyTotals();
  const t = (r.totals ?? {}) as Record<string, unknown>;
  for (const k of SNAPSHOT_KINDS) totals[k] = Math.max(seen[k], typeof t[k] === "number" && Number.isFinite(t[k]) ? Math.min(Math.floor(t[k] as number), 100_000) : 0);
  return { rows, totals };
}

export const MAX_FIND_ROWS = 15;
const DEFAULT_FIND_ROWS = 10;

const OWED_STATES = ["overdue", "due_today", "due_soon", "upcoming"];
export interface FindArgs { kind?: string; query?: string; status?: string; due_within_days?: number; limit?: number }
export interface FoundRow { kind: SnapshotKind; name: string; who: string; status: string; date: string | null; days_from_today: number | null; amount: number | null; detail: string }
export interface FindResult { matches: number; shown: number; rows: FoundRow[]; note?: string }

/** The read-only lookup Claude uses. Every word of `query` must appear in the row; `due_within_days` keeps dated rows on or before that many days from today (overdue ones included). */
export function findRecords(snap: Snapshot, args: FindArgs, today: string): FindResult {
  const kind = SNAPSHOT_KINDS.find((k) => k === String(args.kind ?? "").toLowerCase());
  const words = clip(args.query, 120).toLowerCase().split(/\s+/).filter(Boolean);
  const status = clip(args.status, MAX_STATUS).toLowerCase();
  const within = typeof args.due_within_days === "number" && Number.isFinite(args.due_within_days) ? Math.min(Math.max(Math.floor(args.due_within_days), 0), 3650) : null;
  const limit = Math.min(Math.max(Math.floor(Number(args.limit) || DEFAULT_FIND_ROWS), 1), MAX_FIND_ROWS);

  // "Unpaid" (or owed, outstanding, or "open" on invoices) means every invoice still owed, whatever its due date, not one exact status.
  const owedWord = ["unpaid", "owed", "outstanding"].includes(status) || (status === "open" && kind === "invoice");
  const matched = snap.rows.filter((r) => {
    if (kind && r.kind !== kind) return false;
    if (owedWord ? !(r.kind === "invoice" && OWED_STATES.includes(r.status)) : status && r.status.toLowerCase() !== status) return false;
    if (within !== null && (!r.date || daysBetween(today, r.date) > within)) return false;
    const hay = `${r.name} ${r.who} ${r.extra} ${r.status}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  }).sort(soonest);

  const rows = matched.slice(0, limit).map((r): FoundRow => ({
    kind: r.kind, name: r.name, who: r.who, status: r.status, date: r.date, days_from_today: r.date ? daysBetween(today, r.date) : null,
    amount: r.amount, detail: r.extra,
  }));
  const partial = SNAPSHOT_KINDS.filter((k) => (!kind || k === kind) && snap.totals[k] > snap.rows.filter((r) => r.kind === k).length);
  const note = partial.length ? `Only the ${MAX_ROWS_PER_KIND} soonest-dated ${partial.join(", ")} records are searchable, so this list may be incomplete. Say so.` : undefined;
  return { matches: matched.length, shown: rows.length, rows, ...(note ? { note } : {}) };
}

/** Counts and the few headline numbers an owner usually asks about first. */
export function workspaceOverview(snap: Snapshot, today: string): Record<string, unknown> {
  const rows = (k: SnapshotKind) => snap.rows.filter((r) => r.kind === k);
  const owed = rows("invoice").filter((r) => OWED_STATES.includes(r.status));
  const overdue = owed.filter((r) => r.status === "overdue");
  const sum = (list: SnapRow[]) => Math.round(list.reduce((s, r) => s + (r.amount ?? 0), 0) * 100) / 100;
  const dueWithin = (list: SnapRow[], n: number) => list.filter((r) => r.date && daysBetween(today, r.date) >= 0 && daysBetween(today, r.date) <= n).length;
  const partial = SNAPSHOT_KINDS.some((k) => snap.totals[k] > rows(k).length);
  return {
    totals: snap.totals,
    licenses: { expired: rows("license").filter((r) => r.status === "expired").length, expiring_within_30_days: rows("license").filter((r) => r.status === "expiring").length },
    invoices: { unpaid_count: owed.length, unpaid_total: sum(owed), overdue_count: overdue.length, overdue_total: sum(overdue) },
    tasks: { open: snap.totals.task, due_within_7_days: dueWithin(rows("task"), 7) },
    equipment: { service_or_inspection_due_within_30_days: dueWithin(rows("equipment"), 30) },
    ...(partial ? { note: `Figures cover the ${MAX_ROWS_PER_KIND} soonest-dated records of a kind; totals show how many exist. Say so if it matters.` } : {}),
  };
}
