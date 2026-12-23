/** What keeps the Page from looking automated: posts that differ in shape, cards that differ in look, and a posting rhythm that is not a clock. Pure, so it is tested. */

/** Post shapes, rotated so two in a row never read alike. */
export const FORMATS: readonly string[] = [
  "a quick tip: one thing to do this week, and why it pays off",
  "a short checklist of three to five items, each a line starting with \"• \"",
  "a plain opinion: say what most small offices get wrong and what to do instead, no hedging",
  "a small everyday scene (generic, not a named person) that leads to one practical lesson",
  "a question to the owners first: ask how they handle it today, then share one way that works",
  "a myth and the plain truth, kept short and friendly",
  "a few steps in order, written as normal sentences, no list symbols",
];

/** How the post ends. Not every post sells, and none ends the same way every time. */
export const ENDINGS: readonly string[] = [
  "Finish with a friendly one-line question for the reader. Do not mention AdFlo and do not include a link.",
  "Finish with one short, natural sentence saying AdFlo keeps this kind of thing in one place, then a new line with exactly: https://www.adflo.pro",
  "Finish with a closing line of your own (not a question). Do not mention AdFlo and do not include a link.",
  "Finish with a friendly question for the reader, then a new line with exactly: More at https://www.adflo.pro",
];

/** Picks the shape and ending for the nth post, with the two cycling at different speeds so pairs rarely repeat. */
export const shapeFor = (n: number) => ({ format: FORMATS[n % FORMATS.length], ending: ENDINGS[(n * 3 + Math.floor(n / FORMATS.length)) % ENDINGS.length] });

/** A small stable hash of a text (FNV-1a), for choosing among looks. */
export function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export const PALETTE_COUNT = 6;
export const LAYOUT_COUNT = 4;
export const VARIANT_COUNT = PALETTE_COUNT * LAYOUT_COUNT;
/** A look is not reused until this many posts later. */
export const VARIANT_WINDOW = 10;

/**
 * The look (palette and layout) of each post, given the hooks of all posts in the order they were published, oldest first.
 * Each hook picks a start from its own text, then moves on until it finds a look not used in the last VARIANT_WINDOW posts.
 */
export function assignVariants(hooks: readonly string[]): number[] {
  const out: number[] = [];
  for (const hook of hooks) {
    const recent = new Set(out.slice(-VARIANT_WINDOW));
    let v = hash(hook) % VARIANT_COUNT;
    while (recent.has(v)) v = (v + 1) % VARIANT_COUNT;
    out.push(v);
  }
  return out;
}

/**
 * Whether the daily job should publish today. No Sundays, never a second post within 20 hours of the last one,
 * and a post is held back about three days in ten when the last was within two days, so the days between posts vary.
 */
export function shouldPostToday(now: Date, lastPublishedAt: Date | null, random: number): boolean {
  if (now.getUTCDay() === 0) return false;
  if (lastPublishedAt) {
    const hours = (now.getTime() - lastPublishedAt.getTime()) / 3_600_000;
    if (hours < 20) return false;
    if (hours < 48 && random < 0.3) return false;
  }
  return true;
}

/** How long after the daily job a post goes live: between 20 minutes and 6 hours, so the time of day moves around. Facebook holds it until then. */
export const postDelayMinutes = (random: number): number => 20 + Math.floor(random * 340);
