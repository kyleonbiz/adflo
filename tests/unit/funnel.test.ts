import { describe, expect, it, vi } from "vitest";
import { buildFunnel, isFunnelEvent } from "@/lib/funnel/events";

describe("funnel", () => {
  it("accepts only the known public steps", () => {
    expect(isFunnelEvent("visit")).toBe(true);
    expect(isFunnelEvent("demo_open")).toBe(true);
    expect(isFunnelEvent("paid")).toBe(false);
    expect(isFunnelEvent(undefined)).toBe(false);
  });

  it("lists the steps in order with each one's share of the step before", () => {
    const f = buildFunnel({ counts: { visit: 1000, demo_open: 250, signup_view: 100 }, trialsStarted: 40, addedRecords: 20, paid: 5 });
    expect(f.map((s) => s.key)).toEqual(["visit", "demo_open", "signup_view", "trial", "records", "paid"]);
    expect(f.map((s) => s.pctOfPrevious)).toEqual([null, 25, 40, 40, 50, 25]);
  });

  it("shows no share when the step before is empty, and never goes over 100", () => {
    const f = buildFunnel({ counts: { demo_open: 5 }, trialsStarted: 9, addedRecords: 0, paid: 0 });
    expect(f[1].pctOfPrevious).toBeNull();
    expect(f[3].pctOfPrevious).toBeNull();
    const g = buildFunnel({ counts: { visit: 3, demo_open: 8 }, trialsStarted: 0, addedRecords: 0, paid: 0 });
    expect(g[1].pctOfPrevious).toBe(100);
  });
});

describe("POST /api/funnel", () => {
  it("counts a known step and silently ignores an unknown one", async () => {
    const rpc = vi.fn().mockResolvedValue({ error: null });
    vi.resetModules();
    vi.doMock("@/lib/supabase/server", () => ({ createServiceSupabase: () => ({ rpc }) }));
    const { POST } = await import("@/app/api/funnel/route");
    const post = (event: string) => POST(new Request("http://localhost/api/funnel", { method: "POST", headers: { "content-type": "application/json", host: "localhost" }, body: JSON.stringify({ event }) }));
    expect((await post("visit")).status).toBe(204);
    expect(rpc).toHaveBeenCalledWith("funnel_bump", { p_event: "visit" });
    expect((await post("paid")).status).toBe(204); // silent, but not counted
    // The shared rate limiter makes its own calls on the same client; only the counter calls are counted here.
    expect(rpc.mock.calls.filter((c) => c[0] === "funnel_bump")).toHaveLength(1);
    vi.doUnmock("@/lib/supabase/server");
  });
});
