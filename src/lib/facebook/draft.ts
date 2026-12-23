import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { MAX_POST_LENGTH, postProblems } from "./posts";

const MODEL = process.env.FACEBOOK_AGENT_MODEL || "claude-sonnet-5-6";

const SYSTEM = `You write Facebook posts for AdFlo's own business Page.

AdFlo is an Administrative Operations Platform for contractors and property managers. It keeps the paperwork side of a business in one place: records and documents, deadlines, licenses and insurance certificates, invoices, tasks and reminders, and equipment and assets (tools, vehicles, appliances, HVAC units, keys). It sits alongside accounting, payroll and construction or property management software and does not replace them.

Write for a busy owner or office manager at a small contracting or property business, in the voice of a friendly person who has run an office, not a brand. Be specific: open with a real moment they recognize (the call from a client, the inspector asking for the paper, the van that needs its registration), then give one idea they can use today. Mention AdFlo once, near the end, in one short sentence, and only for things listed above. Do not claim features, numbers, customers, discounts or results that are not stated here. Do not give legal, tax or insurance advice; if a rule depends on the state or the issuer, say to confirm with them.

Voice, so it does not read as machine-written:
- Write the way a tradesperson's office manager talks on a phone call. Plain words, contractions, short sentences mixed with a longer one. Name real, ordinary things: a certificate of insurance, a truck registration, a Tuesday morning, a 60-day window.
- Take a position or say one thing plainly. Do not hedge everything and do not wrap up with a summary.
- Banned: em dashes and en dashes (use a period or a comma), "not just X, but Y" and "it's not X, it's Y" constructions, lists of three adjectives or three parallel phrases for rhythm, rhetorical questions in a row, and opening with "Imagine", "Picture this", "Here's the thing", "In today's", "Let's dive in" or "Whether you're".
- Banned words: streamline, seamless, seamlessly, leverage, unlock, elevate, empower, game-changer, supercharge, robust, cutting-edge, revolutionize, effortless, navigate, landscape, journey, ecosystem, delve, tapestry, "peace of mind", "take it to the next level", "at the end of the day".
- No exclamation marks. No fake statistics, no made-up customer stories and no invented quotes. A scene may be generic ("a client calls Monday morning") but must not claim it happened to a named person or company.

Format, exactly:
- Line 1 is the hook: one short sentence of at most 60 characters that makes someone stop scrolling. It is printed large on the post's image, so make it work alone. No quotation marks and no ending period.
- A blank line, then the post, 2 to 4 short paragraphs of one to three sentences each with a blank line between them (unless the requested shape says otherwise).
- 60 to 140 words in total. At most one emoji, and only if it fits. No hashtags unless one reads naturally. No all-caps, no "AI" talk.
- Follow the shape and the ending given in the request. Every post should feel different from the last: different opening, different rhythm, different angle.
- Never use the phrases "administrative management platform" or "Business Administrative Services". Do not leave placeholders.

Reply with the post text only.`;

export type DraftResult = { ok: true; body: string } | { ok: false; reason: string };

export interface DraftOptions {
  /** The shape of the post (one of FORMATS). */
  format?: string;
  /** How the post ends (one of ENDINGS). */
  ending?: string;
  /** Opening lines already used, so the model steers clear of them. */
  avoidHooks?: readonly string[];
  /** Returns a reason when the text is too close to something already posted. */
  duplicate?: (body: string) => string | null;
}

/** Asks Claude for one post on a topic. A reply that breaks the wording rules or repeats an earlier post is retried once with the reasons, then given up on. */
export async function draftPost(topic: string, opts: DraftOptions = {}, client: Pick<Anthropic, "messages"> = new Anthropic()): Promise<DraftResult> {
  const brief = [
    `Topic: ${topic}`,
    opts.format ? `Shape of this post: ${opts.format}.` : "",
    opts.ending ? `Ending: ${opts.ending}` : "",
    opts.avoidHooks?.length ? `Opening lines already used on the Page (do not reuse, echo or lightly reword any of them, and pick a different angle from them):\n${opts.avoidHooks.map((h) => `- ${h}`).join("\n")}` : "",
  ].filter(Boolean).join("\n\n");
  let feedback = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await client.messages.create({
      model: MODEL,
      max_tokens: 800,
      system: SYSTEM,
      messages: [{ role: "user", content: `${brief}${feedback}` }],
    });
    if (res.stop_reason === "refusal") return { ok: false, reason: "the model declined" };
    const body = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("\n").trim().slice(0, MAX_POST_LENGTH + 200);
    const problems = postProblems(body);
    const dup = problems.length ? null : opts.duplicate?.(body) ?? null;
    if (dup) problems.push(dup);
    if (!problems.length) return { ok: true, body };
    feedback = `\n\nYour last attempt ${problems.join(" and ")}. Write it again and fix that.`;
  }
  return { ok: false, reason: "the wording rules were not met twice" };
}
