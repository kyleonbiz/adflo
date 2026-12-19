import { daysBetween } from "@/lib/dates";
import { contactDuplicates, summarize as contactSummary } from "@/lib/contacts/logic";
import type { Contact } from "@/lib/contacts/types";
import type { DashboardSources } from "@/lib/dashboard/logic";
import { formatBytes } from "@/lib/dms/validation";
import { CATEGORY_LABELS, type DocumentRecord } from "@/lib/dms/types";
import { summarize as formSummary } from "@/lib/forms/logic";
import type { FormTemplate, Submission } from "@/lib/forms/types";
import { daysOverdue, formatMoney, invoiceState, summarize as invoiceSummary } from "@/lib/invoices/logic";
import { licenseStatus, missingDocuments, daysLeft, summarize as licenseSummary } from "@/lib/licenses/logic";
import { LICENSE_CATEGORIES, RENEWAL_STAGES } from "@/lib/licenses/types";
import { MODULES, moduleHref } from "@/lib/modules/registry";
import { isGeneral, progress, projectHealth, summarize as projectSummary } from "@/lib/projects/logic";
import { PROJECT_STATUSES } from "@/lib/projects/types";
import { statusLabel, summarize as equipmentSummary, typeLabel } from "@/lib/equipment/logic";
import { EQUIPMENT_STATUSES, EQUIPMENT_TYPES } from "@/lib/equipment/types";
import { isToRepay, paidWithLabel, summarize as expenseSummary } from "@/lib/expenses/logic";
import { isLow, isOut, summarize as supplySummary, toBuy } from "@/lib/supplies/logic";
import type { Supply } from "@/lib/supplies/types";
import { STATUS_LABEL as VENDOR_STATUS, onboardingProgress, summarize as vendorSummary } from "@/lib/vendors/logic";

/** Everything the reports read: the dashboard's records plus the contacts, forms and documents. */
export interface ReportSources extends DashboardSources {
  contacts: Contact[];
  forms: FormTemplate[];
  submissions: Submission[];
  documents: DocumentRecord[];
}

export const emptySources = (): ReportSources => ({
  invoices: [], licenses: [], projects: [], vendors: [], contacts: [], forms: [], submissions: [], documents: [], expenses: [], supplies: [],
});

export type ReportTone = "neutral" | "warning" | "danger";
export interface ReportMetric { label: string; value: string; tone: ReportTone; note?: string }
export interface ReportRow { label: string; value: number; display?: string }
export interface ReportBreakdown { title: string; rows: ReportRow[] }
export interface ReportTable { headers: string[]; rows: (string | number)[][] }

/** Plain data (no functions), so it can cross from a server component to the client. */
export interface ModuleReport {
  id: string;
  name: string;
  href: string;
  /** How many records the report covers. Zero shows the empty state. */
  count: number;
  noun: string;
  metrics: ReportMetric[];
  breakdowns: ReportBreakdown[];
  table: ReportTable;
}

const TOP = 10;
const tone = (n: number, t: ReportTone): ReportTone => (n > 0 ? t : "neutral");

/** Counts items by label, biggest first; `order` pins a fixed order (zero counts left out). */
function tally<T>(items: T[], label: (item: T) => string, order?: string[]): ReportRow[] {
  const counts = new Map<string, number>();
  for (const item of items) counts.set(label(item), (counts.get(label(item)) ?? 0) + 1);
  const rows = [...counts].map(([l, value]) => ({ label: l, value }));
  if (order) return rows.sort((a, b) => order.indexOf(a.label) - order.indexOf(b.label));
  return rows.sort((a, b) => b.value - a.value || a.label.localeCompare(b.label)).slice(0, TOP);
}

/** Sums `amount` by label, biggest first. */
function sumBy<T>(items: T[], label: (item: T) => string, amount: (item: T) => number, display: (n: number) => string): ReportRow[] {
  const sums = new Map<string, number>();
  for (const item of items) sums.set(label(item), (sums.get(label(item)) ?? 0) + amount(item));
  return [...sums].map(([l, value]) => ({ label: l, value, display: display(value) })).sort((a, b) => b.value - a.value || a.label.localeCompare(b.label)).slice(0, TOP);
}

const label = <T extends { value: string; label: string }>(list: readonly T[], value: string) => list.find((x) => x.value === value)?.label ?? value;

const INVOICE_STATE: Record<string, string> = {
  draft: "Draft", upcoming: "Upcoming", due_soon: "Due soon", due_today: "Due today", overdue: "Overdue", paid: "Paid", void: "Void",
};
const INVOICE_ORDER = ["Overdue", "Due today", "Due soon", "Upcoming", "Draft", "Paid", "Void"];
const LICENSE_STATUS: Record<string, string> = { active: "Active", renewal_window: "Renewal open", expiring: "Expiring", expired: "Expired" };
const LICENSE_ORDER = ["Expired", "Expiring", "Renewal open", "Active"];
const HEALTH: Record<string, string> = { completed: "Completed", on_hold: "On hold", planning: "Planning", late: "Late", at_risk: "At risk", on_track: "On track" };
const HEALTH_ORDER = ["Late", "At risk", "On track", "Planning", "On hold", "Completed"];
const SUBMISSION_STATUS: Record<string, string> = { new: "New", done: "Done" };
const SUBMISSION_ORDER = ["New", "Done"];
const day = (iso: string | null | undefined) => (iso ? iso.slice(0, 10) : "");

function invoices(src: ReportSources, today: string): Omit<ModuleReport, "id" | "name" | "href"> {
  const s = invoiceSummary(src.invoices, today);
  const live = src.invoices.filter((i) => i.status !== "void");
  return {
    count: src.invoices.length, noun: "invoices",
    metrics: [
      { label: "Outstanding", value: formatMoney(s.outstandingCents), tone: "neutral" },
      { label: "Overdue", value: String(s.overdueCount), tone: tone(s.overdueCount, "danger"), note: s.overdueCount ? formatMoney(s.overdueCents) : undefined },
      { label: "Due within a week", value: String(s.dueSoonCount), tone: tone(s.dueSoonCount, "warning") },
      { label: "Paid this month", value: formatMoney(s.paidThisMonthCents), tone: "neutral" },
    ],
    breakdowns: [
      { title: "Invoices by status", rows: tally(src.invoices, (i) => INVOICE_STATE[invoiceState(i, today)], INVOICE_ORDER) },
      { title: "Billed by client", rows: sumBy(live, (i) => i.client, (i) => i.amountCents, formatMoney) },
    ],
    table: {
      headers: ["Number", "Client", "Amount", "Issued", "Due", "Status", "Days overdue"],
      rows: src.invoices.map((i) => [i.number, i.client, (i.amountCents / 100).toFixed(2), i.issuedOn, i.dueOn, INVOICE_STATE[invoiceState(i, today)], daysOverdue(i, today)]),
    },
  };
}

function licenses(src: ReportSources, today: string): Omit<ModuleReport, "id" | "name" | "href"> {
  const s = licenseSummary(src.licenses, today);
  return {
    count: src.licenses.length, noun: "licenses",
    metrics: [
      { label: "Licenses", value: String(s.total), tone: "neutral" },
      { label: "Expired", value: String(s.expired), tone: tone(s.expired, "danger") },
      { label: "Expiring soon", value: String(s.expiring), tone: tone(s.expiring, "warning") },
      { label: "Missing documents", value: String(s.missingDocuments), tone: tone(s.missingDocuments, "warning") },
    ],
    breakdowns: [
      { title: "Licenses by status", rows: tally(src.licenses, (l) => LICENSE_STATUS[licenseStatus(l, today)], LICENSE_ORDER) },
      { title: "Licenses by type", rows: tally(src.licenses, (l) => label(LICENSE_CATEGORIES, l.category)) },
    ],
    table: {
      headers: ["Name", "Type", "Issuer", "Expires", "Days left", "Status", "Renewal", "Missing documents", "Warranty ends"],
      rows: [...src.licenses].sort((a, b) => a.expiresOn.localeCompare(b.expiresOn)).map((l) => [
        l.name, label(LICENSE_CATEGORIES, l.category), l.issuer, l.expiresOn, daysLeft(l, today), LICENSE_STATUS[licenseStatus(l, today)],
        label(RENEWAL_STAGES, l.stage), missingDocuments(l), l.warrantyEndsOn ?? "",
      ]),
    },
  };
}

function vendors(src: ReportSources, today: string): Omit<ModuleReport, "id" | "name" | "href"> {
  const s = vendorSummary(src.vendors, today);
  return {
    count: src.vendors.length, noun: "vendors",
    metrics: [
      { label: "Vendors", value: String(s.vendors), tone: "neutral" },
      { label: "Active", value: String(s.active), tone: "neutral" },
      { label: "Onboarding", value: String(s.onboarding), tone: tone(s.onboarding, "warning") },
      { label: "Document issues", value: String(s.documentIssues), tone: tone(s.documentIssues, "warning") },
    ],
    breakdowns: [
      { title: "Vendors by status", rows: tally(src.vendors, (v) => VENDOR_STATUS[v.status], Object.values(VENDOR_STATUS)) },
      { title: "Vendors by category", rows: tally(src.vendors, (v) => v.category) },
    ],
    table: {
      headers: ["Name", "Category", "Status", "Contact", "Email", "Required documents received", "Required documents"],
      rows: src.vendors.map((v) => { const p = onboardingProgress(v, today); return [v.name, v.category, VENDOR_STATUS[v.status], v.contactName, v.email, p.done, p.total]; }),
    },
  };
}

function equipment(src: ReportSources, today: string): Omit<ModuleReport, "id" | "name" | "href"> {
  const list = src.equipment ?? [];
  const s = equipmentSummary(list, today);
  return {
    count: list.length, noun: "items",
    metrics: [
      { label: "Items tracked", value: String(s.total), tone: "neutral" },
      { label: "In service", value: String(s.inService), tone: "neutral" },
      { label: "Needs attention", value: String(s.attention), tone: tone(s.attention, "danger") },
      { label: "Due in 30 days", value: String(s.dueSoon), tone: tone(s.dueSoon, "warning") },
    ],
    breakdowns: [
      { title: "Equipment by type", rows: tally(list, (e) => typeLabel(e.type), EQUIPMENT_TYPES.map((t) => t.label)) },
      { title: "Equipment by status", rows: tally(list, (e) => statusLabel(e.status), EQUIPMENT_STATUSES.map((t) => t.label)) },
    ],
    table: {
      headers: ["Name", "Type", "Identifier", "Status", "Assigned to", "Location", "Next service", "Next inspection", "Warranty ends"],
      rows: list.map((e) => [e.name, typeLabel(e.type), e.identifier, statusLabel(e.status), e.assignedTo, e.location, e.nextServiceOn ?? "", e.nextInspectionOn ?? "", e.warrantyEndsOn ?? ""]),
    },
  };
}

function contacts(src: ReportSources, today: string): Omit<ModuleReport, "id" | "name" | "href"> {
  const s = contactSummary(src.contacts, today, contactDuplicates(src.contacts));
  return {
    count: src.contacts.length, noun: "contacts",
    metrics: [
      { label: "Contacts", value: String(s.total), tone: "neutral" },
      { label: "Possible duplicates", value: String(s.duplicatePairs), tone: tone(s.duplicatePairs, "warning") },
      { label: "Missing email", value: String(s.missingEmail), tone: tone(s.missingEmail, "warning") },
      { label: "Not contacted in 90 days", value: String(s.stale), tone: tone(s.stale, "warning") },
    ],
    breakdowns: [
      { title: "Contacts by category", rows: tally(src.contacts, (c) => c.category) },
      { title: "Contacts by company", rows: tally(src.contacts.filter((c) => c.company), (c) => c.company) },
    ],
    table: {
      headers: ["Name", "Company", "Category", "Email", "Phone", "Last contacted"],
      rows: src.contacts.map((c) => [c.name, c.company, c.category, c.email, c.phone, c.lastContacted]),
    },
  };
}

function projects(src: ReportSources, today: string): Omit<ModuleReport, "id" | "name" | "href"> {
  const s = projectSummary(src.projects, today);
  const list = src.projects.filter((p) => !isGeneral(p)); // the built-in bucket for standalone tasks is not a project
  const open = src.projects.filter((p) => p.status !== "completed" && p.status !== "on_hold").flatMap((p) => p.tasks.filter((t) => !t.done));
  return {
    count: list.length, noun: "projects",
    metrics: [
      { label: "Active projects", value: String(s.activeProjects), tone: "neutral" },
      { label: "Open tasks", value: String(s.openTasks), tone: "neutral" },
      { label: "Overdue tasks", value: String(s.overdueTasks), tone: tone(s.overdueTasks, "danger") },
      { label: "Done this month", value: String(s.completedThisMonth), tone: "neutral" },
    ],
    breakdowns: [
      { title: "Projects by health", rows: tally(list, (p) => HEALTH[projectHealth(p, today)], HEALTH_ORDER) },
      { title: "Projects by status", rows: tally(list, (p) => label(PROJECT_STATUSES, p.status), PROJECT_STATUSES.map((x) => x.label)) },
      { title: "Open tasks by person", rows: tally(open, (t) => t.assignee || "Unassigned") },
    ],
    table: {
      headers: ["Project", "Client", "Status", "Health", "Tasks done", "Tasks", "Due"],
      rows: list.map((p) => { const g = progress(p); return [p.name, p.client, label(PROJECT_STATUSES, p.status), HEALTH[projectHealth(p, today)], g.done, g.total, p.dueOn]; }),
    },
  };
}

function forms(src: ReportSources): Omit<ModuleReport, "id" | "name" | "href"> {
  const s = formSummary(src.forms, src.submissions);
  const names = new Map(src.forms.map((f) => [f.id, f.name]));
  const mine = src.submissions.filter((x) => names.has(x.formId));
  return {
    count: mine.length, noun: "responses",
    metrics: [
      { label: "Forms", value: String(s.forms), tone: "neutral" },
      { label: "Times sent", value: String(s.sent), tone: "neutral" },
      { label: "Responses", value: String(s.responses), tone: "neutral" },
      { label: "New responses", value: String(s.unread), tone: tone(s.unread, "warning") },
    ],
    breakdowns: [
      { title: "Responses by status", rows: tally(mine, (x) => SUBMISSION_STATUS[x.status], SUBMISSION_ORDER) },
      { title: "Responses by form", rows: tally(mine, (x) => names.get(x.formId)!) },
    ],
    table: {
      headers: ["Form", "Received on", "From", "Status"],
      rows: [...mine].sort((a, b) => b.submittedOn.localeCompare(a.submittedOn)).map((x) => [names.get(x.formId)!, x.submittedOn, x.submittedBy, SUBMISSION_STATUS[x.status]]),
    },
  };
}

function expenses(src: ReportSources, today: string): Omit<ModuleReport, "id" | "name" | "href"> {
  const list = src.expenses ?? [];
  const s = expenseSummary(list, today);
  const month = (e: { on: string }) => e.on.slice(0, 7);
  return {
    count: list.length, noun: "expenses",
    metrics: [
      { label: "Spent this month", value: formatMoney(s.monthCents), tone: "neutral" },
      { label: "Expenses recorded", value: String(s.count), tone: "neutral" },
      { label: "Missing receipts", value: String(s.missingReceipts), tone: tone(s.missingReceipts, "warning") },
      { label: "To repay", value: formatMoney(s.toRepayCents), tone: tone(s.toRepayCount, "warning"), note: s.toRepayCount ? `${s.toRepayCount} paid with personal money` : undefined },
    ],
    breakdowns: [
      { title: "Spending by category", rows: sumBy(list, (e) => e.category, (e) => e.amountCents, formatMoney) },
      { title: "Spending by vendor", rows: sumBy(list, (e) => e.vendor || "No vendor", (e) => e.amountCents, formatMoney) },
      { title: "Spending by month", rows: sumBy(list, month, (e) => e.amountCents, formatMoney).sort((a, b) => b.label.localeCompare(a.label)) },
    ],
    table: {
      headers: ["Date", "Vendor", "Category", "Amount", "Paid with", "Job or project", "Receipt on file", "Repaid on", "To repay"],
      rows: [...list].sort((a, b) => b.on.localeCompare(a.on)).map((e) => [e.on, e.vendor, e.category, (e.amountCents / 100).toFixed(2), paidWithLabel(e.paidWith), e.job, e.receipt ? "Yes" : "No", e.repaidOn ?? "", isToRepay(e) ? "Yes" : "No"]),
    },
  };
}

const SUPPLY_STATE = (x: Supply) => (isOut(x) ? "Out of stock" : isLow(x) ? "Running low" : "Stocked");
const SUPPLY_ORDER = ["Out of stock", "Running low", "Stocked"];

function supplies(src: ReportSources): Omit<ModuleReport, "id" | "name" | "href"> {
  const list = src.supplies ?? [];
  const s = supplySummary(list);
  return {
    count: list.length, noun: "supplies",
    metrics: [
      { label: "Inventory tracked", value: String(s.count), tone: "neutral" },
      { label: "Running low", value: String(s.low - s.out), tone: tone(s.low - s.out, "warning") },
      { label: "Out of stock", value: String(s.out), tone: tone(s.out, "danger") },
      { label: "To reorder", value: String(list.filter(isLow).length), tone: tone(list.filter(isLow).length, "warning") },
    ],
    breakdowns: [
      { title: "Inventory by status", rows: tally(list, SUPPLY_STATE, SUPPLY_ORDER) },
      { title: "Inventory by category", rows: tally(list, (x) => x.category) },
      { title: "Inventory by location", rows: tally(list.filter((x) => x.location), (x) => x.location) },
    ],
    table: {
      headers: ["Name", "Category", "On hand", "Reorder at", "Buy up to", "Status", "Location", "Supplier", "Last counted"],
      rows: [...list].sort((a, b) => SUPPLY_ORDER.indexOf(SUPPLY_STATE(a)) - SUPPLY_ORDER.indexOf(SUPPLY_STATE(b)) || a.name.localeCompare(b.name))
        .map((x) => [x.name, x.category, x.onHand, x.reorderAt, isLow(x) ? x.onHand + toBuy(x) : "", SUPPLY_STATE(x), x.location, x.supplier, x.countedOn]),
    },
  };
}

const EXPIRING_DOC_DAYS = 30;

function documents(src: ReportSources, today: string): Omit<ModuleReport, "id" | "name" | "href"> {
  const docs = src.documents.filter((d) => !d.deletedAt && d.status === "ready");
  const expiring = docs.filter((d) => d.expiresAt && daysBetween(today, day(d.expiresAt)) <= EXPIRING_DOC_DAYS);
  const expired = expiring.filter((d) => day(d.expiresAt) < today).length;
  return {
    count: docs.length, noun: "documents",
    metrics: [
      { label: "Files", value: String(docs.length), tone: "neutral" },
      { label: "Storage used", value: formatBytes(docs.reduce((n, d) => n + d.sizeBytes, 0)), tone: "neutral" },
      { label: "Expiring in 30 days", value: String(expiring.length - expired), tone: tone(expiring.length - expired, "warning") },
      { label: "Expired", value: String(expired), tone: tone(expired, "danger") },
    ],
    breakdowns: [
      { title: "Files by type", rows: tally(docs, (d) => CATEGORY_LABELS[d.category]) },
      { title: "Uploaded by", rows: tally(docs, (d) => d.uploadedByName) },
    ],
    table: {
      headers: ["Name", "Type", "Size", "Uploaded by", "Uploaded", "Expires"],
      rows: docs.map((d) => [d.displayName, CATEGORY_LABELS[d.category], formatBytes(d.sizeBytes), d.uploadedByName, day(d.createdAt), day(d.expiresAt)]),
    },
  };
}

const BUILDERS: Partial<Record<string, (src: ReportSources, today: string) => Omit<ModuleReport, "id" | "name" | "href">>> = {
  documents, invoices, licenses, vendors, equipment, expenses, supplies, crm: contacts, projects, forms,
};

/** Expenses and Supplies are menu items beside the modules, not catalogue modules, but each has its own report, placed after Equipment. */
type CatalogueEntry = (typeof MODULES)[number];
const entry = (id: string, name: string, slug: string): CatalogueEntry => ({ id, number: "", name, slug, status: "available", summary: "" });
const CATALOGUE: readonly CatalogueEntry[] = MODULES.flatMap((m) => (m.id === "equipment" ? [m, entry("expenses", "Expenses", "expenses"), entry("supplies", "Inventory", "supplies")] : [m]));

/** One report per module that holds records, in catalogue order. */
export function buildReports(src: ReportSources, today: string, base: "/app" = "/app"): ModuleReport[] {
  return CATALOGUE.flatMap((m) => {
    const build = BUILDERS[m.id];
    const href = moduleHref(m, base);
    return build && href ? [{ id: m.id, name: m.name, href, ...build(src, today) }] : [];
  });
}
