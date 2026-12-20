import { addDays, addMonths, daysBetween, formatDayLong, isDay } from "@/lib/dates";
import { formatMoney, invoiceState, summarize as invoiceSummary } from "@/lib/invoices/logic";
import { equipmentAlerts, WARRANTY_SOON_DAYS } from "@/lib/equipment/logic";
import type { Equipment } from "@/lib/equipment/types";
import { summarize as expenseSummary } from "@/lib/expenses/logic";
import type { Expense } from "@/lib/expenses/types";
import type { Invoice } from "@/lib/invoices/types";
import { compliance, daysLeft, licenseStatus, needsReview, summarize as licenseSummary } from "@/lib/licenses/logic";
import type { License, LicenseStatus } from "@/lib/licenses/types";
import { summarize as projectSummary, taskAlerts } from "@/lib/projects/logic";
import type { Project } from "@/lib/projects/types";
import { isLow, isOut, summarize as supplySummary } from "@/lib/supplies/logic";
import type { Supply } from "@/lib/supplies/types";
import { docState, hasDocumentIssues, needsAttention as vendorsNeedingAttention, onboardingProgress } from "@/lib/vendors/logic";
import type { Vendor } from "@/lib/vendors/types";

/** Everything the dashboard reads. It is empty until the services are stored in the database; fill `loadDashboardSources` for the database. */
export interface DashboardSources {
  invoices: Invoice[];
  licenses: License[];
  projects: Project[];
  vendors: Vendor[];
  /** Equipment and assets (optional: older callers pass none). */
  equipment?: Equipment[];
  /** Expenses and receipts (optional: older callers pass none). */
  expenses?: Expense[];
  /** Supplies kept on hand (optional: older callers pass none). */
  supplies?: Supply[];
}

export type Severity = "critical" | "warning" | "info";
export type Area = "Invoices" | "Licenses" | "Vendors" | "Tasks" | "Documents" | "Equipment" | "Expenses" | "Supplies" | "Warranties" | "Support";

/** One headline card: a number, where it links, and a one-line status under it. */
export interface Kpi {
  id: "money" | "tasks" | "attention";
  label: string;
  value: string;
  href: string;
  /** The line under the number: what is wrong (`bad`), worth a look (`warn`) or fine (`good`). */
  note: { tone: "good" | "warn" | "bad"; text: string };
}
/** Open work in a service, and how much of it needs attention: one pair of bars in the overview chart. */
export interface WorkloadRow { label: string; open: number; attention: number }
/** How much falls due on one of the next seven days (anything already late counts on today). */
export interface UpcomingDay { day: string; label: string; count: number }
export interface AttentionItem { id: string; area: Area; severity: Severity; label: string; text: string; href: string }
/** Plain data (no functions or dates), so a server component can hand it to the client dashboard. */
/** The Licenses & Renewals tab on the dashboard: how many are in each state, and which expire next. */
export interface LicensesPanel {
  total: number;
  active: number;
  renewalOpen: number;
  expiringSoon: number;
  expired: number;
  /** Share of licenses that are not expired and have every required document, 0 to 100. */
  inGoodStanding: number;
  missingDocuments: number;
  /** The licenses that expire soonest (already expired ones first), at most six. */
  next: { id: string; name: string; expiresOn: string; daysLeft: number; status: "active" | "renewal_window" | "expiring" | "expired" }[];
}

/** Warranties on the dashboard's Licenses & Renewals tab: those on equipment and assets and those recorded on a license. */
export interface WarrantiesPanel {
  total: number;
  /** Ending within the warranty reminder window (60 days). */
  endingSoon: number;
  /** The warranties that end next (already ended ones are left out), at most six. */
  next: { id: string; name: string; source: "Equipment" | "License"; endsOn: string; daysLeft: number; href: string }[];
}

/** Credentials on the dashboard's Credentials tab: licenses and certifications linked to a person on the team. */
export interface CredentialsPanel {
  total: number;
  expired: number;
  expiring: number;
  /** The credentials that expire next (expired ones first), at most six. */
  next: { id: string; name: string; holder: string; expiresOn: string; daysLeft: number; status: LicenseStatus; href: string }[];
}

/** Invoices by where they stand today: one slice of the donut and one tile each. */
export interface InvoicesPanel {
  total: number;
  /** In the order they are drawn; states with none are still listed so the tiles stay put. */
  states: { id: "draft" | "upcoming" | "due_soon" | "due_today" | "overdue" | "paid"; label: string; count: number; cents: number }[];
  outstandingCents: number;
}

/** How ready the vendors' paperwork is: the share of active vendors with every required document in and current. */
export interface VendorsPanel {
  total: number;
  active: number;
  onboarding: number;
  /** Share of active vendors with every required document received and not expired, 0 to 100. */
  paperworkReady: number;
  /** Share of active vendors with a document that is expiring or expired, 0 to 100. */
  needAttention: number;
  /** Share of active vendors with a required document still missing, 0 to 100. */
  missingDocs: number;
  needAttentionCount: number;
  missingCount: number;
}

/** Money in (invoices paid) and money out (expenses) over the last six months, on the day each was paid or spent. */
export interface MoneyPanel {
  incomeCents: number;
  expenseCents: number;
  outstandingCents: number;
  months: { month: string; label: string; incomeCents: number; expenseCents: number }[];
}

export interface DashboardData {
  invoicesPanel: InvoicesPanel;
  vendorsPanel: VendorsPanel;
  money: MoneyPanel;
  kpis: Kpi[];
  licenses: LicensesPanel;
  warranties: WarrantiesPanel;
  credentials: CredentialsPanel;
  workload: WorkloadRow[];
  upcoming: UpcomingDay[];
  /** Overall state for the status line: something critical, something to look at, or nothing. */
  status: "attention" | "watch" | "clear";
  items: AttentionItem[];
}

const RANK: Record<Severity, number> = { critical: 0, warning: 1, info: 2 };

function invoiceItems(invoices: Invoice[], today: string, base: string): AttentionItem[] {
  const out: AttentionItem[] = [];
  for (const i of invoices) {
    const state = invoiceState(i, today); // once per invoice
    if (state !== "overdue" && state !== "due_today" && state !== "due_soon") continue;
    const overdue = state === "overdue";
    out.push({
      id: `inv-${i.id}`, area: "Invoices", href: `${base}/invoices`,
      severity: overdue ? "critical" : "warning",
      label: overdue ? "Overdue" : state === "due_today" ? "Due today" : "Due soon",
      text: `${i.number} · ${i.client} · ${formatMoney(i.amountCents)}${overdue ? "" : `, due ${formatDayLong(i.dueOn)}`}`,
    });
  }
  return out;
}

function licenseItems(licenses: License[], today: string, base: string): AttentionItem[] {
  const out: AttentionItem[] = [];
  for (const l of licenses) {
    const status = licenseStatus(l, today);
    if (status === "active") {
      if (needsReview(l)) {
        out.push({ id: `lic-review-${l.id}`, area: "Licenses", href: `${base}/licenses`, severity: "info", label: "Review", text: `${l.name} needs its details checked` });
      }
      continue;
    }
    const expired = status === "expired";
    const submitted = l.stage === "submitted";
    const open = status === "renewal_window";
    out.push({
      id: `lic-${l.id}`, area: "Licenses", href: `${base}/licenses`,
      severity: submitted ? "info" : open ? "info" : expired ? "critical" : "warning",
      label: submitted ? "Submitted" : expired ? "Expired" : open ? "Renewal open" : "Expiring",
      text: `${l.name} ${expired ? "expired" : "expires"} ${formatDayLong(l.expiresOn)}`,
    });
  }
  return out;
}

/** Vendors with an expired or expiring document (an insurance certificate, say) or a contract about to end: one line per vendor. */
function vendorItems(vendors: Vendor[], today: string, base: string): AttentionItem[] {
  return vendorsNeedingAttention(vendors, today).map(({ vendor, alert, more }): AttentionItem => ({
    id: `ven-${vendor.id}`, area: "Vendors", href: `${base}/vendors`,
    severity: alert.severity === "critical" ? "critical" : "warning",
    label: alert.severity === "critical" ? "Action needed" : "Coming up",
    text: `${vendor.name} · ${alert.message}${more > 0 ? ` (+${more} more)` : ""}`,
  }));
}

/** Equipment with an overdue or coming-up service or inspection, or marked lost: one line per item. */
function equipmentItems(list: Equipment[], today: string, base: string): AttentionItem[] {
  const out: AttentionItem[] = [];
  for (const e of list) {
    const a = equipmentAlerts(e, today).find((x) => x.severity !== "info");
    if (!a) continue;
    out.push({ id: `eq-${e.id}`, area: "Equipment", href: `${base}/equipment`, severity: a.severity, label: a.severity === "critical" ? "Overdue" : "Coming up", text: `${e.name} · ${a.message}` });
  }
  return out;
}

/**
 * Expenses that need a person: personal money still to repay, and expenses with no receipt on file. One line for each (not one per
 * expense), so a busy month does not bury the rest of the list.
 */
function expenseItems(list: Expense[], today: string, base: string): AttentionItem[] {
  const s = expenseSummary(list, today);
  const out: AttentionItem[] = [];
  if (s.toRepayCount > 0) {
    out.push({ id: "exp-repay", area: "Expenses", href: `${base}/expenses`, severity: "warning", label: "To repay",
      text: `${s.toRepayCount} expense${s.toRepayCount === 1 ? "" : "s"} paid with personal money, ${formatMoney(s.toRepayCents)} to pay back` });
  }
  if (s.missingReceipts > 0) {
    out.push({ id: "exp-receipts", area: "Expenses", href: `${base}/expenses`, severity: "info", label: "No receipt",
      text: `${s.missingReceipts} expense${s.missingReceipts === 1 ? " has" : "s have"} no receipt on file` });
  }
  return out;
}

/** Supplies that are out (a warning) or running low (worth a look): one line per item, out of stock first. */
function supplyItems(list: Supply[], base: string): AttentionItem[] {
  return list.filter(isLow).sort((a, b) => Number(isOut(b)) - Number(isOut(a)) || a.name.localeCompare(b.name)).map((x): AttentionItem => ({
    id: `sup-${x.id}`, area: "Supplies", href: `${base}/supplies`, severity: isOut(x) ? "warning" : "info",
    label: isOut(x) ? "Out of stock" : "Running low",
    text: `${x.name} · ${x.onHand} left${x.location ? `, kept at ${x.location}` : ""}`,
  }));
}

/** Every warranty with an end date: those on equipment (not retired) and on licenses. Sorted by end date. */
function warrantyList(src: DashboardSources, base: string): WarrantiesPanel["next"] {
  const out: WarrantiesPanel["next"] = [];
  for (const e of src.equipment ?? []) {
    if (e.status === "retired" || !e.warrantyEndsOn || !isDay(e.warrantyEndsOn)) continue;
    out.push({ id: `eq-${e.id}`, name: e.name, source: "Equipment", endsOn: e.warrantyEndsOn, daysLeft: 0, href: `${base}/equipment` });
  }
  for (const l of src.licenses) {
    if (!l.warrantyEndsOn || !isDay(l.warrantyEndsOn)) continue;
    out.push({ id: `lic-${l.id}`, name: l.name, source: "License", endsOn: l.warrantyEndsOn, daysLeft: 0, href: `${base}/licenses` });
  }
  return out.sort((a, b) => a.endsOn.localeCompare(b.endsOn));
}

/** Warranties that end within the reminder window: warning inside 30 days, otherwise info. */
function warrantyItems(list: WarrantiesPanel["next"], today: string): AttentionItem[] {
  return list.flatMap((w): AttentionItem[] => {
    const left = daysBetween(today, w.endsOn);
    if (left < 0 || left > WARRANTY_SOON_DAYS) return [];
    return [{ id: `war-${w.id}`, area: "Warranties", href: w.href, severity: left <= 30 ? "warning" : "info", label: "Warranty ending", text: `${w.name} · warranty ends ${formatDayLong(w.endsOn)}, in ${left} ${left === 1 ? "day" : "days"}` }];
  });
}

/** The numbers and the action list for the dashboard, computed once for a given day. */
export function buildDashboard(src: DashboardSources, today: string, base = "/app"): DashboardData {
  const inv = invoiceSummary(src.invoices, today);
  const proj = projectSummary(src.projects, today);
  const warrantyAll = warrantyList(src, base);
  const items: AttentionItem[] = [
    ...invoiceItems(src.invoices, today, base),
    ...licenseItems(src.licenses, today, base),
    ...vendorItems(src.vendors, today, base),
    ...equipmentItems(src.equipment ?? [], today, base),
    ...expenseItems(src.expenses ?? [], today, base),
    ...supplyItems(src.supplies ?? [], base),
    ...warrantyItems(warrantyAll, today),
    ...taskAlerts(src.projects, today).map((a): AttentionItem => ({
      id: `task-${a.task.id}`, area: "Tasks", href: `${base}/projects`,
      severity: a.state === "overdue" ? "critical" : "warning",
      label: a.state === "overdue" ? "Overdue" : a.state === "due_today" ? "Due today" : "Due soon",
      text: `${a.task.title} · ${a.projectName}`,
    })),
  ].sort((a, b) => RANK[a.severity] - RANK[b.severity]); // stable: ties keep the order above

  const count = (area: Area) => items.filter((i) => i.area === area).length;
  const workload: WorkloadRow[] = [
    { label: "Invoices", open: src.invoices.filter((i) => i.status === "sent").length, attention: count("Invoices") },
    { label: "Licenses", open: src.licenses.length, attention: count("Licenses") },
    { label: "Vendors", open: src.vendors.filter((v) => v.status !== "inactive").length, attention: count("Vendors") },
    { label: "Tasks", open: proj.openTasks, attention: count("Tasks") },
    ...((src.equipment ?? []).length > 0 ? [{ label: "Equipment", open: (src.equipment ?? []).filter((e) => e.status === "in_service" || e.status === "in_repair").length, attention: count("Equipment") }] : []),
    ...((src.expenses ?? []).length > 0 ? [{ label: "Expenses", open: expenseSummary(src.expenses ?? [], today).count, attention: count("Expenses") }] : []),
    ...((src.supplies ?? []).length > 0 ? [{ label: "Supplies", open: supplySummary(src.supplies ?? []).count, attention: count("Supplies") }] : []),
  ];

  const plural = (n: number, w: string) => `${n} ${w}`;
  const kpis: Kpi[] = [
    { id: "money", label: "Outstanding invoices", value: formatMoney(inv.outstandingCents), href: `${base}/invoices`,
      note: inv.overdueCount > 0 ? { tone: "bad", text: plural(inv.overdueCount, "overdue") } : { tone: "good", text: "None overdue" } },
    { id: "tasks", label: "Open tasks", value: String(proj.openTasks), href: `${base}/projects`,
      note: proj.overdueTasks > 0 ? { tone: "bad", text: plural(proj.overdueTasks, "overdue") } : { tone: "good", text: "None overdue" } },
    { id: "attention", label: "Needs attention", value: String(items.length), href: `${base}/overview`,
      note: items.some((i) => i.severity === "critical") ? { tone: "bad", text: "Something is late" } : items.length > 0 ? { tone: "warn", text: "Worth a look" } : { tone: "good", text: "All clear" } },
  ];

  const lic = licenseSummary(src.licenses, today);
  const licenses: LicensesPanel = {
    total: lic.total, active: lic.active, renewalOpen: lic.renewalWindow, expiringSoon: lic.expiring, expired: lic.expired,
    inGoodStanding: compliance(src.licenses, today).percent, missingDocuments: lic.missingDocuments,
    next: [...src.licenses].sort((a, b) => a.expiresOn.localeCompare(b.expiresOn)).slice(0, 6)
      .map((l) => ({ id: l.id, name: l.name, expiresOn: l.expiresOn, daysLeft: daysLeft(l, today), status: licenseStatus(l, today) })),
  };

  const upcomingWarranties = warrantyAll.filter((w) => w.endsOn >= today).map((w) => ({ ...w, daysLeft: daysBetween(today, w.endsOn) }));
  const warranties: WarrantiesPanel = {
    total: warrantyAll.length,
    endingSoon: upcomingWarranties.filter((w) => w.daysLeft <= WARRANTY_SOON_DAYS).length,
    next: upcomingWarranties.slice(0, 6),
  };

  const credentialLicenses = src.licenses.filter((l) => !!l.personId);
  const credentialRows = credentialLicenses
    .map((l) => ({ l, left: daysLeft(l, today), status: licenseStatus(l, today) }))
    .sort((a, b) => a.l.expiresOn.localeCompare(b.l.expiresOn));
  const credentials: CredentialsPanel = {
    total: credentialLicenses.length,
    expired: credentialRows.filter((r) => r.status === "expired").length,
    expiring: credentialRows.filter((r) => r.status === "expiring").length,
    next: credentialRows.slice(0, 6).map(({ l, left, status }) => ({
      id: l.id, name: l.name, holder: l.holder || "Team member", expiresOn: l.expiresOn, daysLeft: left, status, href: `${base}/people`,
    })),
  };

  return {
    invoicesPanel: invoicesPanel(src.invoices, today), vendorsPanel: vendorsPanel(src.vendors, today), money: moneyPanel(src, today),
    kpis, workload, items, licenses, warranties, credentials,
    upcoming: upcomingLoad(src, today),
    status: items.some((i) => i.severity === "critical") ? "attention" : items.length > 0 ? "watch" : "clear",
  };
}

const INVOICE_STATES: InvoicesPanel["states"][number]["id"][] = ["draft", "upcoming", "due_soon", "due_today", "overdue", "paid"];
const INVOICE_LABEL: Record<(typeof INVOICE_STATES)[number], string> = { draft: "Draft", upcoming: "Sent, not yet due", due_soon: "Due in the next 7 days", due_today: "Due today", overdue: "Overdue", paid: "Paid" };

export function invoicesPanel(invoices: Invoice[], today: string): InvoicesPanel {
  const states = INVOICE_STATES.map((id) => ({ id, label: INVOICE_LABEL[id], count: 0, cents: 0 }));
  let outstandingCents = 0;
  for (const i of invoices) {
    const st = invoiceState(i, today);
    const row = states.find((s) => s.id === st);
    if (!row) continue; // void invoices are left out
    row.count++; row.cents += i.amountCents;
    if (i.status === "sent") outstandingCents += i.amountCents;
  }
  return { total: states.reduce((n, s) => n + s.count, 0), states, outstandingCents };
}

export function vendorsPanel(vendors: Vendor[], today: string): VendorsPanel {
  const active = vendors.filter((v) => v.status === "active");
  const pct = (n: number) => (active.length === 0 ? 0 : Math.round((n / active.length) * 100));
  const issues = active.filter((v) => hasDocumentIssues(v, today)).length;
  const missing = active.filter((v) => v.documents.some((d) => d.required && docState(d, today) === "missing")).length;
  const ready = active.filter((v) => { const p = onboardingProgress(v, today); return p.done === p.total && !hasDocumentIssues(v, today); }).length;
  return {
    total: vendors.length, active: active.length, onboarding: vendors.filter((v) => v.status === "onboarding").length,
    paperworkReady: pct(ready), needAttention: pct(issues), missingDocs: pct(missing), needAttentionCount: issues, missingCount: missing,
  };
}

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function moneyPanel(src: DashboardSources, today: string): MoneyPanel {
  const months = Array.from({ length: 6 }, (_, i) => {
    const month = addMonths(`${today.slice(0, 7)}-01`, i - 5).slice(0, 7);
    return { month, label: MONTH_NAMES[Number(month.slice(5, 7)) - 1], incomeCents: 0, expenseCents: 0 };
  });
  for (const i of src.invoices) {
    if (i.status !== "paid" || !i.paidOn) continue;
    const m = months.find((x) => x.month === i.paidOn!.slice(0, 7));
    if (m) m.incomeCents += i.amountCents;
  }
  for (const e of src.expenses ?? []) {
    const m = months.find((x) => x.month === e.on.slice(0, 7));
    if (m) m.expenseCents += e.amountCents;
  }
  return {
    months,
    incomeCents: months.reduce((n, m) => n + m.incomeCents, 0),
    expenseCents: months.reduce((n, m) => n + m.expenseCents, 0),
    outstandingCents: src.invoices.filter((i) => i.status === "sent").reduce((n, i) => n + i.amountCents, 0),
  };
}

const WEEKDAY = ["S", "M", "T", "W", "T", "F", "S"];

/** Counts what falls due on each of the next seven days: unpaid invoices, open tasks and license expiries. */
export function upcomingLoad(src: DashboardSources, today: string): UpcomingDay[] {
  const days: UpcomingDay[] = Array.from({ length: 7 }, (_, i) => {
    const day = addDays(today, i);
    return { day, label: WEEKDAY[new Date(`${day}T12:00:00Z`).getUTCDay()], count: 0 };
  });
  const last = days[6].day;
  const add = (due: string | null | undefined) => {
    if (!due || due > last) return;
    days[due < today ? 0 : days.findIndex((d) => d.day === due)].count++;
  };
  for (const i of src.invoices) if (i.status === "sent") add(i.dueOn);
  for (const p of src.projects) {
    if (p.status === "completed" || p.status === "on_hold") continue;
    for (const t of p.tasks) if (!t.done) add(t.dueOn);
  }
  for (const l of src.licenses) if (l.expiresOn >= today) add(l.expiresOn);
  return days;
}

/** The calendar day in `timeZone` (an IANA name such as the one Vercel sends), or in UTC when it is missing or invalid. */
export function dayInZone(timeZone: string | null | undefined, now: Date = new Date()): string {
  const iso = (tz?: string) => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  try { return iso(timeZone || "UTC"); } catch { return iso("UTC"); }
}
