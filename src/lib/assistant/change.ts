import { buildEvents } from "@/lib/calendar/logic";
import { formatDayShort, isDay } from "@/lib/dates";
import { tidyPhone } from "@/lib/contacts/logic";
import { CONTACT_CATEGORIES, type Contact } from "@/lib/contacts/types";
import { EQUIPMENT_STATUSES, type Equipment } from "@/lib/equipment/types";
import { logService } from "@/lib/equipment/logic";
import { markPaid, paymentDateError, voidInvoice } from "@/lib/invoices/logic";
import type { Invoice } from "@/lib/invoices/types";
import { renewLicense } from "@/lib/licenses/logic";
import type { License } from "@/lib/licenses/types";
import { completeTask } from "@/lib/projects/logic";
import { PROJECT_STATUSES, type Project } from "@/lib/projects/types";
import { activate, setActive } from "@/lib/vendors/logic";
import { VENDOR_CATEGORIES, type Vendor } from "@/lib/vendors/types";
import type { AuditArea } from "@/lib/audit/logic";
import { clearReminder, setReminderOn, type Reminder } from "@/lib/reminders/logic";
import { looksSensitive } from "./guardrails";

/**
 * Changes to records that already exist: "mark Acme paid", "renew the contractor license to 2027-03-31", "log service on the truck".
 *
 * Same rule as adding: Addy only proposes. The owner presses Approve, and `applyChange` runs the module's own function (the same
 * one its button runs) in the owner's session. Addy never picks a record by id: she names it, and Approve finds it by name. If the name
 * matches no record or more than one, nothing changes and the card says so. Sending, signing and paying are not here, and a delete
 * is only for one record at a time.
 */
export type ChangeService = "invoices" | "licenses" | "equipment" | "contacts" | "vendors" | "projects" | "calendar";
/** The services whose changes are a record being replaced; the calendar's own events (reminders) are a separate list. */
export type RecordService = Exclude<ChangeService, "calendar">;

type Kind = "text" | "email" | "date" | "choice";
interface Rule { kind: Kind; max: number; label: string; options?: readonly string[] }
interface ActionDef {
  /** What the card says, in a sentence: "Mark {target} as paid". */
  title: (target: string, f: Record<string, string>) => string;
  fields: Record<string, Rule>;
  /** Deleting: the card asks twice. */
  destructive?: boolean;
  /** Fields without which the card cannot be built. */
  required?: string[];
}

const text = (label: string, max = 120): Rule => ({ kind: "text", max, label });
const date = (label: string): Rule => ({ kind: "date", max: 10, label });
const choice = (label: string, options: readonly string[]): Rule => ({ kind: "choice", max: 60, label, options });
const email = (label: string): Rule => ({ kind: "email", max: 254, label });

export const CHANGES: Record<ChangeService, Record<string, ActionDef>> = {
  invoices: {
    mark_paid: { title: (t) => `Mark ${t} as paid`, fields: { paidOn: date("Paid on") } },
    void: { title: (t) => `Void ${t}`, fields: {} },
    set: { title: (t) => `Change ${t}`, fields: { dueOn: date("Due"), clientEmail: email("Client email"), notes: text("Notes", 500) } },
    delete: { title: (t) => `Delete ${t}`, fields: {}, destructive: true },
  },
  licenses: {
    renew: { title: (t) => `Mark ${t} renewed`, fields: { expiresOn: date("New expiry"), number: text("License number", 80) } },
    // No expiry here: it only moves through "renew", which keeps the renewal history and puts the required documents back on the list.
    set: { title: (t) => `Change ${t}`, fields: { issuer: text("Issuer"), holder: text("Holder"), number: text("Number", 80), notes: text("Notes", 500) } },
    delete: { title: (t) => `Delete ${t}`, fields: {}, destructive: true },
  },
  equipment: {
    log_service: { title: (t) => `Log service done today on ${t}`, fields: {} },
    set: {
      title: (t) => `Change ${t}`,
      fields: {
        assignedTo: text("Assigned to", 80), location: text("Location", 80), serviceVendor: text("Service vendor", 80), nextServiceOn: date("Next service"),
        warrantyEndsOn: date("Warranty ends"), status: choice("Status", EQUIPMENT_STATUSES.map((s) => s.value)), notes: text("Notes", 500),
      },
    },
    delete: { title: (t) => `Delete ${t}`, fields: {}, destructive: true },
  },
  contacts: {
    set: { title: (t) => `Change ${t}`, fields: { email: email("Email"), phone: text("Phone", 30), company: text("Company"), category: choice("Category", CONTACT_CATEGORIES), notes: text("Notes", 500) } },
    delete: { title: (t) => `Delete ${t}`, fields: {}, destructive: true },
  },
  vendors: {
    activate: { title: (t) => `Activate ${t}`, fields: {} },
    deactivate: { title: (t) => `Switch ${t} to inactive`, fields: {} },
    set: { title: (t) => `Change ${t}`, fields: { contactName: text("Contact person", 80), email: email("Email"), phone: text("Phone", 30), category: choice("Category", VENDOR_CATEGORIES), notes: text("Notes", 500) } },
    delete: { title: (t) => `Delete ${t}`, fields: {}, destructive: true },
  },
  // The calendar only owns reminders. Every other event is a date on a record, so moving it changes that record's date.
  calendar: {
    add_event: { title: (t, f) => `Add "${t}" to the calendar on ${f.on}`, fields: { on: date("Day") }, required: ["on"] },
    move_event: { title: (t, f) => `Move "${t}" to ${f.on}`, fields: { on: date("New day") }, required: ["on"] },
    remove_event: { title: (t) => `Remove "${t}" from the calendar`, fields: {}, destructive: true },
  },
  projects: {
    complete_task: { title: (t) => `Tick off the task "${t}"`, fields: {} },
    set: { title: (t) => `Change ${t}`, fields: { status: choice("Status", PROJECT_STATUSES.map((s) => s.value)), dueOn: date("Due"), client: text("Client"), description: text("Description", 500) } },
  },
};

export const CHANGE_SERVICES = Object.keys(CHANGES) as ChangeService[];
export const CHANGE_TTL_MS = 24 * 60 * 60 * 1000;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface ChangeProposal {
  id: string;
  service: ChangeService;
  action: string;
  /** The record, as Addy named it. Approve looks it up by this name. */
  target: string;
  fields: Record<string, string>;
  title: string;
  lines: { label: string; value: string }[];
  /** The service's own page, for Edit. */
  href: string;
  destructive: boolean;
  expiresAt: number;
}

export type ChangeBuilt = { ok: true; proposal: ChangeProposal } | { ok: false; error: string };

/** Checks what Claude wants to change against the rules above and turns it into a card. */
export function buildChange(service: string, action: string, targetRaw: unknown, input: unknown, now: number, id: string): ChangeBuilt {
  if (!(CHANGE_SERVICES as string[]).includes(service)) return { ok: false, error: `I can change records only in: ${CHANGE_SERVICES.join(", ")}.` };
  const def = CHANGES[service as ChangeService][action];
  if (!def) return { ok: false, error: `In ${service} I can do: ${Object.keys(CHANGES[service as ChangeService]).join(", ")}.` };
  const target = typeof targetRaw === "string" ? targetRaw.trim().replace(/\s+/g, " ") : "";
  if (!target) return { ok: false, error: "Ask the owner which record they mean." };
  if (target.length > 120) return { ok: false, error: "The record name is too long." };
  if (looksSensitive(target)) return { ok: false, error: "That looks like a card number, Social Security number or password. I do not pass those along." };
  const given = input && typeof input === "object" && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
  const fields: Record<string, string> = {};
  for (const [key, raw] of Object.entries(given)) {
    const rule = def.fields[key];
    if (!rule) continue;
    if (typeof raw !== "string" && typeof raw !== "number") return { ok: false, error: `${key} must be text.` };
    const value = String(raw).trim();
    if (!value) continue;
    if (value.length > rule.max) return { ok: false, error: `${key} is too long (the limit is ${rule.max} characters).` };
    if (looksSensitive(value)) return { ok: false, error: `${key} looks like a card number, Social Security number or password. I do not pass those along.` };
    if (rule.kind === "email" && !EMAIL.test(value)) return { ok: false, error: `${key} is not an email address.` };
    if (rule.kind === "date" && !isDay(value)) return { ok: false, error: `${key} must be a real date written YYYY-MM-DD.` };
    if (rule.kind === "choice" && !rule.options?.includes(value)) return { ok: false, error: `${key} must be one of: ${rule.options?.join(", ")}.` };
    fields[key] = value;
  }
  const lacking = (def.required ?? []).filter((k) => !fields[k]);
  if (lacking.length) return { ok: false, error: `Ask the owner for: ${lacking.map((k) => def.fields[k]?.label ?? k).join(", ")}.` };
  if (action === "set" && Object.keys(fields).length === 0) return { ok: false, error: `Say what to change: ${Object.keys(def.fields).join(", ")}.` };
  const lines = [{ label: "Record", value: target }, ...Object.entries(fields).map(([k, v]) => ({ label: def.fields[k].label, value: v }))];
  return { ok: true, proposal: { id, service: service as ChangeService, action, target, fields, title: def.title(target, fields), lines, href: `/app/${service}`, destructive: !!def.destructive, expiresAt: now + CHANGE_TTL_MS } };
}

/** Finds the one record the owner meant: an exact name first, then every word of what Addy wrote appearing in it. More or fewer than one is not a match. */
export function findOne<T>(list: T[], label: (x: T) => string, target: string): { ok: true; record: T } | { ok: false; error: string } {
  const want = target.toLowerCase().trim();
  const exact = list.filter((x) => label(x).toLowerCase() === want);
  if (exact.length === 1) return { ok: true, record: exact[0] };
  const words = want.split(/\s+/).filter(Boolean);
  const loose = list.filter((x) => { const l = label(x).toLowerCase(); return words.every((w) => l.includes(w)); });
  const hits = exact.length > 1 ? exact : loose;
  if (hits.length === 1) return { ok: true, record: hits[0] };
  if (hits.length === 0) return { ok: false, error: `I could not find "${target}". Check the name and ask Addy again.` };
  return { ok: false, error: `More than one record matches "${target}" (${hits.slice(0, 4).map(label).join("; ")}). Ask Addy again with the full name.` };
}

export interface ChangeContext {
  today: string;
  now: number;
  invoices: Invoice[];
  licenses: License[];
  equipment: Equipment[];
  contacts: Contact[];
  vendors: Vendor[];
  projects: Project[];
  reminders: Reminder[];
  newId: (prefix: string) => string;
}

export interface Audit { verb: string; what: string; area: AuditArea; href: string }
/** `before` and `after` are the whole record. `after: null` is a delete, and Undo puts `before` back. */
export type Changed =
  | { ok: true; service: RecordService; id: string; before: unknown; after: unknown | null; text: string; audit: Audit }
  /** A change to the calendar's own reminders: the whole list before and after, so Undo can put it back. */
  | { ok: true; service: "calendar"; reminders: { before: Reminder[]; after: Reminder[] }; text: string; audit: Audit }
  | { ok: false; error: string };

const AREAS = { invoices: "Invoices", licenses: "Licenses", equipment: "Equipment", contacts: "Contacts", vendors: "Vendors", projects: "Tasks", calendar: "Calendar" } as const satisfies Record<ChangeService, AuditArea>;
export const changeArea = (s: ChangeService) => AREAS[s];

const patch = <T extends object>(r: T, f: Record<string, string>, allowed: (keyof T & string)[]): T => {
  const out = { ...r } as Record<string, unknown>;
  for (const k of allowed) if (f[k] !== undefined) out[k] = f[k];
  return out as T;
};

/** Turns an approved change into the record as the module's own button would leave it. Pure: the caller writes it and Undo restores `before`. */
export function applyChange(p: ChangeProposal, ctx: ChangeContext): Changed {
  if (ctx.now > p.expiresAt) return { ok: false, error: "This proposal expired. Ask Addy again." };
  const f = p.fields;
  const done = (id: string, before: unknown, after: unknown | null, text: string, verb: string, what: string): Changed =>
    ({ ok: true, service: p.service as RecordService, id, before, after, text, audit: { verb, what, area: AREAS[p.service], href: p.href } });
  const verb = "approved Addy's proposal:";

  if (p.service === "invoices") {
    const r = findOne(ctx.invoices, (i) => `${i.number} ${i.client}`, p.target);
    if (!r.ok) return r;
    const inv = r.record;
    const name = `${inv.number} (${inv.client})`;
    if (p.action === "mark_paid") {
      if (inv.status === "paid") return { ok: false, error: `${name} is already marked paid.` };
      if (inv.status === "void") return { ok: false, error: `${name} is void. Reopen it in Invoices first.` };
      if (inv.status === "draft") return { ok: false, error: `${name} is still a draft and has not been sent. Send it from Invoices first.` };
      const day = f.paidOn || ctx.today;
      const bad = paymentDateError(inv, day, ctx.today);
      if (bad) return { ok: false, error: bad };
      return done(inv.id, inv, markPaid(inv, day), `${name} marked paid.`, verb, `marking ${name} paid`);
    }
    if (p.action === "void") {
      if (inv.status === "void") return { ok: false, error: `${name} is already void.` };
      if (inv.status === "paid") return { ok: false, error: `${name} is paid. It cannot be voided.` };
      return done(inv.id, inv, voidInvoice(inv), `${name} voided.`, verb, `voiding ${name}`);
    }
    if (p.action === "set") return done(inv.id, inv, patch(inv, f, ["dueOn", "clientEmail", "notes"]), `${name} updated.`, verb, `changing ${name}`);
    if (p.action === "delete") {
      if (inv.status !== "draft" && inv.status !== "void") return { ok: false, error: `${name} has been sent or paid. Only drafts and void invoices can be deleted. Void it first.` };
      return done(inv.id, inv, null, `${name} deleted.`, verb, `deleting ${name}`);
    }
  }

  if (p.service === "licenses") {
    const r = findOne(ctx.licenses, (l) => l.name, p.target);
    if (!r.ok) return r;
    const lic = r.record;
    if (p.action === "renew") {
      const next = renewLicense(lic, ctx.today, { expiresOn: f.expiresOn, number: f.number });
      return done(lic.id, lic, next, `${lic.name} renewed until ${next.expiresOn}. Its required documents are back on the list to collect.`, verb, `renewing ${lic.name}`);
    }
    if (p.action === "set") return done(lic.id, lic, patch(lic, f, ["issuer", "holder", "number", "notes"]), `${lic.name} updated.`, verb, `changing ${lic.name}`);
    if (p.action === "delete") return done(lic.id, lic, null, `${lic.name} deleted.`, verb, `deleting ${lic.name}`);
  }

  if (p.service === "equipment") {
    const r = findOne(ctx.equipment, (e) => `${e.name} ${e.identifier}`, p.target);
    if (!r.ok) return r;
    const eq = r.record;
    if (p.action === "log_service") return done(eq.id, eq, logService(eq, ctx.today, ctx.newId("h")), `Service logged on ${eq.name}.`, verb, `logging service on ${eq.name}`);
    if (p.action === "set") return done(eq.id, eq, patch(eq, f, ["assignedTo", "location", "serviceVendor", "nextServiceOn", "warrantyEndsOn", "status", "notes"] as (keyof Equipment & string)[]), `${eq.name} updated.`, verb, `changing ${eq.name}`);
    if (p.action === "delete") return done(eq.id, eq, null, `${eq.name} deleted.`, verb, `deleting ${eq.name}`);
  }

  if (p.service === "contacts") {
    const r = findOne(ctx.contacts, (c) => `${c.name} ${c.company}`, p.target);
    if (!r.ok) return r;
    const c = r.record;
    if (p.action === "set") return done(c.id, c, patch(c, f.phone ? { ...f, phone: tidyPhone(f.phone) } : f, ["email", "phone", "company", "category", "notes"]), `${c.name} updated.`, verb, `changing ${c.name}`);
    if (p.action === "delete") return done(c.id, c, null, `${c.name} deleted.`, verb, `deleting ${c.name}`);
  }

  if (p.service === "vendors") {
    const r = findOne(ctx.vendors, (v) => v.name, p.target);
    if (!r.ok) return r;
    const v = r.record;
    if (p.action === "activate") {
      const next = v.status === "inactive" ? setActive(v, true) : activate(v, ctx.today);
      if (next === v) return { ok: false, error: v.status === "active" ? `${v.name} is already active.` : `${v.name} is still missing required documents, so it cannot be activated yet.` };
      return done(v.id, v, next, `${v.name} is now active.`, verb, `activating ${v.name}`);
    }
    if (p.action === "deactivate") {
      const next = setActive(v, false);
      if (next === v) return { ok: false, error: `${v.name} is not active, so there is nothing to switch off.` };
      return done(v.id, v, next, `${v.name} switched to inactive.`, verb, `switching ${v.name} to inactive`);
    }
    if (p.action === "set") return done(v.id, v, patch(v, f, ["contactName", "email", "phone", "category", "notes"]), `${v.name} updated.`, verb, `changing ${v.name}`);
    if (p.action === "delete") return done(v.id, v, null, `${v.name} deleted.`, verb, `deleting ${v.name}`);
  }

  if (p.service === "projects") {
    if (p.action === "complete_task") {
      const open = ctx.projects.flatMap((pr) => pr.tasks.filter((t) => !t.done).map((t) => ({ project: pr, task: t })));
      const r = findOne(open, (x) => x.task.title, p.target);
      if (!r.ok) return r;
      const { project, task } = r.record;
      return done(project.id, project, { ...project, tasks: completeTask(project.tasks, task.id, ctx.today, ctx.newId("t")) }, `"${task.title}" ticked off.`, verb, `ticking off "${task.title}"`);
    }
    const r = findOne(ctx.projects, (pr) => pr.name, p.target);
    if (!r.ok) return r;
    if (p.action === "set") return done(r.record.id, r.record, patch(r.record, f, ["status", "dueOn", "client", "description"]), `${r.record.name} updated.`, verb, `changing ${r.record.name}`);
  }

  if (p.service === "calendar") {
    const note = (text: string, before: Reminder[], after: Reminder[], what: string): Changed =>
      ({ ok: true, service: "calendar", reminders: { before, after }, text, audit: { verb, what, area: "Calendar", href: "/app/calendar" } });
    if (p.action === "add_event") {
      const id = ctx.newId("rem-cal");
      return note(`Added to the calendar for ${formatDayShort(f.on)}: ${p.target}.`, ctx.reminders, setReminderOn(ctx.reminders, { id, text: p.target, area: "Tasks", href: "/app/calendar" }, f.on), `adding "${p.target}" to the calendar on ${f.on}`);
    }
    const events = buildEvents({ invoices: ctx.invoices, licenses: ctx.licenses, projects: ctx.projects, vendors: ctx.vendors, reminders: ctx.reminders, equipment: ctx.equipment }, ctx.today);
    const r = findOne(events, (e) => `${e.title} ${e.detail}`, p.target);
    if (!r.ok) return r;
    const ev = r.record;
    const moved = (service: RecordService, id: string, before: unknown, after: unknown, what: string): Changed =>
      ({ ok: true, service, id, before, after, text: `"${ev.title}" moved to ${formatDayShort(f.on)}.`, audit: { verb, what, area: "Calendar", href: "/app/calendar" } });
    const own = ctx.reminders.find((x) => x.id === ev.id);

    if (p.action === "remove_event") {
      if (!own) return { ok: false, error: `"${ev.title}" comes from ${ev.kind}, not from a calendar reminder, so I cannot remove it here. Change or finish it in ${ev.kind}.` };
      return note(`Removed from the calendar: ${own.text}.`, ctx.reminders, clearReminder(ctx.reminders, own.id), `removing "${own.text}" from the calendar`);
    }
    if (own) return note(`"${own.text}" moved to ${formatDayShort(f.on)}.`, ctx.reminders, setReminderOn(ctx.reminders, { id: own.id, text: own.text, area: own.area, href: own.href }, f.on), `moving "${own.text}" to ${f.on}`);
    const what = `moving "${ev.title}" to ${f.on}`;
    if (ev.id.startsWith("inv-")) {
      const inv = ctx.invoices.find((i) => `inv-${i.id}` === ev.id);
      if (!inv) return { ok: false, error: "I could not find that invoice any more." };
      if (f.on < inv.issuedOn) return { ok: false, error: `${inv.number} was issued on ${inv.issuedOn}, so it cannot be due before that.` };
      return moved("invoices", inv.id, inv, { ...inv, dueOn: f.on }, what);
    }
    if (ev.id.startsWith("task-")) {
      const proj = ctx.projects.find((pr) => pr.tasks.some((t) => `task-${t.id}` === ev.id));
      if (!proj) return { ok: false, error: "I could not find that task any more." };
      return moved("projects", proj.id, proj, { ...proj, tasks: proj.tasks.map((t) => (`task-${t.id}` === ev.id ? { ...t, dueOn: f.on } : t)) }, what);
    }
    if (ev.id.startsWith("ms-")) {
      const proj = ctx.projects.find((pr) => (pr.milestones ?? []).some((m) => `ms-${m.id}` === ev.id));
      if (!proj) return { ok: false, error: "I could not find that milestone any more." };
      return moved("projects", proj.id, proj, { ...proj, milestones: (proj.milestones ?? []).map((m) => (`ms-${m.id}` === ev.id ? { ...m, dueOn: f.on } : m)) }, what);
    }
    const eq = /^eq-(.+)-(svc|insp)$/.exec(ev.id);
    if (eq) {
      const item = ctx.equipment.find((e) => e.id === eq[1]);
      if (!item) return { ok: false, error: "I could not find that equipment any more." };
      return moved("equipment", item.id, item, { ...item, ...(eq[2] === "svc" ? { nextServiceOn: f.on } : { nextInspectionOn: f.on }) }, what);
    }
    // Everything else is a date someone else sets (a license's expiry, a vendor's document, a warranty): moving it on the calendar would make the record wrong.
    const why = ev.kind === "Licenses" ? "Expiry and renewal dates come from the issuer. If it was renewed, ask me to renew it with the new expiry date." : `That date belongs to the ${ev.kind} record, so change it there.`;
    return { ok: false, error: `I will not move "${ev.title}" on the calendar. ${why}` };
  }

  return { ok: false, error: "I could not do that change." };
}
