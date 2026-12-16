# Spec: Expenses and receipts

Status: built (first version). Positioning: see `CLAUDE.md`. AdFlo is not an accounting platform, so this is a **log of spending and its
receipts**, kept so the paperwork is organized and ready for the accountant. It sits alongside accounting software and does not replace it.

## What it is not

No ledger, chart of accounts, tax treatment, profit and loss, bank feeds or reconciliation. Those stay in the accounting software. Amounts are
recorded as written; nothing is calculated beyond totals.

## The record

`on` (date), `vendor` (paid to), `amountCents`, `category` (Materials, Fuel, Tools & equipment, Vehicle, Insurance, Office & software,
Subcontractors, Permits & fees, Meals & travel, Other), `paidWith` (company card, cash, check, personal money), `job` (free text), `note`,
`receipt` (a file in E-Files: its id and name), `repaidOn` (personal money only), `createdOn`.

Stored like every other service in `workspace_records` (kind `expenses`). The only database change is allowing the new kind
(`20261218100000_expenses_records.sql`). Access is unchanged: members read, editors and above write.

## Behaviour

- **Page** (`/app/expenses`, menu: Records): totals for this month, expenses missing a receipt, money to repay, and the count; search; filters
  by month, category and "missing a receipt" or "to repay"; add, edit, delete with undo.
- **Receipt.** Attaching a PDF, JPG or PNG files it in E-Files through the normal upload (as the signed-in person, so the usual checks and
  the activity log apply) and links it to the expense. The link opens E-Files searched for the file's name. If the upload fails the expense is
  still saved and says so. The browser-only preview cannot file receipts, and says so. Deleting an expense leaves its receipt in E-Files.
- **Personal money.** An expense paid with personal money counts as "to repay" until marked repaid, and only then.
- **For the accountant.** Export CSV (oldest first, plain amounts with two decimals), Save summary (PDF into E-Files) and Send to accountant
  (the same PDF or the CSV as an email attachment), all for what the filters currently show.
- Included in the workspace data export with the other records. Activity log area: Expenses.

## Not in the first version

Mileage, recurring expenses, splitting one receipt across jobs, reading receipts by photo, tying an expense to an Invoice, Vendor or Equipment
record, a menu badge for missing receipts.
