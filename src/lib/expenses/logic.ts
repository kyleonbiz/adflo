import { csvCell } from "@/lib/csv";
import { isDay } from "@/lib/dates";
import { formatMoney } from "@/lib/invoices/logic";
import { parseDollars } from "@/lib/invoices/validation";
import { EXPENSE_CATEGORIES, PAID_WITH, type Expense, type ExpenseCategory, type PaidWith } from "./types";

export { formatMoney };
export const MAX_EXPENSE_CENTS = 1_000_000_00;

export const paidWithLabel = (v: PaidWith) => PAID_WITH.find((p) => p.value === v)?.label ?? v;

export interface ExpenseForm { on: string; vendor: string; amount: string; category: string; paidWith: string; job: string; note: string }

export function validateExpense(f: ExpenseForm, today: string): Record<string, string> {
  const e: Record<string, string> = {};
  if (!f.vendor.trim()) e.vendor = "Say who it was paid to.";
  if (!isDay(f.on)) e.on = "Enter a valid date.";
  else if (f.on > today) e.on = "That date is in the future.";
  const cents = parseDollars(f.amount);
  if (cents === null) e.amount = "Enter an amount like 42.50.";
  else if (cents <= 0) e.amount = "The amount must be more than zero.";
  else if (cents > MAX_EXPENSE_CENTS) e.amount = "That amount is too large.";
  if (!(EXPENSE_CATEGORIES as readonly string[]).includes(f.category)) e.category = "Pick a category.";
  if (!PAID_WITH.some((p) => p.value === f.paidWith)) e.paidWith = "Say how it was paid.";
  return e;
}

/** A saved expense from a valid form. Editing keeps the receipt, the repaid day (while it is still personal money) and the created day. */
export function expenseFromForm(f: ExpenseForm, id: string, today: string, existing?: Expense): Expense {
  const paidWith = f.paidWith as PaidWith;
  return {
    id, on: f.on, vendor: f.vendor.trim().slice(0, 120), amountCents: parseDollars(f.amount) ?? 0, category: f.category as ExpenseCategory,
    paidWith, job: f.job.trim().slice(0, 120), note: f.note.trim().slice(0, 1000),
    receipt: existing?.receipt ?? null, repaidOn: paidWith === "personal" ? (existing?.repaidOn ?? null) : null, createdOn: existing?.createdOn ?? today,
  };
}

export const isToRepay = (x: Expense) => x.paidWith === "personal" && !x.repaidOn;
export const markRepaid = (x: Expense, day: string): Expense => (isToRepay(x) ? { ...x, repaidOn: day } : x);

export interface ExpenseSummary { count: number; monthCents: number; missingReceipts: number; toRepayCents: number; toRepayCount: number }
export function summarize(list: Expense[], today: string): ExpenseSummary {
  const month = today.slice(0, 7);
  return {
    count: list.length,
    monthCents: list.filter((x) => x.on.startsWith(month)).reduce((s, x) => s + x.amountCents, 0),
    missingReceipts: list.filter((x) => !x.receipt).length,
    toRepayCents: list.filter(isToRepay).reduce((s, x) => s + x.amountCents, 0),
    toRepayCount: list.filter(isToRepay).length,
  };
}

export interface ExpenseFilter { query: string; category: string; show: "all" | "missing" | "repay"; month: string }
export function filterExpenses(list: Expense[], f: ExpenseFilter): Expense[] {
  const q = f.query.trim().toLowerCase();
  return list
    .filter((x) => (f.category === "all" || x.category === f.category) && (f.month === "all" || x.on.startsWith(f.month)))
    .filter((x) => f.show === "all" || (f.show === "missing" ? !x.receipt : isToRepay(x)))
    .filter((x) => !q || [x.vendor, x.job, x.note, x.category].some((s) => s.toLowerCase().includes(q)))
    .sort((a, b) => b.on.localeCompare(a.on) || b.createdOn.localeCompare(a.createdOn));
}

/** The months (YYYY-MM) that have expenses, newest first. */
export const monthsOf = (list: Expense[]): string[] => [...new Set(list.map((x) => x.on.slice(0, 7)))].sort().reverse();

export const totalCents = (list: Expense[]) => list.reduce((s, x) => s + x.amountCents, 0);

/** Totals per category, largest first. */
export function byCategory(list: Expense[]): { category: string; cents: number; count: number }[] {
  const m = new Map<string, { cents: number; count: number }>();
  for (const x of list) { const c = m.get(x.category) ?? { cents: 0, count: 0 }; c.cents += x.amountCents; c.count++; m.set(x.category, c); }
  return [...m].map(([category, v]) => ({ category, ...v })).sort((a, b) => b.cents - a.cents || a.category.localeCompare(b.category));
}

/** The rows for the accountant: one line per expense, amounts as plain numbers with two decimals. */
export function expensesToCsv(list: Expense[]): string {
  const head = ["Date", "Vendor", "Category", "Amount", "Paid with", "Job or project", "Receipt on file", "Repaid on", "Note"];
  const rows = [...list].sort((a, b) => a.on.localeCompare(b.on)).map((x) =>
    [x.on, x.vendor, x.category, (x.amountCents / 100).toFixed(2), paidWithLabel(x.paidWith), x.job, x.receipt ? "Yes" : "No", x.repaidOn ?? "", x.note]);
  return [head, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

/** A plain-text summary (for the PDF): totals, by category, then every line. */
export function expensesText(list: Expense[], today: string, label = "All expenses"): string {
  const sorted = [...list].sort((a, b) => a.on.localeCompare(b.on));
  const missing = list.filter((x) => !x.receipt).length;
  return [
    "EXPENSES AND RECEIPTS",
    label,
    `Prepared ${today}`,
    "",
    `${list.length} expense${list.length === 1 ? "" : "s"}, ${formatMoney(totalCents(list))} in total. ${missing === 0 ? "Every expense has a receipt." : `${missing} without a receipt.`}`,
    "",
    "BY CATEGORY",
    ...byCategory(list).map((c) => `${c.category}: ${formatMoney(c.cents)} (${c.count})`),
    "",
    "EXPENSES",
    ...sorted.map((x) => `${x.on}  ${x.vendor}  ${formatMoney(x.amountCents)}  ${x.category}${x.job ? `, ${x.job}` : ""}${x.receipt ? "" : "  [no receipt]"}${isToRepay(x) ? "  [to repay]" : ""}`),
  ].join("\n");
}
