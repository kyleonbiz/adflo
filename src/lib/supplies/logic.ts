import { csvCell } from "@/lib/csv";
import { SUPPLY_CATEGORIES, type Supply, type SupplyCategory } from "./types";

export const MAX_COUNT = 1_000_000;

export interface SupplyForm { name: string; category: string; unit: string; onHand: string; reorderAt: string; restockTo: string; location: string; supplier: string; note: string }

const whole = (v: string) => (/^\d{1,7}$/.test(v.trim()) ? Number(v.trim()) : null);

export function validateSupply(f: SupplyForm): Record<string, string> {
  const e: Record<string, string> = {};
  if (!f.name.trim()) e.name = "Give it a name.";
  if (!(SUPPLY_CATEGORIES as readonly string[]).includes(f.category)) e.category = "Pick a category.";
  if (!f.unit.trim()) e.unit = "Say what it is counted in, such as box or roll.";
  const on = whole(f.onHand);
  if (on === null || on > MAX_COUNT) e.onHand = "Enter a whole number, 0 or more.";
  const re = whole(f.reorderAt);
  if (re === null || re > MAX_COUNT) e.reorderAt = "Enter a whole number, 0 or more (0 for no alert).";
  if (f.restockTo.trim()) {
    const up = whole(f.restockTo);
    if (up === null || up > MAX_COUNT) e.restockTo = "Enter a whole number, or leave it empty.";
    else if (re !== null && up <= re) e.restockTo = "Buy-up-to must be more than the reorder level.";
  }
  return e;
}

export function supplyFromForm(f: SupplyForm, id: string, today: string, existing?: Supply): Supply {
  const onHand = whole(f.onHand) ?? 0;
  return {
    id, name: f.name.trim().slice(0, 120), category: f.category as SupplyCategory, unit: f.unit.trim().slice(0, 30), onHand,
    reorderAt: whole(f.reorderAt) ?? 0, restockTo: f.restockTo.trim() ? whole(f.restockTo) : null,
    location: f.location.trim().slice(0, 120), supplier: f.supplier.trim().slice(0, 120), note: f.note.trim().slice(0, 1000),
    countedOn: existing && existing.onHand === onHand ? existing.countedOn : today, createdOn: existing?.createdOn ?? today,
  };
}

/** Changes the count by `delta`, never below zero or above the limit, and stamps the day. */
export const adjust = (s: Supply, delta: number, today: string): Supply => ({ ...s, onHand: Math.min(MAX_COUNT, Math.max(0, s.onHand + delta)), countedOn: today });

export const isOut = (s: Supply) => s.onHand === 0 && s.reorderAt > 0;
export const isLow = (s: Supply) => s.reorderAt > 0 && s.onHand <= s.reorderAt;

/** How many to buy to get back up: to `restockTo`, or twice the reorder level when none is set. Zero when it is not low. */
export function toBuy(s: Supply): number {
  if (!isLow(s)) return 0;
  const target = s.restockTo && s.restockTo > s.reorderAt ? s.restockTo : s.reorderAt * 2;
  return Math.max(1, target - s.onHand);
}

export interface SupplySummary { count: number; low: number; out: number }
export const summarize = (list: Supply[]): SupplySummary => ({ count: list.length, low: list.filter(isLow).length, out: list.filter(isOut).length });

export interface SupplyFilter { query: string; category: string; show: "all" | "low" | "out" }
export function filterSupplies(list: Supply[], f: SupplyFilter): Supply[] {
  const q = f.query.trim().toLowerCase();
  return list
    .filter((s) => (f.category === "all" || s.category === f.category) && (f.show === "all" || (f.show === "low" ? isLow(s) : isOut(s))))
    .filter((s) => !q || [s.name, s.location, s.supplier, s.note, s.category].some((x) => x.toLowerCase().includes(q)))
    .sort((a, b) => Number(isLow(b)) - Number(isLow(a)) || a.name.localeCompare(b.name));
}

/** Low items grouped by supplier ("No supplier set" last), each with how many to buy. */
export function reorderGroups(list: Supply[]): { supplier: string; items: (Supply & { buy: number })[] }[] {
  const m = new Map<string, (Supply & { buy: number })[]>();
  for (const s of list.filter(isLow)) { const k = s.supplier || ""; m.set(k, [...(m.get(k) ?? []), { ...s, buy: toBuy(s) }]); }
  return [...m].map(([supplier, items]) => ({ supplier, items: items.sort((a, b) => a.name.localeCompare(b.name)) }))
    .sort((a, b) => (a.supplier === "" ? 1 : b.supplier === "" ? -1 : a.supplier.localeCompare(b.supplier)));
}

export function reorderText(list: Supply[], today: string): string {
  const groups = reorderGroups(list);
  const n = groups.reduce((c, g) => c + g.items.length, 0);
  return [
    "SUPPLIES TO REORDER", `Prepared ${today}`, "",
    n === 0 ? "Nothing is running low." : `${n} item${n === 1 ? "" : "s"} running low.`,
    ...groups.flatMap((g) => ["", (g.supplier || "No supplier set").toUpperCase(), ...g.items.map((s) => `${s.name}: buy ${s.buy} ${s.unit} (${s.onHand} on hand, reorder at ${s.reorderAt})${s.location ? `, kept at ${s.location}` : ""}`)]),
  ].join("\n");
}

export function reorderCsv(list: Supply[]): string {
  const rows = reorderGroups(list).flatMap((g) => g.items.map((s) => [g.supplier, s.name, s.category, s.buy, s.unit, s.onHand, s.reorderAt, s.location]));
  return [["Supplier", "Item", "Category", "Buy", "Unit", "On hand", "Reorder at", "Location"], ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

export function suppliesToCsv(list: Supply[]): string {
  const rows = [...list].sort((a, b) => a.name.localeCompare(b.name)).map((s) => [s.name, s.category, s.onHand, s.unit, s.reorderAt, s.restockTo ?? "", s.location, s.supplier, s.countedOn, s.note]);
  return [["Item", "Category", "On hand", "Unit", "Reorder at", "Restock to", "Location", "Supplier", "Last counted", "Note"], ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
