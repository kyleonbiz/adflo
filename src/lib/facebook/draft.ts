import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { adfloGuide } from "@/lib/assistant/knowledge";
import { TRIAL_DAYS } from "@/lib/billing/trial";
import { type Slot, KIND_PURPOSE } from "./calendar";
import { type CardSpec, parseCard, SHOTS } from "./card-spec";
import { MAX_POST_LENGTH, postProblems } from "./posts";
import { hash } from "./variety";

const MODEL = process.env.FACEBOOK_AGENT_MODEL || "claude-sonnet-5-6";

const SHOT_NOTES = Object.keys(SHOTS).map((k) => `${k}${k.startsWith("pm-") ? " (property manager edition)" : ""}`).join(", ");

/** What is true about AdFlo, for the drafter. The posts may say these things and nothing beyond them. */
const FACTS = () => `${adfloGuide()}

Offer facts: a new account gets a ${TRIAL_DAYS}-day free trial, no credit card needed. The trial is AdFlo Standard and does not include Addy. The website is www.adflo.pro.`;

const SYSTEM = () => `You write Facebook posts for AdFlo's own business Page, following a 90-day content plan.

APPROVED FACTS ABOUT ADFLO (the only things a post may claim about the product):
${FACTS()}

Positioning: AdFlo is an operations and administrative platform, not simply another AI tool. Addy is part of the story, and the platform itself stays the central product. AdFlo sits alongside accounting, payroll and construction or property management software and does not replace them. Never invent features, integrations, customer stories, testimonials, quotes, statistics or results. If a fact is not above, do not say it. Do not give legal, tax or insurance advice; if a rule depends on the state or the issuer, say to confirm with them.

Write for a busy owner, property manager or office professional at a small business, in the voice of a friendly person who has run an office, not a brand. Be specific and plain.

Voice, so it does not read as machine-written:
- Write the way an office manager talks on a phone call. Plain words, contractions, short sentences mixed with a longer one. Name real, ordinary things: a certificate of insurance, a truck registration, a Tuesday morning, a 60-day window.
- Take a position or say one thing plainly. Do not hedge everything and do not wrap up with a summary.
- Banned: em dashes and en dashes (use a period or a comma), "not just X, but Y" and "it's not X, it's Y" constructions, lists of three adjectives or three parallel phrases for rhythm, rhetorical questions in a row, and opening with "Imagine", "Picture this", "Here's the thing", "In today's", "Let's dive in" or "Whether you're".
- Banned words: streamline, seamless, seamlessly, leverage, unlock, elevate, empower, game-changer, supercharge, robust, cutting-edge, revolutionize, effortless, navigate, landscape, journey, ecosystem, delve, tapestry, "peace of mind", "take it to the next level", "at the end of the day".
- No exclamation marks. A scene may be generic ("a client calls Monday morning") but must not claim it happened to a named person or company.

Format:
- Line 1 is the hook: one short sentence of at most 60 characters that makes someone stop scrolling. It is printed large on the post's picture, so make it work alone. No quotation marks and no ending period. Do not just copy the assigned subject: write your own.
- A blank line, then the post, in short paragraphs with a blank line between them (unless the requested shape says otherwise). 60 to 140 words in total. At most one emoji, and only if it fits. No hashtags: they are added for you. No all-caps.
- Follow the shape and the ending given in the request. Every post should feel different from the last: different opening, rhythm and angle.
- Never use the phrases "administrative management platform" or "Business Administrative Services". Do not leave placeholders.

Reply with one JSON object and nothing else: {"post": "<the full post text, hook on the first line>", "card": <what the request asks for>}.`;

/** Shapes by kind, rotated by the post's position so neighbours differ. */
const SHAPES: Record<Slot["kind"], readonly string[]> = {
  problem: ["a small everyday scene (generic, not a named person) that leads to one practical point", "a question to the reader first, then what usually goes wrong, then one way out", "a plain opinion: what most small offices get wrong, no hedging", "a myth and the plain truth, kept short"],
  demo: ["walk through one real task in AdFlo in plain sentences: what the person does and what they get, using only things in the approved facts"],
  tips: ["a quick tip: one thing to do this week and why it pays off", "a few steps in order, written as normal sentences", "three to five short points, each line starting with \"• \""],
  brand: ["a plain statement of what AdFlo is for, with one concrete example", "a short opinion about how administration should feel, with one concrete example"],
  conversion: ["short and direct: who AdFlo is for, what it takes care of, and where to look"],
};

const CARDS: Record<string, string> = {
  H: `"card" is {} (the picture is the hook on a branded card).`,
  L: `"card" is {"items": [3 to 5 short phrases, each at most 40 characters, the key points of the post]}. The picture is a numbered list.`,
  S: `"card" is {"left": {"title": "<at most 26 characters>", "lines": [2 to 4 lines of at most 36 characters]}, "right": {same shape}}. The picture shows two panels side by side: left is the problem or the old way, right is the better way.`,
  P: `"card" is {"shot": "<one of: ${SHOT_NOTES}>"}. The picture is a real, sample-data AdFlo screen. Pick the one that matches the subject (the licenses screen for renewals and certificates, equipment for tools and assets, invoices for billing paperwork, search for finding records, routines for reminders and recurring work, reporting for summaries, dashboard for the overview, addy for Addy). Describe the screen only by what it is called; do not quote numbers, names or amounts you cannot be sure of.`,
};

const LINK_LINES = ["Explore what AdFlo can do.", "Take a closer look at the platform.", "See how AdFlo works.", "See whether AdFlo is right for your business."];
const QUESTIONS = ["What's your biggest administrative headache?", "How does your business currently handle this?", "Have you experienced this?"];

/** How the post ends, by kind. Not every post sells, and the wording of an ending is chosen by the date so it varies. */
export function endingFor(slot: Slot): string {
  const h = hash(slot.key);
  const q = QUESTIONS[h % QUESTIONS.length];
  if (slot.kind === "demo") return `Finish with exactly this line: ${LINK_LINES[h % LINK_LINES.length]} Then a new line with exactly: https://www.adflo.pro`;
  if (slot.kind === "conversion") return `Finish with exactly this line: Discover AdFlo at www.adflo.pro.${slot.review ? ` Before it, say plainly that there is a ${TRIAL_DAYS}-day free trial and no credit card is needed.` : ""}`;
  if (slot.kind === "brand") return h % 2 ? `Finish with one natural sentence about AdFlo, then a new line with exactly: https://www.adflo.pro` : `Finish with a friendly question for the reader, in your own words. No link.`;
  return `Finish with a question that invites a reply, in the spirit of: "${q}" (your own words, fitted to the post). Do not include a link.`;
}

export interface DraftOptions {
  /** Opening lines already used, so the model steers clear of them. */
  avoidHooks?: readonly string[];
  /** Returns a reason when the text is too close to something already posted. */
  duplicate?: (body: string) => string | null;
}

export type DraftResult = { ok: true; body: string; card: CardSpec } | { ok: false; reason: string };

function parseReply(text: string): { post?: string; card?: unknown } | null {
  const a = text.indexOf("{"), b = text.lastIndexOf("}");
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(text.slice(a, b + 1)); } catch { return null; }
}

/** Asks Claude for one post for a calendar slot. A reply that breaks the wording rules, has a bad picture or repeats an earlier post is retried once with the reasons, then given up on. */
export async function draftPost(slot: Slot, opts: DraftOptions = {}, client: Pick<Anthropic, "messages"> = new Anthropic()): Promise<DraftResult> {
  const shapes = SHAPES[slot.kind];
  const brief = [
    slot.open ? `Subject area: ${slot.subject}. Choose a specific angle inside it that has not been covered.` : `Assigned subject: ${slot.subject}`,
    `Week theme: ${slot.theme}. Objective: ${slot.objective}`,
    `This post's job: ${KIND_PURPOSE[slot.kind]}`,
    `Planned visual: ${slot.visual} (The planned picture is made like this: ${CARDS[slot.card]})`,
    `Shape of this post: ${shapes[hash(slot.key) % shapes.length]}.`,
    `Ending: ${endingFor(slot)}`,
    slot.addy ? "This is an Addy post. Addy is AdFlo's assistant inside the platform. Say only what the approved facts say Addy does; Addy never sends or writes email, never decides that a business is compliant, and anything consequential waits for the owner's approval. You may use the word AI at most once; never call AdFlo \"AI-powered\". Remember the free trial does not include Addy." : "Do not call AdFlo an AI tool and do not use the word AI.",
    opts.avoidHooks?.length ? `Opening lines already used on the Page (do not reuse, echo or lightly reword any of them, and pick a different angle from them):\n${opts.avoidHooks.map((h) => `- ${h}`).join("\n")}` : "",
  ].filter(Boolean).join("\n\n");
  let feedback = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await client.messages.create({ model: MODEL, max_tokens: 1000, system: SYSTEM(), messages: [{ role: "user", content: `${brief}${feedback}` }] });
    if (res.stop_reason === "refusal") return { ok: false, reason: "the model declined" };
    const text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("\n");
    const reply = parseReply(text);
    const body = (reply?.post ?? "").trim().slice(0, MAX_POST_LENGTH + 200);
    const problems = reply ? postProblems(body) : ["was not in the JSON format asked for"];
    const card = reply ? parseCard(slot.card, reply.card) : null;
    if (typeof card === "string") problems.push(card);
    if (!slot.addy && /\bAI\b/.test(body)) problems.push("uses the word AI");
    const dup = problems.length ? null : opts.duplicate?.(body) ?? null;
    if (dup) problems.push(dup);
    if (!problems.length && card && typeof card !== "string") return { ok: true, body, card };
    feedback = `\n\nYour last attempt ${problems.join(" and ")}. Write it again and fix that.`;
  }
  return { ok: false, reason: "the rules were not met twice" };
}
