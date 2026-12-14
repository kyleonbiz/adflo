import { addDays, formatDayLong, isDay } from "@/lib/dates";
import { RECORD_KINDS, type Person, type PersonRecord, type RecordKind } from "./types";

/** A personnel file keeps this many lines; the oldest go first. */
export const MAX_RECORDS = 300;
/** A review counts as due soon this many days ahead of its date. */
export const REVIEW_SOON_DAYS = 30;

export const recordKindLabel = (k: string) => RECORD_KINDS.find((x) => x.value === k)?.label ?? k;

const oneLine = (s: string) => s.replace(/[\r\n\u0000-\u001f]+/g, " ").replace(/\s{2,}/g, " ").trim().slice(0, 500);

export interface RecordInput { on: string; kind: string; text: string; nextReviewOn?: string }

/** Why a new line cannot be added, or null when it can. */
export function recordProblem(i: RecordInput): string | null {
  if (!oneLine(i.text)) return "Say what happened.";
  if (!isDay(i.on)) return "Use a real date.";
  if (!RECORD_KINDS.some((k) => k.value === i.kind)) return "Pick what kind of entry this is.";
  if (i.nextReviewOn && !isDay(i.nextReviewOn)) return "Use a real date for the next review.";
  return null;
}

/** The line a person typed in, or null when there is nothing to record. */
export function manualRecord(id: string, i: RecordInput): PersonRecord | null {
  if (recordProblem(i)) return null;
  return { id, on: i.on, kind: i.kind as RecordKind, text: oneLine(i.text) };
}

/** The person with one more line in their file. A review entered with a next-review date sets when the next one is due. */
export function withRecord(p: Person, rec: PersonRecord, nextReviewOn?: string): Person {
  const next: Person = { ...p, records: [...(p.records ?? []), rec].slice(-MAX_RECORDS) };
  if (rec.kind === "review" && nextReviewOn && isDay(nextReviewOn)) next.nextReviewOn = nextReviewOn;
  return next;
}

export interface FileLine { key: string; on: string; kind: RecordKind | "joined" | "left"; text: string; auto: boolean }

/** The whole file, newest first: what was recorded, plus when they started and left (from their own record). */
export function fileLines(p: Person): FileLine[] {
  const lines: FileLine[] = (p.records ?? []).map((r) => ({ key: r.id, on: r.on, kind: r.kind, text: r.text, auto: false }));
  if (p.startedOn) lines.push({ key: "joined", on: p.startedOn, kind: "joined", text: "Started", auto: true });
  if (p.endedOn) lines.push({ key: "left", on: p.endedOn, kind: "left", text: "Left", auto: true });
  // Newest first; lines on the same day keep the order they were written in (later first).
  return lines.map((l, i) => ({ l, i })).sort((a, b) => b.l.on.localeCompare(a.l.on) || b.i - a.i).map((x) => x.l);
}

export type ReviewState = "overdue" | "soon" | null;

/** Whether a review is overdue or coming up. Former people raise nothing. */
export function reviewState(p: Person, today: string): ReviewState {
  if (p.status !== "active" || !p.nextReviewOn) return null;
  if (p.nextReviewOn < today) return "overdue";
  return p.nextReviewOn <= addDays(today, REVIEW_SOON_DAYS) ? "soon" : null;
}

export interface FileSummary { entries: number; lastReview: string | null; reviews: number; trainings: number; safety: number; nextReview: string | null; state: ReviewState }

export function fileSummary(p: Person, today: string): FileSummary {
  const recs = p.records ?? [];
  const reviews = recs.filter((r) => r.kind === "review");
  return {
    entries: recs.length,
    lastReview: reviews.map((r) => r.on).sort().at(-1) ?? null,
    reviews: reviews.length,
    trainings: recs.filter((r) => r.kind === "training").length,
    safety: recs.filter((r) => r.kind === "safety").length,
    nextReview: p.nextReviewOn ?? null,
    state: reviewState(p, today),
  };
}

/** A person's file as a plain document, for filing as a PDF: who they are, how it stands, then every line newest first. */
export function fileText(p: Person, today: string): string {
  const s = fileSummary(p, today);
  const who = [p.role, p.kind === "employee" ? "Employee" : p.kind === "contractor" ? "Contractor" : "Other", p.status === "former" ? "Former" : "Active"].filter(Boolean).join(" · ");
  const out = [`PERSONNEL FILE: ${p.name.toUpperCase()}`, who, `As of ${formatDayLong(today)}`, ""];
  out.push(`Last review: ${s.lastReview ? formatDayLong(s.lastReview) : "None recorded"}`);
  out.push(`Next review due: ${s.nextReview ? formatDayLong(s.nextReview) : "Not set"}`);
  out.push(`Entries: ${s.entries} (${s.reviews} review${s.reviews === 1 ? "" : "s"}, ${s.trainings} training, ${s.safety} safety)`, "");
  for (const l of fileLines(p)) out.push(`${formatDayLong(l.on)}  [${l.auto ? (l.kind === "joined" ? "Started" : "Left") : recordKindLabel(l.kind)}] ${l.auto ? "" : l.text}`.trimEnd());
  return out.join("\n");
}
