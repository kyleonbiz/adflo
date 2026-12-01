import { daysBetween } from "@/lib/dates";
import type { DirectAction } from "./direct";
import { LEAD, QUESTION, dayAtStart, fixMonthTypos, tidy } from "./invoice-parse";

/**
 * Reads to-dos, reminders and "tick it off" by fixed rules, with no AI:
 *   "remind me to renew the permit on Friday"      "remind me in 2 weeks to call the bank"
 *   "set a reminder for Dec 15: file the report"   "don't let me forget to order toner tomorrow"
 *   "add call the accountant to my to-do list for Friday"      "to-do: order toner"
 *   "tick off call the accountant"
 * It finds the words and the day only. What happens next (the saved list, Undo) is `runDirect`'s job. When a sentence
 * does not fit cleanly it steps aside, so a question or something longer goes to the other rules or the AI. Pure.
 */
const CLAUSE_WORD = /^(?:to|about|of|that)\s+/i;
const PREPOSITION = /^(?:on|by|before|for|until)\s+/i;

/** A day written at the end of the text ("... on Friday", "... in 2 weeks", "... tomorrow"): the day and the text without it. */
function takeTrailingDay(text: string, today: string): { day: string | null; rest: string } {
  const words = text.trim().split(/\s+/);
  for (let i = Math.max(0, words.length - 5); i < words.length; i++) {
    const stripped = words.slice(i).join(" ").replace(PREPOSITION, "");
    const hit = dayAtStart(stripped, today);
    if (hit && stripped.slice(hit.length).replace(/[\s.!,]+$/, "") === "" && i > 0) return { day: hit.day, rest: words.slice(0, i).join(" ") };
  }
  return { day: null, rest: text };
}

const clean = (s: string) => tidy(s);

/** "to renew the permit on Friday" or "on Friday to renew the permit" -> the title and the day. */
function remindBody(body: string, today: string, needsWord: boolean): { title: string; day: string | null } | null {
  let b = body.replace(/^[:\-]\s*/, "").trim();
  const lead = dayAtStart(b.replace(PREPOSITION, ""), today);
  if (lead) {
    const after = b.replace(PREPOSITION, "").slice(lead.length).replace(/^[\s,:]+/, "").replace(CLAUSE_WORD, "");
    const title = clean(after);
    return title ? { title, day: lead.day } : null;
  }
  if (CLAUSE_WORD.test(b)) b = b.replace(CLAUSE_WORD, "");
  else if (needsWord) return null;
  const tail = takeTrailingDay(b, today);
  const title = clean(tail.rest);
  return title ? { title, day: tail.day } : null;
}

const daysFrom = (today: string, day: string | null) => (day ? daysBetween(today, day) : 1);

export function parseTaskRequest(input: string, today: string): DirectAction | null {
  const original = fixMonthTypos(input.trim());
  if (!original || original.endsWith("?")) return null;
  const text = original.replace(LEAD, "");
  if (QUESTION.test(text) || /^(?:can|could|should|would)\s+i\b/i.test(text)) return null;
  let m: RegExpMatchArray | null;

  // ---- reminders ----
  let body: string | null = null;
  let strict = false;
  if ((m = text.match(/^(?:remind\s+me|don'?t\s+let\s+me\s+forget|help\s+me\s+remember|make\s+sure\s+i\s+remember)\b\s*(.*)$/i))) { body = m[1]; strict = true; }
  else if ((m = text.match(/^(?:set|create|add|make)\s+(?:me\s+)?(?:a\s+)?(?:new\s+)?reminder\b\s*(.*)$/i))) body = m[1];
  else if ((m = text.match(/^reminder\s*[:\-]\s*(.+)$/i))) body = m[1];
  if (body !== null) {
    const r = remindBody(body, today, strict);
    return r ? { kind: "remind", title: r.title, days: daysFrom(today, r.day) } : null;
  }

  // ---- ticking off ----
  if ((m = text.match(/^(?:mark|tick(?:\s+off)?|check\s+off|complete|finish)\s+(.+?)\s+(?:as\s+)?(?:done|complete(?:d)?)\s*[.!]*$/i))) {
    const query = clean(m[1]);
    return query ? { kind: "done", query } : null;
  }
  if ((m = text.match(/^(?:tick\s+off|check\s+off|cross\s+off|done\s+with)\s+(?:the\s+)?(.+)$/i))) {
    const query = clean(m[1]);
    return query ? { kind: "done", query } : null;
  }

  // ---- to-dos ----
  const todo = (raw: string, tail = ""): DirectAction | null => {
    let day: string | null = null;
    const fromTail = tail.trim() ? takeTrailingDay(`x ${tail}`, today) : { day: null, rest: "" };
    if (fromTail.day) day = fromTail.day;
    let title = raw;
    if (!day) { const t = takeTrailingDay(raw, today); if (t.day) { day = t.day; title = t.rest; } }
    title = clean(title);
    if (!title) return null;
    return day && day > today ? { kind: "todo", title, day } : { kind: "todo", title };
  };
  if ((m = text.match(/^(?:add|put)\s+(.+?)\s+(?:to|on|onto)\s+(?:(?:my|the|our|today'?s)\s+)?(?:to-?do(?:s)?(?:\s+list)?|task\s+list|list|today)\b(?:'s\s+list)?(.*)$/i))) {
    const tail = m[2].replace(/[\s.!]+$/, "").trim();
    // Only a day may follow ("... to my list for Friday"). Anything else means this is not the plain request.
    if (tail && !(takeTrailingDay(`x ${tail}`, today).day !== null && takeTrailingDay(`x ${tail}`, today).rest === "x")) return null;
    return todo(m[1], tail);
  }
  // "Add "Call Chris" as a task on December 12th": the same, with the words the other way round.
  if ((m = text.match(/^(?:add|put|create|make)\s+(.+?)\s+(?:as|for)\s+(?:a|an|my)?\s*(?:new\s+)?(?:to-?do|todo|task)\b(.*)$/i))) {
    const tail = m[2].replace(/[\s.!]+$/, "").trim();
    if (tail && !(takeTrailingDay(`x ${tail}`, today).day !== null && takeTrailingDay(`x ${tail}`, today).rest === "x")) return null;
    return todo(m[1], tail);
  }
  if ((m = text.match(/^(?:add|create|make|new)\s+(?:me\s+)?(?:(?:a|an)\s+)?(?:new\s+)?(?:to-?do|todo|task)\s*(?:to|:|-|for)?\s*(.+)$/i))) return todo(m[1]);
  if ((m = text.match(/^(?:to-?do|todo)\s*[:\-]\s*(.+)$/i))) return todo(m[1]);
  return null;
}
