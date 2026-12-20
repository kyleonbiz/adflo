import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import { fail, staffRoute } from "@/lib/control/api";
import { ASSIGNMENT_TOOL, MAX_MESSAGE, MAX_TURNS, agentById, systemPrompt, validateAssignment, type AssignmentInput } from "@/lib/control/ai-team";
import { loadAssignments, loadSnapshot } from "@/lib/control/ai-team-server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** The team runs on Sonnet: judgment and writing quality matter more here than cost per answer. Set AI_TEAM_MODEL to change it. */
const MODEL = process.env.AI_TEAM_MODEL || "claude-sonnet-5-5";

/** Owner only: ask one seat a question. The conversation lives in the browser; nothing is stored here. */
export function POST(req: Request) {
  return staffRoute(req, async ({ supabase }) => {
    if (!process.env.ANTHROPIC_API_KEY) return fail(503, "not_configured", "The AI team needs ANTHROPIC_API_KEY set on the server.");
    const body = (await req.json().catch(() => null)) as { agent?: unknown; messages?: unknown } | null;
    const agent = typeof body?.agent === "string" ? agentById(body.agent) : undefined;
    if (!agent) return fail(400, "invalid", "Pick a seat to ask.");
    const raw = Array.isArray(body?.messages) ? body.messages : [];
    const messages = raw
      .filter((m): m is { role: "user" | "assistant"; content: string } => !!m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim().length > 0)
      .slice(-MAX_TURNS)
      .map((m) => ({ role: m.role, content: m.content.slice(0, MAX_MESSAGE) }));
    if (!messages.length || messages[messages.length - 1].role !== "user") return fail(400, "invalid", "Ask a question first.");
    if (messages[0].role !== "user") messages.shift();

    const today = new Date().toISOString().slice(0, 10);
    const [snapshot, board] = await Promise.all([loadSnapshot(supabase, today), loadAssignments(supabase).catch(() => [])]);
    try {
      const res = await new Anthropic().messages.create({
        model: MODEL, max_tokens: 2000, system: systemPrompt(agent, snapshot, board, today), messages, tools: [ASSIGNMENT_TOOL],
      });
      const reply = res.content.filter((b): b is Anthropic.TextBlock => b.type === "text").map((b) => b.text).join("\n").trim();
      const proposals: AssignmentInput[] = [];
      for (const b of res.content) {
        if (b.type !== "tool_use" || b.name !== ASSIGNMENT_TOOL.name) continue;
        const i = (b.input ?? {}) as Record<string, unknown>;
        // A proposal with a past or malformed date loses the date rather than the whole proposal: Kyle sets it before approving.
        const asked = { agent: i.agent, title: i.title, brief: i.brief, dueOn: i.due_on, priority: i.priority ?? "normal", from: agent.id };
        const checked = validateAssignment(asked, today);
        const fixed = checked.ok ? checked : validateAssignment({ ...asked, dueOn: null }, today);
        if (fixed.ok) proposals.push(fixed.value);
      }
      if (!reply && !proposals.length) return fail(502, "empty", "That seat did not answer. Try again.");
      return NextResponse.json({ ok: true, data: { reply: reply || "I have proposed work for the board. Review it below.", proposals } });
    } catch (e) {
      if (e instanceof Anthropic.APIError) return fail(502, "model_failed", "The model could not answer just now. Try again in a minute.");
      throw e;
    }
  }, "owner");
}
