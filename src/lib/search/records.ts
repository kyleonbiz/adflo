import type { Contact } from "@/lib/contacts/types";
import { daysBetween, formatDayLong } from "@/lib/dates";
import type { DashboardSources } from "@/lib/dashboard/logic";
import { formatMoney } from "@/lib/invoices/logic";

/** One record found by the search box: what it is, where it is, and when it expires or falls due (if it has a date). */
export interface RecordHit {
  key: string;
  title: string;
  detail: string;
  href: string;
  kind: "License" | "Vendor" | "Equipment" | "Invoice" | "Contact" | "Project" | "Task";
  /** The date that matters for "expiring" searches, `YYYY-MM-DD`. */
  dueOn: string | null;
}

/** "expiring" and "expires" find what ends within this many days (and what already has). */
export const EXPIRING_WITHIN_DAYS = 60;
export const MAX_RECORD_HITS = 8;

const lower = (s: unknown) => (typeof s === "string" ? s.toLowerCase() : "");
const FILTER_WORDS = new Set(["expiring", "expires", "expire", "expired"]);

/** The search words with the date filter taken out of them: "insurance expiring" is the word "insurance" and the expiring filter. */
export function parseQuery(query: string): { words: string[]; filter: "none" | "expiring" | "expired" } {
  const all = query.toLowerCase().split(/\s+/).filter(Boolean);
  const filter = all.includes("expired") ? "expired" : all.some((w) => FILTER_WORDS.has(w)) ? "expiring" : "none";
  return { words: all.filter((w) => !FILTER_WORDS.has(w)), filter };
}

const when = (day: string | null, today: string): string => {
  if (!day) return "";
  const d = daysBetween(today, day);
  return d < 0 ? `ended ${formatDayLong(day)}` : d === 0 ? "ends today" : `ends ${formatDayLong(day)} (${d} ${d === 1 ? "day" : "days"})`;
};

/**
 * Searches the business's own records (licenses and insurance, vendors, equipment and assets, invoices, contacts, projects and tasks)
 * by name, number, company, location, category and the like, so one box finds a thing wherever it is kept. Add "expiring" to see what
 * ends in the next 60 days (licenses, insurance, vendor documents and equipment), or "expired" for what already has. Every word typed must match. Pure.
 */
export function searchRecords(src: DashboardSources & { contacts?: Contact[] }, query: string, today: string): RecordHit[] {
  const { words, filter } = parseQuery(query);
  if (words.length === 0 && filter === "none") return [];
  const hits: (RecordHit & { rank: number })[] = [];
  const horizon = EXPIRING_WITHIN_DAYS;

  const add = (hit: Omit<RecordHit, "detail"> & { detail: string; fields: unknown[] }) => {
    const hay = hit.fields.map(lower).join(" ");
    if (!words.every((w) => hay.includes(w))) return;
    if (filter !== "none") {
      if (!hit.dueOn || hit.kind === "Task" || hit.kind === "Invoice") return; // tasks and invoices fall due; they do not expire
      const d = daysBetween(today, hit.dueOn);
      if (filter === "expired" ? d >= 0 : d > horizon) return;
    }
    const title = lower(hit.title);
    const { fields: _fields, ...rest } = hit;
    void _fields;
    hits.push({ ...rest, rank: words.length > 0 && words.every((w) => title.includes(w)) ? 0 : 1 });
  };

  for (const l of src.licenses) {
    add({ key: `lic-${l.id}`, title: l.name, kind: "License", href: `/app/licenses?q=${encodeURIComponent(l.name)}`, dueOn: l.expiresOn,
      detail: [l.category === "insurance" ? "Insurance" : "License", when(l.expiresOn, today), l.issuer].filter(Boolean).join(" · "),
      fields: [l.name, l.issuer, l.number, l.holder, l.category, l.notes] });
  }
  for (const v of src.vendors) {
    const expiries = v.documents.filter((d) => d.required && d.expiresOn).map((d) => d.expiresOn as string).sort();
    const due = expiries[0] ?? v.contractEndsOn ?? null;
    add({ key: `ven-${v.id}`, title: v.name, kind: "Vendor", href: `/app/vendors?q=${encodeURIComponent(v.name)}`, dueOn: due,
      detail: ["Vendor", v.contactName, due ? when(due, today) : ""].filter(Boolean).join(" · "),
      fields: [v.name, v.contactName, v.email, v.phone, v.category, v.notes, ...v.documents.map((d) => d.type)] });
  }
  for (const e of src.equipment ?? []) {
    const dates = [e.nextServiceOn, e.nextInspectionOn].filter((d): d is string => !!d).sort();
    add({ key: `eq-${e.id}`, title: e.name, kind: "Equipment", href: `/app/equipment?q=${encodeURIComponent(e.name)}`, dueOn: dates[0] ?? null,
      detail: ["Equipment", e.assignedTo || e.location, dates[0] ? `next due ${formatDayLong(dates[0])}` : ""].filter(Boolean).join(" · "),
      fields: [e.name, e.identifier, e.location, e.assignedTo, e.type, e.serviceVendor, e.notes] });
  }
  for (const i of src.invoices) {
    add({ key: `inv-${i.id}`, title: `${i.number} · ${i.client}`, kind: "Invoice", href: `/app/invoices?q=${encodeURIComponent(i.number)}`, dueOn: i.status === "sent" ? i.dueOn : null,
      detail: ["Invoice", formatMoney(i.amountCents), i.status === "sent" ? `due ${formatDayLong(i.dueOn)}` : i.status].join(" · "),
      fields: [i.number, i.client, i.clientEmail, i.description] });
  }
  for (const c of src.contacts ?? []) {
    add({ key: `con-${c.id}`, title: c.name, kind: "Contact", href: `/app/contacts?q=${encodeURIComponent(c.name)}`, dueOn: null,
      detail: ["Contact", c.company, c.category].filter(Boolean).join(" · "), fields: [c.name, c.company, c.email, c.phone, c.category, c.notes] });
  }
  for (const p of src.projects) {
    add({ key: `proj-${p.id}`, title: p.name, kind: "Project", href: `/app/projects?view=projects&q=${encodeURIComponent(p.name)}`, dueOn: null,
      detail: ["Project", p.client].filter(Boolean).join(" · "), fields: [p.name, p.client, p.description] });
    for (const t of p.tasks) {
      if (t.done) continue;
      add({ key: `task-${t.id}`, title: t.title, kind: "Task", href: `/app/projects?q=${encodeURIComponent(t.title)}`, dueOn: t.dueOn,
        detail: ["Task", p.name, t.dueOn ? `due ${formatDayLong(t.dueOn)}` : ""].filter(Boolean).join(" · "), fields: [t.title, t.assignee, p.name] });
    }
  }

  return hits
    .sort((a, b) => (filter !== "none" ? (a.dueOn ?? "").localeCompare(b.dueOn ?? "") : a.rank - b.rank || a.title.localeCompare(b.title)))
    .slice(0, MAX_RECORD_HITS)
    .map(({ rank: _rank, ...hit }) => { void _rank; return hit; });
}
