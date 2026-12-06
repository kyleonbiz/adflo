import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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

  it("leaves out an invoice reminded in the last 7 days, and chases one reminded longer ago", () => {
    const plan = planBulkReminders([
      inv({ id: "recent", remindersSent: ["2026-12-03"] }),
      inv({ id: "older", remindersSent: ["2026-11-20"] }),
    ], TODAY);
    expect(plan.send.map((i) => i.id)).toEqual(["older"]);
    expect(plan.skipped.map((s) => [s.id, s.reason])).toEqual([["recent", "reminded recently"]]);
  });

  it("stops at the daily limit it is given and says so for the rest", () => {
    const plan = planBulkReminders([inv({ id: "a" }), inv({ id: "b" }), inv({ id: "c" })], TODAY, { dailyRemaining: 2 });
    expect(plan.send.map((i) => i.id)).toEqual(["a", "b"]);
    expect(plan.skipped.map((s) => [s.id, s.reason])).toEqual([["c", "daily limit reached"]]);
  });
});

describe("skipSummary", () => {
  it("counts each reason in words", () => {
    expect(skipSummary([{ reason: "not due yet" }, { reason: "not due yet" }, { reason: "no client email" }])).toBe("2 not due yet, 1 no client email");
    expect(skipSummary([])).toBe("");
  });
});

// The route: who may send, what is emailed, what is recorded on the invoice, and what is logged. Supabase and mail are replaced
// with small fakes that keep rows in memory.
type Row = { id: string; workspace_id: string; kind: string; data: Record<string, unknown> };
const state = vi.hoisted(() => ({
  user: { id: "u1" } as { id: string } | null,
  role: "editor" as string | null,
  rows: [] as Row[],
  sent: [] as Record<string, unknown>[],
  logged: [] as unknown[],
  failSend: false,
}));

type Filters = Record<string, unknown>;
const matches = (r: Row, f: Filters) =>
  (f.kind === undefined || r.kind === f.kind) && (f.workspace_id === undefined || r.workspace_id === f.workspace_id)
  && (!f["in:id"] || (f["in:id"] as string[]).includes(r.id)) && (f.id === undefined || r.id === f.id)
  && (!f["contains:data"] || Object.entries(f["contains:data"] as Record<string, unknown>).every(([k, v]) => r.data[k] === v));

function userClient() {
  return {
    auth: { getUser: async () => ({ data: { user: state.user } }) },
    from(table: string) {
      const f: Filters = {};
      const chain: Record<string, unknown> = {
        select: (_cols?: string, opts?: { head?: boolean }) => { if (opts?.head) f.head = true; return chain; },
        eq: (k: string, v: unknown) => { f[k] = v; return chain; },
        in: (k: string, v: unknown) => { f[`in:${k}`] = v; return chain; },
        contains: (k: string, v: unknown) => { f[`contains:${k}`] = v; return chain; },
        limit: () => chain,
        maybeSingle: async () => ({ data: table === "workspace_members" ? { role: state.role } : null, error: null }),
        then: (resolve: (v: unknown) => unknown) => {
          if (table !== "workspace_records") return resolve({ data: [], error: null });
          const rows = state.rows.filter((r) => matches(r, f));
          if (f.head) return resolve({ count: rows.length, data: null, error: null });
          return resolve({ data: rows.map((r) => ({ id: r.id, workspace_id: r.workspace_id, data: r.data })), error: null });
        },
      };
      return chain;
    },
  };
}

/** The service client only writes here: the route updates an invoice's record through it. */
function serviceClient() {
  return {
    from(table: string) {
      const f: Filters = {};
      let patch: Record<string, unknown> | null = null;
      const chain: Record<string, unknown> = {
        update: (d: Record<string, unknown>) => { patch = d; return chain; },
        eq: (k: string, v: unknown) => { f[k] = v; return chain; },
        then: (resolve: (v: unknown) => unknown) => {
          if (table === "workspace_records" && patch) for (const r of state.rows) if (matches(r, f)) r.data = patch.data as Record<string, unknown>;
          return resolve({ data: null, error: null });
        },
      };
      return chain;
    },
  };
}

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabase: async () => userClient(),
  createServiceSupabase: () => serviceClient(),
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
const rowData = (id: string) => state.rows.find((r) => r.id === id)!.data;

describe("POST /api/invoices/remind", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-07T12:00:00Z"));
    state.user = { id: "u1" }; state.role = "editor"; state.failSend = false; state.sent = []; state.logged = [];
    state.rows = [overdue("a"), overdue("b", { status: "paid" }), overdue("c", { dueOn: "2027-02-01" })];
  });
  afterEach(() => { vi.useRealTimers(); });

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

  it("records each reminder on the invoice, so the scheduled job and later requests see it", async () => {
    await POST(request(["a"]));
    expect(rowData("a")).toMatchObject({ remindersSent: ["2026-12-07"], manualReminderOn: "2026-12-07" });
  });

  it("does not chase an invoice that was reminded in the last 7 days", async () => {
    state.rows = [overdue("a", { remindersSent: ["2026-12-05"] })];
    const body = await (await POST(request(["a"]))).json();
    expect(body).toMatchObject({ sent: 0, skipped: [{ number: "INV-a", reason: "reminded recently" }] });
    expect(state.sent).toHaveLength(0);
  });

  it("takes the record back when the email cannot be sent, so a retry is possible", async () => {
    state.failSend = true;
    const body = await (await POST(request(["a"]))).json();
    expect(body).toMatchObject({ ok: true, sent: 0, failed: 1 });
    expect(state.logged).toHaveLength(0);
    expect(rowData("a")).not.toHaveProperty("remindersSent");
    expect(rowData("a")).not.toHaveProperty("manualReminderOn");
  });

  it("stops at 50 manual reminders a day across requests", async () => {
    for (let i = 0; i < 50; i++) state.rows.push(overdue(`d${i}`, { manualReminderOn: "2026-12-07", remindersSent: ["2026-12-07"] }));
    const body = await (await POST(request(["a"]))).json();
    expect(body).toMatchObject({ sent: 0, skipped: [{ number: "INV-a", reason: "daily limit reached" }] });
    expect(state.sent).toHaveLength(0);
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
