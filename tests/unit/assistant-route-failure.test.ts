import Anthropic from "@anthropic-ai/sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";

const runAssistant = vi.fn();
vi.mock("@/lib/assistant/llm", async (orig) => ({ ...(await orig<typeof import("@/lib/assistant/llm")>()), assistantConfigured: () => true, runAssistant: (...a: unknown[]) => runAssistant(...a) }));
vi.mock("@/lib/control/plan-server", () => ({ planIncludes: async () => true }));
vi.mock("@/lib/control/usage-server", () => ({ allowUsage: async () => ({ ok: true }), recordUsage: async () => {} }));
vi.mock("@/lib/dms/server/context", () => ({ getDms: async () => ({ mode: "dev", userId: "u1" }) }));

import { POST } from "@/app/api/assistant/route";
import { resetRateLimits } from "@/lib/dms/server/rate-limit";

const post = () => new Request("http://localhost/api/assistant", { method: "POST", headers: { "content-type": "application/json", host: "localhost" }, body: JSON.stringify({ messages: [{ role: "user", content: "hello there" }], today: "2026-12-01" }) });

beforeEach(() => { runAssistant.mockReset(); resetRateLimits(); vi.spyOn(console, "error").mockImplementation(() => {}); });

describe("POST /api/assistant when the model's service fails", () => {
  it("answers 503 ai_unavailable (so the page falls back to its rules) and logs only the status", async () => {
    runAssistant.mockRejectedValue(new Anthropic.APIError(400, { type: "error", error: { type: "invalid_request_error", message: "credit balance is too low Jane Roe" } }, "400 credit balance is too low Jane Roe", new Headers()));
    const res = await POST(post());
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ ok: false, error: { code: "ai_unavailable" } });
    const logged = JSON.stringify((console.error as unknown as { mock: { calls: unknown[][] } }).mock.calls);
    expect(logged).toContain("400");
    expect(logged).not.toContain("Jane Roe");
    expect(logged).not.toContain("credit balance");
  });
  it("still answers a plain failure with the generic message", async () => {
    runAssistant.mockRejectedValue(new Error("boom"));
    const res = await POST(post());
    expect(res.status).toBe(500);
    expect(await res.json()).toMatchObject({ ok: false, error: { message: "The assistant could not answer right now." } });
  });
});
