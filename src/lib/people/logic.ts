import { toCsv } from "@/lib/csv";
import { isDay } from "@/lib/dates";
import { daysLeft, licenseStatus } from "@/lib/licenses/logic";
import type { License, LicenseStatus } from "@/lib/licenses/types";
import type { Equipment } from "@/lib/equipment/types";
import { reviewState } from "./records";
import { PERSON_KINDS, PERSON_STATUSES, type Person } from "./types";

export const kindLabel = (k: Person["kind"]) => PERSON_KINDS.find((x) => x.value === k)?.label ?? k;
export const statusLabel = (s: Person["status"]) => PERSON_STATUSES.find((x) => x.value === s)?.label ?? s;

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

export interface PersonForm { name: string; role: string; kind: string; status: string; email: string; phone: string; startedOn: string; endedOn: string; notes: string; nextReviewOn?: string }

/** Field-by-field problems with a form, keyed by field. Empty when it is fine. */
export function validatePerson(f: PersonForm): Record<string, string> {
  const e: Record<string, string> = {};
  if (f.name.trim().length < 2) e.name = "Enter a name";
  if (f.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) e.email = "Enter a valid email";
  if (f.startedOn && !isDay(f.startedOn)) e.startedOn = "Enter a valid date";
  if (f.endedOn && !isDay(f.endedOn)) e.endedOn = "Enter a valid date";
  if (f.nextReviewOn && !isDay(f.nextReviewOn)) e.nextReviewOn = "Enter a valid date";
  if (f.startedOn && f.endedOn && isDay(f.startedOn) && isDay(f.endedOn) && f.endedOn < f.startedOn) e.endedOn = "Cannot be before the start date";
  return e;
}

/** A credential belongs to a person by link, or, for older records, by the holder's name matching exactly. */
export function credentialsOf(person: Person, licenses: License[]): License[] {
  const name = norm(person.name);
  return licenses.filter((l) => (l.personId ? l.personId === person.id : !!l.holder && norm(l.holder) === name));
}

/** Equipment on loan to a person: the free-text "assigned to" matches their name. */
export function equipmentOf(person: Person, equipment: Equipment[]): Equipment[] {
  const name = norm(person.name);
  return equipment.filter((e) => !!e.assignedTo && norm(e.assignedTo) === name && e.status !== "retired");
}

export interface PersonCredentialSummary { total: number; expired: number; expiring: number; worst: LicenseStatus | null; nextExpiry: { name: string; on: string; daysLeft: number } | null }

/** How a person's credentials stand today. Former people raise nothing. */
export function credentialSummary(person: Person, licenses: License[], today: string): PersonCredentialSummary {
  const mine = credentialsOf(person, licenses);
  let expired = 0, expiring = 0;
  let next: PersonCredentialSummary["nextExpiry"] = null;
  const rank: LicenseStatus[] = ["expired", "expiring", "renewal_window", "active"];
  let worst: LicenseStatus | null = null;
  for (const l of mine) {
    const s = licenseStatus(l, today);
    if (s === "expired") expired++;
    if (s === "expiring") expiring++;
    if (worst === null || rank.indexOf(s) < rank.indexOf(worst)) worst = s;
    const left = daysLeft(l, today);
    if (left >= 0 && (!next || left < next.daysLeft)) next = { name: l.name, on: l.expiresOn, daysLeft: left };
  }
  return { total: mine.length, expired, expiring, worst, nextExpiry: next };
}

export interface PeopleSummary { total: number; active: number; former: number; withExpired: number; withExpiring: number; reviewsDue: number }

export function summarize(people: Person[], licenses: License[], today: string): PeopleSummary {
  const current = people.filter((p) => p.status === "active");
  let withExpired = 0, withExpiring = 0, reviewsDue = 0;
  for (const p of current) {
    if (reviewState(p, today)) reviewsDue++;
    const s = credentialSummary(p, licenses, today);
    if (s.expired > 0) withExpired++;
    else if (s.expiring > 0) withExpiring++;
  }
  return { total: people.length, active: current.length, former: people.length - current.length, withExpired, withExpiring, reviewsDue };
}

/** When someone becomes former, stamp the end date if none was set, and keep the record (never delete history). */
export function markFormer(p: Person, today: string): Person {
  return { ...p, status: "former", endedOn: p.endedOn ?? today };
}

/** A person from the form. Editing keeps what the form does not show: their personnel file (pass the existing person). */
export function personFromForm(f: PersonForm, id: string, today: string, createdOn?: string, existing?: Person): Person {
  const next: Person = {
    id, name: f.name.trim(), role: f.role.trim(), kind: PERSON_KINDS.some((k) => k.value === f.kind) ? (f.kind as Person["kind"]) : "employee",
    status: f.status === "former" ? "former" : "active", email: f.email.trim(), phone: f.phone.trim(),
    startedOn: f.startedOn || null, endedOn: f.status === "former" ? (f.endedOn || today) : null, notes: f.notes.trim(), createdOn: createdOn ?? today,
  };
  if (existing?.records) next.records = existing.records;
  if (f.nextReviewOn) next.nextReviewOn = f.nextReviewOn;
  return next;
}

export function peopleToCsv(people: Person[]): string {
  const head = ["Name", "Role", "Type", "Status", "Email", "Phone", "Started", "Ended"];
  return toCsv([head, ...people.map((p) => [p.name, p.role, kindLabel(p.kind), statusLabel(p.status), p.email, p.phone, p.startedOn ?? "", p.endedOn ?? ""])]);
}
