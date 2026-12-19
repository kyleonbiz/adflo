import { buildHealth } from "@/lib/dashboard/health";
import type { DashboardSources } from "@/lib/dashboard/logic";
import { summarize as expenseSummary } from "@/lib/expenses/logic";
import type { Expense } from "@/lib/expenses/types";
import type { Submission } from "@/lib/forms/types";
import { invoiceState } from "@/lib/invoices/logic";
import { summarize as peopleSummary } from "@/lib/people/logic";
import type { Person } from "@/lib/people/types";
import { overdueTasks } from "@/lib/projects/logic";
import { summarize as supplySummary } from "@/lib/supplies/logic";
import type { Supply } from "@/lib/supplies/types";

export type Coverage = "covered" | "partial" | "outside";
export interface DutyLive { text: string; tone: "ok" | "warn" | "danger" | "none" }
export interface Duty {
  id: string;
  name: string;
  summary: string;
  coverage: Coverage;
  where: { label: string; href: string }[];
  live: DutyLive;
}
export interface DutyGroup { id: string; name: string; duties: Duty[] }
export interface DutiesExtras { people: Person[]; expenses: Expense[]; supplies: Supply[]; submissions: Submission[];
  /** Messages waiting in the Inbox, or null when not known (preview, or not set up). */
  inboxWaiting?: number | null }
export interface DutiesView { groups: DutyGroup[]; counts: Record<Coverage, number> }

const n = (c: number, w: string) => `${c} ${w}${c === 1 ? "" : "s"}`;
const none: DutyLive = { text: "", tone: "none" };
const ok = (text: string): DutyLive => ({ text, tone: "ok" });
const warn = (text: string): DutyLive => ({ text, tone: "warn" });
const bad = (text: string): DutyLive => ({ text, tone: "danger" });

/**
 * The twelve everyday administrative duties of running a business, and where AdFlo helps with each. Pure: what each page says
 * "right now" is worked out from the saved records. Duties AdFlo does not do are listed too, so the picture is honest.
 */
export function buildDuties(src: DashboardSources, extras: DutiesExtras, today: string, base = "/app"): DutiesView {
  const health = buildHealth(src, today, base, null);
  const late = health.rows.filter((r) => r.days !== null && r.days < 0);
  const missing = health.rows.filter((r) => r.days === null);
  const dueSoon = (days: number) => health.rows.filter((r) => r.days !== null && r.days >= 0 && r.days <= days).length;
  const people = peopleSummary(extras.people, src.licenses, today);
  const exp = expenseSummary(extras.expenses, today);
  const sup = supplySummary(extras.supplies);
  const newResponses = extras.submissions.filter((s) => s.status === "new").length;
  const overdueInvoices = src.invoices.filter((i) => invoiceState(i, today) === "overdue").length;
  const overdue = src.projects.reduce((c, p) => c + overdueTasks(p, today).length, 0);
  const vendorGaps = [...late, ...missing].filter((r) => r.detail.startsWith("Vendor")).length;
  const equipLate = late.filter((r) => r.detail === "Equipment").length;
  const soon7 = dueSoon(7);

  const L = (label: string, path: string) => ({ label, href: `${base}/${path}` });
  const groups: DutyGroup[] = [
    { id: "communication", name: "Communication and scheduling", duties: [
      { id: "mail", name: "Manage calls, mail and messages", coverage: "partial", summary: "Documents sent to your AdFlo address are filed in the Inbox. Phone calls and chat stay in the tools you already use.", where: [L("Inbox", "inbox")], live: extras.inboxWaiting == null ? none : extras.inboxWaiting > 0 ? warn(`${n(extras.inboxWaiting, "message")} waiting in the Inbox`) : ok("Inbox is empty") },
      { id: "visitors", name: "Greet visitors and keep a sign-in log", coverage: "covered", summary: "A visitor sign-in form is ready to use, and every response is kept.", where: [L("Forms", "forms")], live: newResponses > 0 ? warn(`${n(newResponses, "new response")}`) : ok("No new responses") },
      { id: "calendar", name: "Keep calendars and schedule meetings", coverage: "covered", summary: "Deadlines, renewals and service dates sit on one calendar, and the meeting minutes template records what was decided.", where: [L("Calendar", "calendar"), L("Forms", "forms")], live: soon7 > 0 ? warn(`${n(soon7, "item")} due in 7 days`) : ok("Nothing due this week") },
      { id: "travel", name: "Arrange travel and events", coverage: "outside", summary: "AdFlo does not book travel or run events.", where: [], live: none },
    ] },
    { id: "records", name: "Records, documents and technology", duties: [
      { id: "files", name: "Maintain files and databases", coverage: "covered", summary: "Documents, contacts and personnel files are kept in one place, with their dates tracked.", where: [{ label: "E-Files", href: base }, L("Contacts", "contacts"), L("People", "people")], live: none },
      { id: "drafting", name: "Draft and format documents", coverage: "covered", summary: "Ready-made paperwork and forms turn into PDFs, and Addy helps with the wording.", where: [L("Forms and paperwork", "forms"), L("Addy", "assistant")], live: none },
      { id: "tech", name: "Support office technology", coverage: "outside", summary: "IT help and device support are not part of AdFlo.", where: [], live: none },
    ] },
    { id: "operations", name: "Supplies, facilities and operations", duties: [
      { id: "supplies", name: "Order and stock inventory", coverage: "covered", summary: "Track what you keep on hand and get a reorder list when it runs low.", where: [L("Inventory", "supplies")], live: sup.count === 0 ? none : sup.out + sup.low > 0 ? (sup.out > 0 ? bad : warn)(`${sup.out} out, ${sup.low} running low`) : ok("Everything stocked") },
      { id: "vendors", name: "Manage vendors and facilities", coverage: "covered", summary: "Vendor paperwork, insurance and equipment service dates are tracked so nothing lapses.", where: [L("Vendors", "vendors"), L("Equipment", "equipment")], live: vendorGaps + equipLate > 0 ? bad(`${n(vendorGaps, "vendor document")} to fix, ${n(equipLate, "equipment item")} overdue`) : ok("Vendors and equipment are in order") },
      { id: "workflows", name: "Coordinate projects and workflows", coverage: "covered", summary: "Projects and tasks, with due dates and what is late.", where: [L("Projects", "projects")], live: overdue > 0 ? bad(n(overdue, "overdue task")) : ok("No overdue tasks") },
    ] },
    { id: "finance", name: "Finance and people", duties: [
      { id: "books", name: "Handle basic bookkeeping", coverage: "partial", summary: "Invoices, receipts and an expenses log, with exports for your accountant. Your books stay in your accounting software.", where: [L("Invoices", "invoices"), L("Expenses", "expenses")], live: overdueInvoices + exp.missingReceipts + exp.toRepayCount > 0 ? warn(`${n(overdueInvoices, "overdue invoice")}, ${n(exp.missingReceipts, "missing receipt")}, ${n(exp.toRepayCount, "expense")} to repay`) : ok("Nothing waiting") },
      { id: "hr", name: "Support HR and onboarding", coverage: "covered", summary: "Personnel files with credentials and review dates, and onboarding packets for new hires.", where: [L("People", "people")], live: people.withExpired + people.reviewsDue > 0 ? bad(`${n(people.withExpired, "person")} with expired credentials, ${n(people.reviewsDue, "review")} due`) : ok("Credentials and reviews are current") },
    ] },
  ];
  const counts: Record<Coverage, number> = { covered: 0, partial: 0, outside: 0 };
  for (const g of groups) for (const d of g.duties) counts[d.coverage]++;
  return { groups, counts };
}
