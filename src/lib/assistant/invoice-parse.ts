import { addDays, addMonths, isDay } from "@/lib/dates";

/**
 * Reads a plain request such as "create an invoice for Acme Roofing for $1,200 due Friday" by fixed rules, with no AI.
 * It only finds the fields (client, amount, due date, what it is for, an email address). What happens next is the
 * same as for the AI: the fields become a proposal the owner checks and approves, so a wrong guess saves nothing.
 *
 * It is deliberately cautious. When it cannot be sure (no client, no amount, more than one amount, a long sentence)
 * it says so instead of guessing, and the caller asks a question or opens the form. Pure.
 */
export interface InvoiceFields { client: string; amount: string; dueOn?: string; description?: string; clientEmail?: string }
export type InvoiceParse =
  | { kind: "none" }
  | { kind: "ready"; fields: InvoiceFields }
  | { kind: "incomplete"; fields: Partial<InvoiceFields>; missing: ("client" | "amount")[]; multiple?: boolean };

const MAX_AMOUNT_CENTS = 999_999_999_99; // the draft rules allow nine digits before the point
const MAX_CLIENT_WORDS = 8;

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH_RE = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const FULL_MONTHS = ["january", "february", "march", "april", "august", "september", "october", "november", "december"];
const typoDistance = (a: string, b: string): number => {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)] as number[]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
};
const fixMonth = (word: string): string => {
  const w = word.toLowerCase();
  if (FULL_MONTHS.includes(w)) return word;
  const hit = FULL_MONTHS.find((m) => m[0] === w[0] && Math.abs(m.length - w.length) <= 2 && typoDistance(w, m) <= 2);
  return hit ?? word;
};
/**
 * Fixes a misspelled month ("decemeber 12th", "15 febuary") so the plain rules still read the date. Only a word right next to a day number
 * is touched, so ordinary words in a title are left alone.
 */
export function fixMonthTypos(text: string): string {
  return text
    .replace(/\b([A-Za-z]{5,10})(\.?\s+\d{1,2}(?:st|nd|rd|th)?\b)/g, (_all, w: string, rest: string) => fixMonth(w) + rest)
    .replace(/\b(\d{1,2}(?:st|nd|rd|th)?\s+(?:of\s+)?)([A-Za-z]{5,10})\b/g, (_all, lead: string, w: string) => lead + fixMonth(w));
}
const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

const pad = (n: number) => String(n).padStart(2, "0");
const weekdayOf = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay();
const monthIndex = (name: string) => MONTHS.indexOf(name.slice(0, 3).toLowerCase());

/** A calendar date with no year given: this year, or next year when this year's has already gone by. */
function monthDay(month: number, day: number, year: number | null, today: string): string | null {
  const thisYear = Number(today.slice(0, 4));
  let y = year ?? thisYear;
  if (year !== null && year < 100) y = 2000 + year;
  let out = `${y}-${pad(month + 1)}-${pad(day)}`;
  if (!isDay(out)) return null;
  if (year === null && out < today) { y = thisYear + 1; out = `${y}-${pad(month + 1)}-${pad(day)}`; if (!isDay(out)) return null; }
  return out;
}

/** The next given weekday after today ("Friday"), or with `following`, that weekday in the following Monday-to-Sunday week ("next Friday"). */
function weekdayDate(target: number, following: boolean, today: string): string {
  const now = weekdayOf(today);
  let ahead = (target - now + 7) % 7 || 7;
  if (following) {
    const toNextMonday = ((1 - now + 7) % 7) || 7; // days until the coming Monday
    const targetFromMonday = (target + 6) % 7; // Monday = 0
    ahead = toNextMonday + targetFromMonday;
  }
  return addDays(today, ahead);
}

/** The date phrases that may follow "due", "by" or "payable". Each returns the day, or null when it does not read as a date. */
const PHRASES: { re: RegExp; day: (m: RegExpMatchArray, today: string) => string | null }[] = [
  { re: /^(\d{4})-(\d{2})-(\d{2})\b/, day: (m) => (isDay(m[0].slice(0, 10)) ? m[0].slice(0, 10) : null) },
  { re: /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/, day: (m, t) => monthDay(Number(m[1]) - 1, Number(m[2]), m[3] ? Number(m[3]) : null, t) },
  { re: new RegExp(`^${MONTH_RE}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?\\b`, "i"), day: (m, t) => monthDay(monthIndex(m[1]), Number(m[2]), m[3] ? Number(m[3]) : null, t) },
  { re: new RegExp(`^(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH_RE}\\b(?:,?\\s+(\\d{4}))?`, "i"), day: (m, t) => monthDay(monthIndex(m[2]), Number(m[1]), m[3] ? Number(m[3]) : null, t) },
  { re: /^(?:the\s+)?end\s+of\s+(?:the\s+|this\s+)?month\b/i, day: (_m, t) => addDays(`${addMonths(`${t.slice(0, 8)}01`, 1)}`, -1) },
  { re: /^(?:the\s+)?end\s+of\s+next\s+month\b/i, day: (_m, t) => addDays(addMonths(`${t.slice(0, 8)}01`, 2), -1) },
  { re: /^(?:the\s+)?end\s+of\s+(?:the\s+|this\s+)?week\b/i, day: (_m, t) => weekdayDate(5, false, t) },
  { re: /^in\s+(?:a|an|one)\s+(day|week|month)\b/i, day: (m, t) => (m[1].toLowerCase() === "month" ? addMonths(t, 1) : addDays(t, m[1].toLowerCase() === "week" ? 7 : 1)) },
  { re: /^in\s+(\d{1,3})\s+(day|week|month)s?\b/i, day: (m, t) => { const n = Number(m[1]); const u = m[2].toLowerCase(); return u === "month" ? addMonths(t, n) : addDays(t, u === "week" ? n * 7 : n); } },
  { re: /^next\s+week\b/i, day: (_m, t) => addDays(t, 7) },
  { re: /^next\s+month\b/i, day: (_m, t) => addMonths(t, 1) },
  { re: /^tomorrow\b/i, day: (_m, t) => addDays(t, 1) },
  { re: /^(?:today|immediately|on\s+receipt|upon\s+receipt|asap)\b/i, day: (_m, t) => t },
  { re: new RegExp(`^(next|this|coming)?\\s*(${WEEKDAYS.join("|")})\\b`, "i"), day: (m, t) => weekdayDate(WEEKDAYS.indexOf(m[2].toLowerCase()), (m[1] ?? "").toLowerCase() === "next", t) },
];

/** A date phrase at the very start of `text` ("Friday", "in 2 weeks", "Dec 15"): the day and how many characters it used, or null. */
export function dayAtStart(text: string, today: string): { day: string; length: number } | null {
  for (const p of PHRASES) {
    const m = text.match(p.re);
    const day = m ? p.day(m, today) : null;
    if (m && day) return { day, length: m[0].length };
  }
  return null;
}

/**
 * Finds a date after one of the given trigger words ("due Friday", "expires March 3", "service due Aug 1") and cuts the phrase out.
 * `triggers` is a regex source such as "due|payable|by". A trigger followed by something that is not a date ("due soonish")
 * is cut out too, so it never ends up inside a name, except for the triggers named in `keep` ("by": "Stand By Me Movers").
 */
export function takeDateAfter(text: string, today: string, triggers: string, keep: string[] = []): { day: string | null; rest: string } {
  const trigger = new RegExp(`\\b(${triggers})\\b\\s+`, "gi");
  let unreadable: number | null = null;
  for (let t = trigger.exec(text); t; t = trigger.exec(text)) {
    const start = t.index + t[0].length;
    const after = text.slice(start);
    const skipOn = after.match(/^on\s+/i)?.[0].length ?? 0; // "due on Friday" and "due on receipt" both read
    for (const offset of skipOn ? [0, skipOn] : [0]) {
      for (const p of PHRASES) {
        const m = after.slice(offset).match(p.re);
        const day = m ? p.day(m, today) : null;
        if (m && day) return { day, rest: `${text.slice(0, t.index)} ${after.slice(offset + m[0].length)}` };
      }
    }
    if (unreadable === null && !keep.includes(t[1].toLowerCase())) unreadable = t.index;
  }
  if (unreadable !== null) {
    const tail = text.slice(unreadable).match(/\sfor\s.*$/i)?.[0] ?? "";
    return { day: null, rest: `${text.slice(0, unreadable)} ${tail}` };
  }
  return { day: null, rest: text };
}

/** Finds "due Friday", "by Dec 15", "payable in 2 weeks" or "net 30". Returns the day and the text with that phrase cut out. */
function takeDueDate(text: string, today: string): { dueOn: string | null; rest: string } {
  const net = text.match(/\bnet\s*(\d{1,3})\b/i);
  if (net) return { dueOn: addDays(today, Math.min(Number(net[1]), 365)), rest: text.replace(net[0], " ") };
  const found = takeDateAfter(text, today, "due|payable|by", ["by"]);
  return { dueOn: found.day, rest: found.rest };
}

interface AmountHit { cents: number; start: number; end: number }

const toCents = (digits: string, k: string | undefined): number | null => {
  const n = Number(digits.replace(/,/g, ""));
  if (!Number.isFinite(n)) return null;
  const cents = Math.round(n * (k ? 1000 : 1) * 100);
  return cents > 0 && cents <= MAX_AMOUNT_CENTS ? cents : null;
};

/** Dollar amounts: "$1,200", "1200 dollars", "2.5k". Words that introduce one ("for", "totaling", "in the amount of") are cut out with it. */
function findAmounts(text: string): AmountHit[] {
  const lead = "(?:(?:in\\s+the\\s+amount\\s+of|a\\s+total\\s+of|totaling|totalling|total\\s+of|for|of|at|is|=)\\s+)?";
  const hits: AmountHit[] = [];
  const add = (re: RegExp, digits: number, k: number) => {
    for (const m of text.matchAll(re)) {
      const cents = toCents(m[digits], m[k]?.trim());
      if (cents !== null && !hits.some((h) => (m.index ?? 0) < h.end && (m.index ?? 0) + m[0].length > h.start)) hits.push({ cents, start: m.index ?? 0, end: (m.index ?? 0) + m[0].length });
    }
  };
  add(new RegExp(`${lead}\\$\\s?(\\d[\\d,]*(?:\\.\\d{1,2})?)(\\s?[kK]\\b)?`, "gi"), 1, 2);
  add(new RegExp(`${lead}(\\d[\\d,]*(?:\\.\\d{1,2})?)(\\s?[kK])?\\s*(?:dollars?|bucks|usd)\\b`, "gi"), 1, 2);
  // A bare number counts only at the very end or after "for/of/at/total": "Unit 5 Apartments" must not become $5.
  if (hits.length === 0) {
    const bare = text.match(new RegExp(`(?:^|\\s)(?:(?:for|of|at|total|totaling)\\s+)?(\\d[\\d,]*(?:\\.\\d{1,2})?)(\\s?[kK])?\\s*[.!]*$`, "i"));
    const cents = bare ? toCents(bare[1], bare[2]?.trim()) : null;
    if (bare && cents !== null && cents >= 5000) hits.push({ cents, start: bare.index ?? 0, end: (bare.index ?? 0) + bare[0].length });
  }
  return hits.sort((a, b) => a.start - b.start);
}

export const EMAIL = /[^\s@<>,;()]+@[^\s@<>,;()]+\.[^\s@<>,;()]{2,}/;
export const QUESTION = /^(?:what|who|whom|when|where|why|how|which|show|list|find|is|are|do|does|did|have|has|was|were)\b/i;
const NOT_A_CLIENT = /^(?:status|number|numbers|template|templates|list|report|reports|history|summary|reminder|reminders|settings|total|totals|overdue|paid|unpaid|draft|drafts|preview|help|page|form|pdf|email|option|options)$/i;
const FILLER_CLIENT = /^(?:me|myself|us|them|him|her|it|this|that|someone|somebody|anyone|a customer|a client|customer|client|my customer|my client)$/i;

/** Lead-in words that do not change the request: "hey Addy, could you please ...". */
export const LEAD = /^(?:(?:hey|hi|hello|ok(?:ay)?)[,! ]+)?(?:addy[,!: ]+)?(?:please[, ]+)?(?:(?:can|could|would|will)\s+you\s+(?:please\s+)?|i\s+(?:need|want)\s+(?:you\s+)?to\s+|i(?:'d| would)\s+like\s+(?:you\s+)?to\s+|let'?s\s+|go\s+ahead\s+and\s+)?(?:please[, ]+)?/i;
const MAKE = /^(?:create|make|draft|start|prepare|write(?:\s+up)?|set\s+up|put\s+together|generate|raise|add)\s+(?:me\s+)?(?:(?:a|an|the)\s+)?(?:new\s+)?invoice\b\s*(.*)$/i;
const NEW = /^new\s+invoice\b\s*(.*)$/i;
const BARE = /^(?:invoice|bill)\s+(.+)$/i;

export const tidy = (s: string) => s.replace(/\s+/g, " ").replace(/^[\s"'“”‘’.,;:!?-]+|[\s"'“”‘’.,;:!?-]+$/g, "");

export function parseInvoiceRequest(input: string, today: string): InvoiceParse {
  const original = fixMonthTypos(input.trim());
  if (!original || original.endsWith("?")) return { kind: "none" };
  const text = original.replace(LEAD, "");
  if (QUESTION.test(text)) return { kind: "none" };

  let rest: string | null = null;
  let m: RegExpMatchArray | null;
  if ((m = text.match(MAKE)) || (m = text.match(NEW))) rest = m[1];
  else if ((m = text.match(BARE))) rest = m[1];
  if (rest === null) return { kind: "none" };

  // "Jones, $3,400, due Dec 15": commas that separate parts become spaces; commas inside a number (1,200) have no space after them.
  rest = rest.replace(/,\s+/g, " ").replace(/\s+/g, " ").trim().replace(/^(?:for|to)\s+/i, "");
  if (!rest) return { kind: "none" }; // "new invoice" on its own: the blank form already handles it

  const email = rest.match(EMAIL)?.[0];
  if (email) rest = rest.replace(email, " ").replace(/[(\[]\s*[)\]]/g, " ");

  const due = takeDueDate(rest, today);
  rest = due.rest;

  const amounts = findAmounts(rest);
  let work = rest;
  for (const a of [...amounts].sort((x, y) => y.start - x.start)) work = `${work.slice(0, a.start)} ${work.slice(a.end)}`;
  work = tidy(work);

  const forAt = work.search(/\s+for\s+/i);
  let client = tidy(forAt >= 0 ? work.slice(0, forAt) : work).replace(/^(?:the|a|an)\s+/i, "");
  let description = forAt >= 0 ? tidy(work.slice(forAt).replace(/^\s*for\s+/i, "")).replace(/^(?:the|a|an)\s+/i, "") : "";
  if (client.split(/\s+/).filter(Boolean).length > MAX_CLIENT_WORDS) return { kind: "none" }; // a long sentence is not our pattern
  if (NOT_A_CLIENT.test(client)) return { kind: "none" }; // "invoice status", "invoice template": about invoices, not for someone
  if (FILLER_CLIENT.test(client)) client = "";
  description = description.slice(0, 200);

  const fields: Partial<InvoiceFields> = {};
  if (client) fields.client = client.slice(0, 120);
  if (email) fields.clientEmail = email;
  if (due.dueOn) fields.dueOn = due.dueOn;
  if (description) fields.description = description;

  // More than one amount may be line items or a deposit and a balance: add them up for the owner? No. Say so and let them use the form.
  if (amounts.length > 1) return { kind: "incomplete", fields, missing: ["amount"], multiple: true };
  if (amounts.length === 1) fields.amount = (amounts[0].cents / 100).toFixed(2);

  const missing: ("client" | "amount")[] = [];
  if (!fields.client) missing.push("client");
  if (!fields.amount) missing.push("amount");
  // Nothing useful found at all: leave it to the other rules or the AI.
  if (missing.length === 2 && !fields.clientEmail && !fields.dueOn) return { kind: "none" };
  if (missing.length) return { kind: "incomplete", fields, missing };
  return { kind: "ready", fields: fields as InvoiceFields };
}
