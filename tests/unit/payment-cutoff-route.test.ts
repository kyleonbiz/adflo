import { beforeEach, describe, expect, it, vi } from "vitest";

interface Row { id: string; name: string; owner_name: string; owner_email: string; status: string; billing_status: string | null; past_due_since: string | null; auto_suspended_at: string | null; cutoff_warning_sent_at: string | null }
const h = vi.hoisted(() => ({ rows: [] as unknown[], sent: [] as Record<string, unknown>[], failSend: false }));
const rows = () => h.rows as Row[];

function fakeAdmin() {
  return {
    from() {
      const q: { op: string; payload?: Record<string, unknown>; eq: Record<string, unknown>; nulls: string[] } = { op: "select", eq: {}, nulls: [] };
      const exec = () => {
        const match = rows().filter((r) => Object.entries(q.eq).every(([k, v]) => (r as unknown as Record<string, unknown>)[k] === v) && q.nulls.every((k) => (r as unknown as Record<string, unknown>)[k] === null));
        if (q.op === "update") { for (const r of match) Object.assign(r, q.payload); return { data: match.map((r) => ({ id: r.id })), error: null };}
        return { data: match.filter((r) => r.past_due_since && ["past_due", "unpaid"].includes(r.billing_status ?? "")), error: null };
      };
      const chain: Record<string, unknown> = {
        select: () => chain,
        update: (p: Record<string, unknown>) => { q.op = "update"; q.payload = p; return chain; },
        eq: (k: string, v: unknown) => { q.eq[k] = v; return chain; },
        is: (k: string) => { q.nulls.push(k); return chain; },
        in: () => chain, not: () => chain, lte: () => chain,
        then: (resolve: (v: unknown) => unknown) => resolve(exec()),
      };
      return chain;
    },
  };
}
vi.mock("@/lib/supabase/server", () => ({ createServiceSupabase: () => fakeAdmin() }));
vi.mock("@/lib/control/job-runs", () => ({ recordJobRun: async () => undefined }));
vi.mock("@/lib/mail/onboarding", () => ({
  onboardingMailReady: () => true,
  sendOnboardingEmail: async (m: Record<string, unknown>) => { if (h.failSend) throw new Error("down"); h.sent.push(m); },
}));

import { GET } from "@/app/api/maintenance/payment-cutoff/route";

const SECRET = "s".repeat(24);
const hoursAgo = (n: number) => new Date(Date.now() - n * 3_600_000).toISOString();
const call = (q = "", headers: Record<string, string> = { authorization: `Bearer ${SECRET}` }) => GET(new Request(`http://localhost/api/maintenance/payment-cutoff${q}`, { headers }));
const json = async (r: Response) => (await r.json()) as Record<string, unknown>;
const client = (o: Partial<Row> = {}): Row => ({ id: "c1", name: "Acme Roofing", owner_name: "Pat Lee", owner_email: "pat@acme.test", status: "active", billing_status: "past_due", past_due_since: hoursAgo(80), auto_suspended_at: null, cutoff_warning_sent_at: null, ...o });

beforeEach(() => { vi.stubEnv("CRON_SECRET", SECRET); h.rows = [client()]; h.sent = []; h.failSend = false; });

describe("payment-cutoff job", () => {
  it("needs the cron secret", async () => {
    expect((await call("", {})).status).toBe(401);
    vi.stubEnv("CRON_SECRET", "");
    expect((await call()).status).toBe(503);
  });
  it("suspends a client 72 hours past due and marks it as an automatic cut-off", async () => {
    const body = await json(await call());
    expect(body).toMatchObject({ ok: true, due: 1, suspended: 1 });
    expect(rows()[0]).toMatchObject({ status: "suspended" });
    expect(rows()[0].auto_suspended_at).toBeTruthy();
    expect(h.sent).toHaveLength(1);
    expect(h.sent[0]).toMatchObject({ to: "pat@acme.test", subject: "Your AdFlo account is paused" });
  });
  it("still cuts off when the notice cannot be sent", async () => {
    h.failSend = true;
    expect(await json(await call())).toMatchObject({ suspended: 1, failed: 1 });
    expect(rows()[0].status).toBe("suspended");
  });
  it("warns once, after 24 hours and before the cut-off, and releases the claim if sending fails", async () => {
    h.rows = [client({ past_due_since: hoursAgo(30) })];
    h.failSend = true;
    expect(await json(await call())).toMatchObject({ warned: 0, failed: 1 });
    expect(rows()[0].cutoff_warning_sent_at).toBeNull();
    h.failSend = false;
    expect(await json(await call())).toMatchObject({ warned: 1, suspended: 0 });
    expect(h.sent[0]).toMatchObject({ subject: "Your AdFlo payment is overdue" });
    expect(await json(await call())).toMatchObject({ warned: 0 });
    expect(h.sent).toHaveLength(1);
    expect(rows()[0].status).toBe("active");
  });
  it("sends nothing in the first 24 hours", async () => {
    h.rows = [client({ past_due_since: hoursAgo(10) })];
    expect(await json(await call())).toMatchObject({ warned: 0, due: 0 });
    expect(h.sent).toHaveLength(0);
  });
  it("leaves a client alone inside the 72 hours", async () => {
    h.rows = [client({ past_due_since: hoursAgo(40) })];
    const body = await json(await call());
    // The database filter drops it in production; the job's own check does here.
    expect(body).toMatchObject({ due: 0, suspended: 0 });
    expect(rows()[0].status).toBe("active");
  });
  it("counts without changing anything on a dry run, and does nothing twice", async () => {
    expect(await json(await call("?dry=1"))).toMatchObject({ dry: true, due: 1, suspended: 0 });
    expect(rows()[0].status).toBe("active");
    expect(h.sent).toHaveLength(0);
    await call();
    expect(await json(await call())).toMatchObject({ due: 0, suspended: 0 });
  });
});
