import { describe, expect, it } from "vitest";
import { byCategory, expenseFromForm, expensesText, expensesToCsv, filterExpenses, isToRepay, markRepaid, monthsOf, summarize, validateExpense, type ExpenseForm } from "@/lib/expenses/logic";
import type { Expense } from "@/lib/expenses/types";

const TODAY = "2026-12-18";
const form = (o: Partial<ExpenseForm> = {}): ExpenseForm => ({ on: "2026-12-10", vendor: "Home Depot", amount: "42.50", category: "Materials", paidWith: "card", job: "Smith kitchen", note: "", ...o });
const exp = (o: Partial<Expense> = {}): Expense => ({ id: "e1", on: "2026-12-10", vendor: "Home Depot", amountCents: 4250, category: "Materials", paidWith: "card", job: "", note: "", receipt: null, repaidOn: null, createdOn: "2026-12-10", ...o });

describe("validateExpense", () => {
  it("accepts a good form", () => expect(validateExpense(form(), TODAY)).toEqual({}));
  it("catches each problem", () => {
    expect(validateExpense(form({ vendor: " " }), TODAY).vendor).toBeTruthy();
    expect(validateExpense(form({ on: "nope" }), TODAY).on).toBeTruthy();
    expect(validateExpense(form({ on: "2027-01-01" }), TODAY).on).toMatch(/future/);
    expect(validateExpense(form({ amount: "abc" }), TODAY).amount).toBeTruthy();
    expect(validateExpense(form({ amount: "0" }), TODAY).amount).toMatch(/more than zero/);
    expect(validateExpense(form({ amount: "99999999" }), TODAY).amount).toMatch(/too large/);
    expect(validateExpense(form({ category: "Yachts" }), TODAY).category).toBeTruthy();
    expect(validateExpense(form({ paidWith: "bitcoin" }), TODAY).paidWith).toBeTruthy();
  });
});

describe("expenseFromForm", () => {
  it("turns dollars into cents and trims", () => {
    expect(expenseFromForm(form({ amount: "$1,042.5", vendor: "  Lowe's " }), "x", TODAY)).toMatchObject({ amountCents: 104250, vendor: "Lowe's", createdOn: TODAY, receipt: null });
  });
  it("keeps the receipt and created day when editing, and the repaid day only for personal money", () => {
    const old = exp({ receipt: { docId: "d1", name: "r.pdf" }, paidWith: "personal", repaidOn: "2026-12-12", createdOn: "2026-12-11" });
    expect(expenseFromForm(form({ paidWith: "personal" }), "e1", TODAY, old)).toMatchObject({ receipt: { docId: "d1", name: "r.pdf" }, repaidOn: "2026-12-12", createdOn: "2026-12-11" });
    expect(expenseFromForm(form({ paidWith: "card" }), "e1", TODAY, old).repaidOn).toBeNull();
  });
});

describe("repaying and summary", () => {
  it("only personal money not yet repaid is to repay", () => {
    expect(isToRepay(exp({ paidWith: "personal" }))).toBe(true);
    expect(isToRepay(exp({ paidWith: "personal", repaidOn: "2026-12-12" }))).toBe(false);
    expect(isToRepay(exp())).toBe(false);
    expect(markRepaid(exp({ paidWith: "personal" }), TODAY).repaidOn).toBe(TODAY);
    expect(markRepaid(exp(), TODAY).repaidOn).toBeNull();
  });
  it("summarizes this month, missing receipts and what is owed", () => {
    const list = [exp(), exp({ id: "2", on: "2026-11-30", amountCents: 1000, receipt: { docId: "d", name: "r" } }), exp({ id: "3", paidWith: "personal", amountCents: 500 })];
    expect(summarize(list, TODAY)).toEqual({ count: 3, monthCents: 4750, missingReceipts: 2, toRepayCents: 500, toRepayCount: 1 });
  });
});

describe("filtering and grouping", () => {
  const list = [exp({ id: "a", vendor: "Shell", category: "Fuel", on: "2026-12-01" }), exp({ id: "b", on: "2026-11-05", job: "Jones roof", receipt: { docId: "d", name: "r" } }), exp({ id: "c", paidWith: "personal", on: "2026-12-09" })];
  const all = { query: "", category: "all", show: "all" as const, month: "all" };
  it("sorts newest first and filters", () => {
    expect(filterExpenses(list, all).map((x) => x.id)).toEqual(["a", "c", "b"].sort((x, y) => list.find((e) => e.id === y)!.on.localeCompare(list.find((e) => e.id === x)!.on)));
    expect(filterExpenses(list, { ...all, query: "jones" }).map((x) => x.id)).toEqual(["b"]);
    expect(filterExpenses(list, { ...all, category: "Fuel" }).map((x) => x.id)).toEqual(["a"]);
    expect(filterExpenses(list, { ...all, show: "missing" }).map((x) => x.id)).toEqual(["c", "a"]);
    expect(filterExpenses(list, { ...all, show: "repay" }).map((x) => x.id)).toEqual(["c"]);
    expect(filterExpenses(list, { ...all, month: "2026-11" }).map((x) => x.id)).toEqual(["b"]);
  });
  it("lists months and totals by category", () => {
    expect(monthsOf(list)).toEqual(["2026-12", "2026-11"]);
    expect(byCategory(list)).toEqual([{ category: "Materials", cents: 8500, count: 2 }, { category: "Fuel", cents: 4250, count: 1 }]);
  });
});

describe("exports", () => {
  const list = [exp({ vendor: 'Bob, "the" Plumber', job: "Smith", receipt: { docId: "d", name: "r.pdf" } }), exp({ id: "2", on: "2026-12-01", paidWith: "personal" })];
  it("writes a CSV with escaped cells, oldest first, amounts with two decimals", () => {
    const csv = expensesToCsv(list).split("\r\n");
    expect(csv[0]).toBe("Date,Vendor,Category,Amount,Paid with,Job or project,Receipt on file,Repaid on,Note");
    expect(csv[1]).toContain("2026-12-01,Home Depot,Materials,42.50,Personal money (to repay)");
    expect(csv[2]).toContain('"Bob, ""the"" Plumber"');
    expect(csv[2]).toContain(",Yes,");
  });
  it("writes a text summary with totals, flags and categories", () => {
    const t = expensesText(list, TODAY, "December");
    for (const part of ["EXPENSES AND RECEIPTS", "December", "2 expenses, $85.00 in total", "1 without a receipt", "Materials: $85.00 (2)", "[no receipt]", "[to repay]"]) expect(t).toContain(part);
    expect(expensesText([exp({ receipt: { docId: "d", name: "r" } })], TODAY)).toContain("Every expense has a receipt.");
  });
});
