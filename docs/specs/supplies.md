# Spec: Supplies

Status: built (first version). Positioning: see `CLAUDE.md`. AdFlo is not an inventory system, so this is a **simple list of what the business
keeps on hand and runs out of**, with a reorder level for each and a reorder list ready to send. It tracks no costs, stock value, purchase
orders or barcodes. Individual tools, vehicles and keys stay in Equipment.

## The record

`name`, `category` (Fasteners & hardware, Electrical, Plumbing, Safety gear, Cleaning, Office, Consumables, Other), `unit` (box, roll, pair,
each), `onHand` and `reorderAt` (whole numbers), `restockTo` (optional buy-up-to level), `location`, `supplier` (free text), `note`,
`countedOn` (the day the count last changed), `createdOn`.

Stored like every other service in `workspace_records` (kind `supplies`). The only database change is allowing the new kind
(`20261219100000_supplies_records.sql`). Access is unchanged: members read, editors and above write.

## Behaviour

- **Page** (`/app/supplies`, menu: Records): tiles for supplies, running low and out; search; filters by category and stock; add, edit, delete
  with undo. Low items are listed first.
- **Counting.** Minus and plus on each row change the count by one (never below zero) and stamp the day. A note says when an item drops to
  its reorder level.
- **Low and out.** Low means on hand is at or below the reorder level (a level of 0 means no alert). Out means zero on hand with a level set.
- **Reorder list.** The low items, grouped by supplier, each with how many to buy: up to `restockTo`, or twice the reorder level when that is
  empty (at least one). Save it to E-Files as a PDF, or send it by email as a PDF or CSV, using the shared Save and Send.
- Export CSV of the whole list. Included in the workspace data export. Activity log area: Supplies.

## Not in the first version

Costs and stock value, purchase orders, scanning, several locations per item, usage history and forecasting, ordering automatically,
low-stock emails and calendar reminders, linking a supply to a Vendor record.
