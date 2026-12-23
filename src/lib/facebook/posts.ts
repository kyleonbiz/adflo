/** Shared rules for AdFlo's Facebook posts: the topic rotation, what a post may say, and the queue's states. No server code here, so the Control center page can import it. */

export const POST_STATUSES = ["draft", "approved", "published", "rejected", "failed"] as const;
export type PostStatus = (typeof POST_STATUSES)[number];

export interface FacebookPost {
  id: string;
  topic: string;
  body: string;
  status: PostStatus;
  scheduled_for: string | null;
  facebook_post_id: string | null;
  error: string | null;
  created_at: string;
  published_at: string | null;
}

export const MAX_POST_LENGTH = 1500;
/** The first line of a post is printed on its image, so it has to be short. */
export const MAX_HOOK_LENGTH = 80;
/** The job keeps this many posts waiting (draft or approved) and no more, so the queue never piles up. */
export const QUEUE_TARGET = 3;

/**
 * Practical topics for contractors and property managers, in rotation. Each is the kind of post that docs/advertising-plan.md says
 * converts better than ads. Topics describe a problem the owner has; the post may mention what AdFlo ships today, never more.
 */
export const TOPICS: readonly string[] = [
  "How to keep one list of expiring licenses and insurance certificates",
  "What paperwork to gather before a license renewal, and when to start",
  "Tracking who has which tool, vehicle or key",
  "Stop chasing subcontractors for their insurance certificates",
  "A simple weekly office routine for a small contracting business",
  "Where to keep warranties and manuals for appliances and HVAC units",
  "Why a deadline you track in your head eventually gets missed",
  "Keeping tenant and vendor paperwork in one place for a small property manager",
  "Invoices that go out on time: a short checklist for the office",
  "What to do when the one person who knows the paperwork is out sick",
  "Setting a reminder trail for a renewal: 90, 60, 30 days",
  "Organizing job documents so they can be found in a minute",
];

/** The next topic: the one that was used longest ago, or never. `used` is oldest first. */
export function nextTopic(used: readonly string[]): string {
  const last = new Map<string, number>();
  used.forEach((t, i) => last.set(t, i));
  return [...TOPICS].sort((a, b) => (last.get(a) ?? -1) - (last.get(b) ?? -1))[0];
}

const BANNED: { re: RegExp; why: string }[] = [
  { re: /administrative management platform/i, why: "uses the retired product name" },
  { re: /business administrative services/i, why: "uses a retired name" },
  { re: /\b(replaces?|replacement for|instead of)\b[^.]{0,40}\b(quickbooks|accounting|payroll|procore|buildertrend)/i, why: "claims to replace accounting, payroll or project software" },
  { re: /\b(guarantee[sd]?|100% compliant|fully compliant|never miss)\b/i, why: "makes a guarantee or compliance claim" },
  { re: /\b(legal|tax) advice\b/i, why: "gives or implies legal or tax advice" },
  { re: /\bAI[- ]powered\b/i, why: "uses an AI marketing label" },
  { re: /[\u2013\u2014]/, why: "uses a long dash" },
  { re: /!/, why: "uses an exclamation mark" },
  { re: /\b(streamlin\w*|seamless\w*|leverag\w*|unlock\w*|elevate\w*|empower\w*|game[- ]chang\w*|supercharg\w*|robust|cutting[- ]edge|revolutioniz\w*|effortless\w*|delve\w*|tapestry|ecosystem|navigat\w*|landscape|peace of mind)\b/i, why: "uses stock marketing words" },
  { re: /\b(in today'?s|let'?s dive|here'?s the thing|picture this|imagine (this|a|that)|whether you'?re|at the end of the day|take it to the next level)\b/i, why: "opens or closes with a stock phrase" },
  { re: /\b(it'?s|this is|that'?s) not (just |only |about )?[^.\n]{1,60}[,;] (it'?s|this is|that'?s) /i, why: "uses an \"it's not X, it's Y\" line" },
  { re: /\bnot (just|only|merely) [^.\n]{1,60}\bbut (also )?/i, why: "uses a \"not just X but Y\" line" },
];

/** What is wrong with a post's wording, as short reasons. Empty means it can go to a human for review. */
export function postProblems(body: string): string[] {
  const text = body.trim();
  const out: string[] = [];
  if (!text) return ["is empty"];
  if (text.length > MAX_POST_LENGTH) out.push(`is longer than ${MAX_POST_LENGTH} characters`);
  for (const { re, why } of BANNED) if (re.test(text)) out.push(why);
  if (/\[[^\]]*\]|\{\{|TODO/i.test(text)) out.push("has a placeholder left in it");
  const hook = text.split(/\r?\n/)[0].trim();
  if (hook.length > MAX_HOOK_LENGTH) out.push(`has an opening line longer than ${MAX_HOOK_LENGTH} characters (it is printed on the image)`);
  if (text.split(/\r?\n/).filter((l) => l.trim()).length < 3) out.push("needs a hook line, a body and a closing line");
  return out;
}

/** Only these transitions are allowed from the review screen. Publishing is the job's, never a person's click. */
export function canReview(from: PostStatus, to: PostStatus): boolean {
  if (from === "draft") return to === "approved" || to === "rejected";
  if (from === "approved") return to === "draft" || to === "rejected";
  if (from === "failed") return to === "approved" || to === "rejected";
  return false;
}
