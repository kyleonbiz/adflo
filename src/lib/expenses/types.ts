export const EXPENSE_CATEGORIES = [
  "Materials", "Fuel", "Tools & equipment", "Vehicle", "Insurance", "Office & software", "Subcontractors", "Permits & fees", "Meals & travel", "Other",
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const PAID_WITH = [
  { value: "card", label: "Company card" },
  { value: "cash", label: "Cash" },
  { value: "check", label: "Check" },
  { value: "personal", label: "Personal money (to repay)" },
] as const;
export type PaidWith = (typeof PAID_WITH)[number]["value"];

/** The receipt, filed in E-Files. `name` is the file's name there, for finding it again. */
export interface ReceiptRef { docId: string; name: string }

/**
 * One thing the business spent money on, with its receipt. An administrative record to hand to the accountant: it keeps no ledger,
 * accounts or tax treatment, which stay in the accounting software.
 */
export interface Expense {
  id: string;
  /** `YYYY-MM-DD`. */
  on: string;
  vendor: string;
  /** Integer cents. */
  amountCents: number;
  category: ExpenseCategory;
  paidWith: PaidWith;
  /** The job or project it was for, free text. */
  job: string;
  note: string;
  receipt?: ReceiptRef | null;
  /** Personal money only: the day the person was paid back. */
  repaidOn?: string | null;
  createdOn: string;
}
