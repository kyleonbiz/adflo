import { formatDayLong } from "@/lib/dates";
import { EQUIPMENT_STATUSES, HISTORY_KINDS, type AssetEvent, type Equipment, type HistoryKind } from "./types";

/** An item keeps this many history lines; the oldest go first. */
export const MAX_HISTORY = 300;

const statusLabel = (s: string) => EQUIPMENT_STATUSES.find((x) => x.value === s)?.label ?? s;
export const kindLabel = (k: HistoryKind) => HISTORY_KINDS.find((x) => x.value === k)?.label ?? k;

/** The item with one more line in its history. */
export function withEvent(e: Equipment, event: AssetEvent): Equipment {
  return { ...e, history: [...(e.history ?? []), event].slice(-MAX_HISTORY) };
}

const oneLine = (s: string) => s.replace(/[\r\n\u0000-\u001f]+/g, " ").replace(/\s{2,}/g, " ").trim().slice(0, 300);

/** A line a person types in: a service, inspection, repair or note, on a day, with what it cost if known. Null when there is nothing to record. */
export function manualEvent(id: string, input: { on: string; kind: HistoryKind; text: string; cost: string }): AssetEvent | null {
  const text = oneLine(input.text);
  if (!text || !/^\d{4}-\d{2}-\d{2}$/.test(input.on) || !HISTORY_KINDS.some((k) => k.value === input.kind)) return null;
  const cost = input.cost.trim() === "" ? null : Number(input.cost.replace(/[$,\s]/g, ""));
  return { id, on: input.on, kind: input.kind, text, cost: cost !== null && Number.isFinite(cost) && cost >= 0 && cost < 10_000_000 ? Math.round(cost) : null };
}

/**
 * When a detail that has a history changes (where it is kept, who has it, its status), writes that change into the history, so
 * "where was the van in March" and "who had the drill" can be answered later. Returns the updated item; unchanged items come back as they were.
 */
export function recordChanges(before: Equipment, after: Equipment, today: string, newId: () => string): Equipment {
  let out = after;
  const add = (kind: HistoryKind, text: string) => { out = withEvent(out, { id: newId(), on: today, kind, text, auto: true }); };
  const was = (before.location ?? "").trim(), now = (after.location ?? "").trim();
  if (was !== now) add("moved", now ? (was ? `Moved from ${was} to ${now}` : `Now kept at ${now}`) : `No longer kept at ${was}`);
  const hadBy = (before.assignedTo ?? "").trim(), hasBy = (after.assignedTo ?? "").trim();
  if (hadBy !== hasBy) add("assigned", hasBy ? (hadBy ? `Passed from ${hadBy} to ${hasBy}` : `Assigned to ${hasBy}`) : `Returned by ${hadBy}`);
  if (before.status !== after.status) add("status", `Marked ${statusLabel(after.status).toLowerCase()} (was ${statusLabel(before.status).toLowerCase()})`);
  return out;
}

export interface TimelineLine { key: string; on: string; kind: HistoryKind | "added" | "purchased" | "warranty"; text: string; cost: number | null; auto: boolean }

/** The full story of an item, newest first: what was logged, plus what its own record says (added, purchased, warranty ended). */
export function timeline(e: Equipment, today: string): TimelineLine[] {
  const lines: TimelineLine[] = (e.history ?? []).map((h) => ({ key: h.id, on: h.on, kind: h.kind, text: h.text, cost: h.cost ?? null, auto: !!h.auto }));
  if (e.purchasedOn) lines.push({ key: "purchased", on: e.purchasedOn, kind: "purchased", text: "Purchased", cost: null, auto: true });
  // A warranty that is still running is on the item itself; it joins the history once it has ended.
  if (e.warrantyEndsOn && e.warrantyEndsOn <= today) lines.push({ key: "warranty", on: e.warrantyEndsOn, kind: "warranty", text: "Warranty ended", cost: null, auto: true });
  if (e.createdOn) lines.push({ key: "added", on: e.createdOn, kind: "added", text: "Added to AdFlo", cost: null, auto: true });
  // Newest first; a line on the same day keeps the order it was written in (later lines first).
  return lines.map((l, i) => ({ l, i })).sort((a, b) => b.l.on.localeCompare(a.l.on) || b.i - a.i).map((x) => x.l);
}

/** What servicing, inspecting and repairing it has cost, and when it was last serviced. */
export function historySummary(e: Equipment): { spent: number; lastService: string | null; services: number } {
  const events = e.history ?? [];
  const services = events.filter((h) => h.kind === "service");
  return {
    spent: events.reduce((t, h) => t + (h.cost ?? 0), 0),
    lastService: [e.lastServiceOn ?? null, ...services.map((h) => h.on)].filter((d): d is string => !!d).sort().at(-1) ?? null,
    services: services.length,
  };
}

/** One item's history as a plain document, for filing as a PDF: its details, what upkeep has cost, then every line newest first. */
export function historyText(e: Equipment, today: string): string {
  const sum = historySummary(e);
  const where = [e.identifier, e.location && `Kept at ${e.location}`, e.assignedTo && `With ${e.assignedTo}`].filter(Boolean).join(" · ");
  const out = [`EQUIPMENT HISTORY: ${e.name.toUpperCase()}`];
  if (where) out.push(where);
  out.push(
    `As of ${formatDayLong(today)}`,
    "",
    `Last service: ${sum.lastService ? formatDayLong(sum.lastService) : "None yet"}`,
    `Services logged: ${sum.services}`,
    `Spent on upkeep: ${sum.spent > 0 ? `$${sum.spent.toLocaleString("en-US")}` : "Not recorded"}`,
    "",
  );
  for (const l of timeline(e, today)) out.push(`${formatDayLong(l.on)}  ${l.text}${l.cost !== null ? ` ($${l.cost.toLocaleString("en-US")})` : ""}`);
  return out.join("\n");
}
