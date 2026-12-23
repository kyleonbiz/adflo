import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { MAX_POST_LENGTH, postProblems } from "./posts";

const MODEL = process.env.FACEBOOK_AGENT_MODEL || "claude-sonnet-5-6";

const SYSTEM = `You write short Facebook posts for AdFlo's own business Page.

AdFlo is an Administrative Operations Platform for contractors and property managers. It keeps the paperwork side of a business in one place: records and documents, deadlines, licenses and insurance certificates, invoices, tasks and reminders, and equipment and assets (tools, vehicles, appliances, HVAC units, keys). It sits alongside accounting, payroll and construction or property management software and does not replace them.

Write for a busy owner or office manager at a small contracting or property business. The post is practical first: give one useful idea they can use today, in plain words. Mention AdFlo only briefly, at the end, and only for things listed above. Do not claim features, numbers, customers, discounts or results that are not stated here. Do not give legal, tax or insurance advice; if a rule depends on the state or the issuer, say to confirm with them.

Style: 60 to 140 words, short paragraphs, no hashtags spam (at most two), no emoji, no all-caps, no "AI" talk. Never use the phrases "administrative management platform" or "Business Administrative Services". Do not leave placeholders.

Reply with the post text only.`;

export type DraftResult = { ok: true; body: string } | { ok: false; reason: string };

/** Asks Claude for one post on a topic. A reply that breaks the wording rules is retried once with the reasons, then given up on. */
export async function draftPost(topic: string, client: Pick<Anthropic, "messages"> = new Anthropic()): Promise<DraftResult> {
  let feedback = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await client.messages.create({
      model: MODEL,
      max_tokens: 700,
      system: SYSTEM,
      messages: [{ role: "user", content: `Topic: ${topic}${feedback}` }],
    });
    if (res.stop_reason === "refusal") return { ok: false, reason: "the model declined" };
    const body = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("\n").trim().slice(0, MAX_POST_LENGTH + 200);
    const problems = postProblems(body);
    if (!problems.length) return { ok: true, body };
    feedback = `\n\nYour last attempt ${problems.join(" and ")}. Write it again and fix that.`;
  }
  return { ok: false, reason: "the wording rules were not met twice" };
}
