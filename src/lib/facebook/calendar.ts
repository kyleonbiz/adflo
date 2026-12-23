/**
 * The 90-day Facebook calendar (docs/facebook-content-strategy.md): four feed posts a week, Monday, Tuesday, Thursday and Friday, each with an
 * assigned subject, objective and visual direction. After week 12 the calendar does not restart: it keeps the same four-day rhythm and takes new
 * topics from AFTER_TOPICS. Pure, so it can be tested and imported anywhere.
 */

/** The first Monday. Dates are plain calendar dates (YYYY-MM-DD) in the audience's time zone. */
export const CAMPAIGN_START = "2027-01-04";
export const AUDIENCE_TZ = "America/Los_Angeles";

export type PostKind = "problem" | "demo" | "tips" | "brand" | "conversion";

export interface CalendarEntry { week: number; day: 1 | 2 | 4 | 5; subject: string; visual: string; kind?: PostKind; addy?: boolean; review?: boolean; trial?: boolean; picture?: string }

const MON = 1, TUE = 2, THU = 4, FRI = 5;
const e = (week: number, day: 1 | 2 | 4 | 5, subject: string, visual: string, more: Partial<CalendarEntry> = {}): CalendarEntry => ({ week, day, subject, visual, ...more });

export const MONTHS: Record<number, { name: string; objective: string }> = {
  1: { name: "Introduce AdFlo and build awareness", objective: "Make people recognize the administrative problems AdFlo addresses and understand what the platform is." },
  2: { name: "Demonstrate value and build credibility", objective: "Show how AdFlo fits into everyday business operations and introduce its individual capabilities." },
  3: { name: "Conversion, differentiation and trust", objective: "Turn awareness into website visits, trial registrations and prospective customers." },
};

export const WEEK_THEMES: Record<number, string> = {
  1: "The administrative problem", 2: "Introduce the solution", 3: "Contractors and skilled trades", 4: "Property management",
  5: "Administrative efficiency", 6: "Records and organization", 7: "Workflows and reminders", 8: "Addy and intelligent assistance",
  9: "Who AdFlo is for", 10: "Differentiation", 11: "Product value and trial", 12: "Brand reinforcement and conversion",
};

export const ENTRIES: readonly CalendarEntry[] = [
  e(1, MON, "Running a business shouldn't mean drowning in paperwork.", "Professional photo of an overwhelmed business owner at a desk."),
  e(1, TUE, "Renewal dates in one place: licenses and insurance certificates, with reminders before they lapse.", "The Licenses & Renewals screen from the product."),
  e(1, THU, "5 administrative tasks that consume more time than they should.", "Five-slide educational carousel."),
  e(1, FRI, "Your business has enough moving parts. Your administration shouldn't add to the chaos.", "Clean branded graphic with a short headline."),
  e(2, MON, "What happens when business information lives in five different places?", "Split-screen illustration: scattered documents versus organized records."),
  e(2, TUE, "Take a closer look at AdFlo.", "Short screen-recording walkthrough."),
  e(2, THU, "Why keeping organized records matters.", "Professional office photography with three practical tips."),
  e(2, FRI, "AdFlo launches today, January 15. Say it plainly: it is live, who it is for, and where to look. Do not claim anything about launch offers, pricing or numbers.", "The hand-made launch picture.", { kind: "conversion", review: true, picture: "launch" }),
  e(3, MON, "Running jobs is one thing. Keeping up with the paperwork is another.", "Contractor at a desk reviewing job paperwork."),
  e(3, TUE, "How organized administrative records help contractors.", "Product screenshot with relevant records functionality highlighted."),
  e(3, THU, "4 administrative habits every contractor should develop.", "Educational carousel."),
  e(3, FRI, "Your time is better spent running your business than chasing paperwork.", "Contractor-focused branded graphic."),
  e(4, MON, "Managing properties means managing a lot of information.", "Property manager working at a computer."),
  e(4, TUE, "A closer look at organizing property-related administration.", "Actual AdFlo interface demonstration."),
  e(4, THU, "5 things property managers should keep organized.", "Checklist carousel."),
  e(4, FRI, "Less administrative confusion. More organized operations.", "Premium AdFlo branded graphic."),
  e(5, MON, "How much time does your business spend on repetitive administrative work?", "Relatable office photo."),
  e(5, TUE, "Demonstrate an AdFlo administrative workflow.", "Screen-recording with captions."),
  e(5, THU, "The difference between being busy and being organized.", "Two-panel educational graphic."),
  e(5, FRI, "Better organization starts with better systems.", "Minimalist brand graphic."),
  e(6, MON, "Can you find an important business document when you actually need it?", "Messy paperwork versus organized digital records."),
  e(6, TUE, "Explore AdFlo's record-management capabilities.", "Product screenshot carousel."),
  e(6, THU, "A simple system for keeping business information organized.", "Four- to five-slide educational carousel."),
  e(6, FRI, "Business information should be organized, accessible and useful.", "Branded typography graphic."),
  e(7, MON, "How many important tasks are currently being tracked in your head?", "Relatable illustration of an overloaded professional."),
  e(7, TUE, "Show how AdFlo supports reminders and workflows.", "Actual platform walkthrough."),
  e(7, THU, "Why relying on memory isn't an administrative strategy.", "Educational graphic with practical advice."),
  e(7, FRI, "Give your business a more consistent administrative routine.", "Clean AdFlo brand graphic."),
  e(8, MON, "What if getting help with administrative tasks felt more natural?", "Professional illustration introducing Addy.", { addy: true }),
  e(8, TUE, "Meet Addy, AdFlo's intelligent assistant.", "Approved Addy character illustration alongside actual interface.", { addy: true }),
  e(8, THU, "Where AI assistance can make administrative work easier.", "Educational carousel with realistic examples.", { addy: true }),
  e(8, FRI, "Intelligent assistance is valuable. Having an organized system behind it matters too.", "AdFlo + Addy branded visual.", { addy: true }),
  e(9, MON, "AdFlo isn't just for one type of business.", "Four-panel graphic: contractor, property manager, business owner and office professional."),
  e(9, TUE, "How AdFlo can support different business operations.", "Product screenshots with different use cases."),
  e(9, THU, "What administrative professionals need from their software.", "Professional office photography with educational text."),
  e(9, FRI, "Whether you're managing jobs, properties or office operations, organization matters.", "Multi-industry branded graphic."),
  e(10, MON, "You probably don't need another disconnected business tool.", "Illustration of multiple disconnected software tools."),
  e(10, TUE, "How AdFlo works alongside your existing systems.", "Simple workflow diagram using verified integrations and capabilities only."),
  e(10, THU, "Why adding more software doesn't automatically solve administrative problems.", "Educational carousel."),
  e(10, FRI, "One more tool shouldn't mean one more headache.", "Bold branded graphic."),
  e(11, MON, "What would better administrative organization look like for your business?", "Professional business workspace photography."),
  e(11, TUE, "Explore what comes with AdFlo.", "Feature-focused product carousel."),
  e(11, THU, "5 signs your business could benefit from a more organized administrative system.", "Checklist carousel."),
  e(11, FRI, "Give AdFlo a try. Explore the platform with a free trial.", "Branded trial promotion with website URL.", { kind: "conversion", review: true, trial: true }),
  e(12, MON, "Your business deserves better administrative systems.", "Premium brand graphic."),
  e(12, TUE, "A quick tour of the AdFlo platform.", "Short product demonstration video."),
  e(12, THU, "The administrative problems AdFlo was built to address.", "Multi-slide recap carousel."),
  e(12, FRI, "Ready to bring more organization to your business? Discover AdFlo.", "Strong branded conversion graphic with website URL.", { kind: "conversion" }),
];

/** Topics once the first 90 days are done: the calendar rotates into these instead of restarting. */
export const AFTER_TOPICS: readonly string[] = [
  "Contractor administration", "Property management operations", "Office professional productivity", "Business documentation",
  "Administrative workflows", "Digital organization", "Software adoption", "Practical business management",
  "Product feature education", "Addy use cases", "Customer questions", "Common operational mistakes",
];

const KIND_BY_DAY: Record<number, PostKind> = { 1: "problem", 2: "demo", 4: "tips", 5: "brand" };
export const KIND_PURPOSE: Record<PostKind, string> = {
  problem: "Earn attention and name a business problem the reader recognizes.",
  demo: "Show what AdFlo actually does, in plain terms.",
  tips: "Build authority and usefulness with advice they can use today.",
  brand: "Build trust and generate interest.",
  conversion: "Invite the reader to look at AdFlo.",
};

/** Posting times in the audience's time zone, by weekday (Monday is 1). The job moves each by up to 40 minutes either way. */
export const SLOT_TIMES: Record<number, [number, number]> = { 1: [9, 0], 2: [11, 30], 4: [9, 30], 5: [12, 0] };
export const SLOT_DAYS = [1, 2, 4, 5] as const;

export interface Slot {
  /** The calendar date, YYYY-MM-DD, which is also the post's unique key. */
  key: string;
  index: number;
  week: number;
  day: 1 | 2 | 4 | 5;
  subject: string;
  theme: string;
  objective: string;
  visual: string;
  kind: PostKind;
  addy: boolean;
  review: boolean;
  /** The post says there is a free trial. Only the posts planned for it do. */
  trial: boolean;
  /** A hand-made picture (see HAND_MADE) this post always goes out with, instead of one the drafter picks. */
  picture: string | null;
  /** True once the first 90 days are over and the subject is an open topic area. */
  open: boolean;
}

const DAY_MS = 86_400_000;
const parseKey = (key: string) => { const [y, m, d] = key.split("-").map(Number); return Date.UTC(y, m - 1, d); };
const toKey = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const addDays = (key: string, n: number): string => toKey(parseKey(key) + n * DAY_MS);

/** The nth post of the campaign (0 is the first Monday). */
export function slotAt(index: number): Slot {
  const week = Math.floor(index / 4) + 1;
  const day = SLOT_DAYS[index % 4];
  const key = addDays(CAMPAIGN_START, (week - 1) * 7 + day - 1);
  const entry = ENTRIES[index];
  if (entry) {
    const month = MONTHS[Math.ceil(week / 4)];
    return { key, index, week, day, subject: entry.subject, theme: WEEK_THEMES[week], objective: month.objective, visual: entry.visual, kind: entry.kind ?? KIND_BY_DAY[day], addy: !!entry.addy, review: !!entry.review, trial: !!entry.trial, picture: entry.picture ?? null, open: false };
  }
  const n = index - ENTRIES.length;
  return {
    key, index, week, day, subject: AFTER_TOPICS[(n * 5) % AFTER_TOPICS.length], theme: "Beyond the first 90 days",
    objective: "Keep building recognition and leads with new topics, chosen from results and from what customers ask.",
    visual: "A fresh visual that fits the subject.", kind: KIND_BY_DAY[day], addy: AFTER_TOPICS[(n * 5) % AFTER_TOPICS.length] === "Addy use cases", review: false, trial: false, picture: null, open: true,
  };
}

/** The next `count` slots on or after `fromKey` whose date is not in `taken`. */
export function openSlots(fromKey: string, taken: ReadonlySet<string>, count: number): Slot[] {
  const out: Slot[] = [];
  for (let i = 0; out.length < count && i < 2000; i++) {
    const s = slotAt(i);
    if (s.key >= fromKey && !taken.has(s.key)) out.push(s);
  }
  return out;
}

/** Today's date as YYYY-MM-DD in the audience's time zone. */
export const dateKeyInTz = (now: Date, tz = AUDIENCE_TZ): string => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);

/** The UTC instant at which a wall-clock time on a calendar date happens in a time zone (daylight saving included). */
export function zonedTime(key: string, hour: number, minute: number, tz = AUDIENCE_TZ): Date {
  const wall = parseKey(key) + (hour * 60 + minute) * 60_000;
  const offsetAt = (utc: number) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }).formatToParts(new Date(utc)).map((x) => [x.type, Number(x.value)]));
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - utc;
  };
  let utc = wall - offsetAt(wall);
  utc = wall - offsetAt(utc);
  return new Date(utc);
}

/** When a slot's post goes live: the planned time for its weekday, moved by up to 40 minutes either way so it is never on the dot. */
export function slotTime(slot: Pick<Slot, "key" | "day">, random: number): Date {
  const [h, m] = SLOT_TIMES[slot.day];
  const t = zonedTime(slot.key, h, m);
  return new Date(t.getTime() + Math.round((random - 0.5) * 80) * 60_000);
}

/** The slot for a calendar date, or null when that date is not one of the four posting days or is before the campaign starts. */
export function slotByKey(key: string): Slot | null {
  const diff = Math.round((parseKey(key) - parseKey(CAMPAIGN_START)) / DAY_MS);
  if (diff < 0) return null;
  const pos = (SLOT_DAYS as readonly number[]).indexOf((diff % 7) + 1);
  return pos < 0 ? null : slotAt(Math.floor(diff / 7) * 4 + pos);
}
