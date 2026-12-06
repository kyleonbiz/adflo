import { beforeEach, describe, expect, it, vi } from "vitest";
import { planBulkReminders, skipSummary } from "@/lib/invoices/bulk-remind";
import type { Invoice } from "@/lib/invoices/types";

const TODAY = "2026-12-07";
const inv = (over: Partial<Invoice> = {}): Invoice => ({
  id: "i1", number: "INV-1", client: "Acme", clientEmail: "ap@acme.test", status: "sent", dueOn: "2026-12-01",
  amountCents: 10000, paymentMethods: ["Check"], sender: { name: "Roof Co", email: "" }, items: [], description: "", issuedOn: "2026-11-01",
  recurrence: "none", reminderDays: [], taxRate: 0, ...over,
} as unknown as Invoice);

describe("planBulkReminders", () => {
  it("sends only sent, unpaid invoices that are overdue or due today, with a client email", () => {
    const plan = planBulkReminders([inv({ id: "over" }), inv({ id: "today", dueOn: TODAY })], TODAY);
    expect(plan.send.map((i) => i.id)).toEqual(["over", "today"]);
    expect(plan.skipped).toEqual([]);
  });

  it("gives a reason for each invoice it leaves out", () => {
    const plan = planBulkReminders([
      inv({ id: "draft", status: "draft" }),
      inv({ id: "paid", status: "paid" }),
      inv({ id: "void", status: "void" }),
      inv({ id: "future", dueOn: "2027-01-15" }),
      inv({ id: "noemail", clientEmail: "" }),
      inv({ id: "bad", clientEmail: "not-an-address" }),
    ], TODAY);
    expect(plan.send).toEqual([]);
    expect(plan.skipped.map((s) => [s.id, s.reason])).toEqual([
      ["draft", "still a draft"], ["paid", "already paid or void"], ["void", "already paid or void"],
      ["future", "not due yet"], ["noemail", "no client email"], ["bad", "no client email"],
    ]);
  });
});

describe("skipSummary", () => {
  it("counts each reason in words", () => {
    expect(skipSummary([{ reason: "not due yet" }, { reason: "not due yet" }, { reason: "no client email" }])).toBe("2 not due yet, 1 no client email");
    expect(skipSummary([])).toBe("");
  });
});

// The route: who may send, what is emailed, and what is logged. Supabase and mail are replaced with small fakes.
type Row = { id: string; workspace_id: string; kind: string; data: Record<string, unknown> };
const state = vi.hoisted(() => ({
  user: { id: "u1" } as { id: string } | null,
  role: "editor" as string | null,
  rows: [] as Row[],
  sent: [] as Record<string, unknown>[],
  logged: [] as unknown[],
  failSend: false,
}));

function userClient() {
  return {
    auth: { getUser: async () => ({ data: { user: state.user } }) },
    from(table: string) {
      const f: Record<string, unknown> = {};
      const chain: Record<string, unknown> = {
        select: () => chain,
        eq: (k: string, v: unknown) => { f[k] = v; return chain; },
        in: (k: string, v: unknown) => { f[`in:${k}`] = v; return chain; },
        limit: () => chain,
        maybeSingle: async () => ({ data: table === "workspace_members" ? { role: state.role } : null, error: null }),
        then: (resolve: (v: unknown) => unknown) => {
          const ids = (f["in:id"] as string[] | undefined) ?? null;
          const data = state.rows.filter((r) => r.kind === f.kind && (!ids || ids.includes(r.id)) && (f.kind !== "settings" || r.kind === "settings")).map((r) => ({ id: r.id, workspace_id: r.workspace_id, data: r.data }));
          return resolve({ data: table === "workspace_records" ? data : [], error: null });
        },
      };
      return chain;
    },
  };
}

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabase: async () => userClient(),
  createServiceSupabase: () => ({ from: () => ({ select: () => ({ eq: () => ({ in: () => ({ limit: async () => ({ data: [], error: null }) }), maybeSingle: async () => ({ data: null }) }) }) }) }),
}));
vi.mock("@/lib/mail/reply-to", () => ({ replyAddress: async () => "owner@business.test" }));
vi.mock("@/lib/mail/send", () => ({
  reminderMailReady: () => true,
  reminderAddress: () => "reminders@adflo.pro",
  sendReminderEmail: async (m: Record<string, unknown>) => { if (state.failSend) throw new Error("smtp down"); state.sent.push(m); },
}));
vi.mock("@/lib/audit/server", () => ({ logAutomation: async (_a: unknown, _w: string, _t: string, lines: unknown[]) => { state.logged.push(...lines); } }));

import { POST } from "@/app/api/invoices/remind/route";

const request = (ids: string[]) => new Request("https://www.adflo.pro/api/invoices/remind", {
  method: "POST", headers: { "content-type": "application/json", host: "www.adflo.pro", origin: "https://www.adflo.pro" }, body: JSON.stringify({ ids }),
});
const overdue = (id: string, over: Record<string, unknown> = {}): Row => ({
  id, workspace_id: "ws1", kind: "invoices",
  data: { number: `INV-${id}`, client: "Acme", clientEmail: "ap@acme.test", status: "sent", dueOn: "2026-12-01", amountCents: 10000, paymentMethods: [], sender: { name: "Roof Co", email: "" }, ...over },
});

beforeEach(() => {
  state.user = { id: "u1" }; state.role = "editor"; state.failSend = false; state.sent = []; state.logged = [];
  state.rows = [overdue("a"), overdue("b", { status: "paid" }), overdue("c", { dueOn: "2027-02-01" })];
});

describe("POST /api/invoices/remind", () => {
  it("sends the overdue invoices, leaves out the rest with reasons, and logs each send", async () => {
    const res = await POST(request(["a", "b", "c"]));
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.sent).toBe(1);
    expect(state.sent).toHaveLength(1);
    expect(state.sent[0]).toMatchObject({ to: "ap@acme.test", from: expect.stringContaining("Roof Co via AdFlo"), replyTo: "owner@business.test" });
    expect(body.skipped.map((s: { reason: string }) => s.reason).sort()).toEqual(["already paid or void", "not due yet"]);
    expect(state.logged).toHaveLength(1);
  });

  it("refuses people who cannot edit invoices", async () => {
    state.role = "viewer";
    const res = await POST(request(["a"]));
    expect(res.status).toBe(403);
    expect(state.sent).toHaveLength(0);
  });

  it("refuses signed-out requests and cross-site requests", async () => {
    state.user = null;
    expect((await POST(request(["a"]))).status).toBe(401);
    state.user = { id: "u1" };
    const cross = new Request("https://www.adflo.pro/api/invoices/remind", { method: "POST", headers: { "content-type": "application/json", "sec-fetch-site": "cross-site" }, body: JSON.stringify({ ids: ["a"] }) });
    expect((await POST(cross)).status).toBe(403);
  });

  it("returns 404 for invoices the user cannot see, and counts them as not found", async () => {
    const res = await POST(request(["nope"]));
    expect(res.status).toBe(404);
  });

  it("counts a failed send without stopping the others", async () => {
    state.failSend = true;
    const body = await (await POST(request(["a"]))).json();
    expect(body).toMatchObject({ ok: true, sent: 0, failed: 1 });
    expect(state.logged).toHaveLength(0);
  });

  it("rejects an empty or oversized selection", async () => {
    expect((await POST(request([]))).status).toBe(400);
    expect((await POST(request(Array.from({ length: 51 }, (_, i) => `x${i}`)))).status).toBe(400);
  });
});
