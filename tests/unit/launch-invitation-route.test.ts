import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Row = { id: string; email: string; invitation_sent_at: string | null };
const h = vi.hoisted(() => ({
  rows: [] as { id: string; email: string; invitation_sent_at: string | null }[],
  clients: [] as { owner_email: string | null }[],
  unsubscribed: [] as string[],
  open: true,
  fail: false,
  sent: [] as { to: string; text: string }[],
  runs: [] as { ok: boolean; detail: string }[],
}));

vi.mock("@/lib/control/job-runs", () => ({ recordJobRun: async (_job: string, ok: boolean, detail: string) => { h.runs.push({ ok, detail }); } }));
vi.mock("@/lib/mail/onboarding", () => ({ sendMail: async (m: { to: string; text: string }) => { if (h.fail) throw new Error("down"); h.sent.push(m); } }));
vi.mock("@/lib/marketing/unsubscribe-store", () => ({ isUnsubscribed: async (e: string) => h.unsubscribed.includes(e) }));
vi.mock("@/lib/supabase/server", () => ({
  createServiceSupabase: () => ({
    rpc: async () => ({ data: h.open }),
    from: (table: string) => table === "clients"
      ? { select: async () => ({ data: h.clients, error: null }) }
      : {
        select: () => ({ is: () => ({ order: () => ({ limit: async () => { const data = h.rows.filter((r) => !r.invitation_sent_at); return { data, count: data.length, error: null }; } }) }) }),
        update: (patch: Partial<Row>) => ({
          eq: (_c: string, id: string) => {
            const row = h.rows.find((r) => r.id === id)!;
            const release = () => { Object.assign(row, patch); };
            if (patch.invitation_sent_at === null) { release(); return Promise.resolve({ error: null }); }
            return { is: () => ({ select: async () => { if (row.invitation_sent_at) return { data: [], error: null }; release(); return { data: [{ id }], error: null }; } }) };
          },
        }),
      },
  }),
}));

import { GET } from "@/app/api/maintenance/launch-invitation/route";

const SECRET = "c".repeat(32);
const call = (query = "") => GET(new Request(`http://localhost/api/maintenance/launch-invitation${query}`, { headers: { authorization: `Bearer ${SECRET}` } }));

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2027-01-15T15:00:00Z"));
  vi.stubEnv("CRON_SECRET", SECRET);
  vi.stubEnv("SMTP_USER", "a@adflo.test");
  vi.stubEnv("SMTP_PASSWORD", "x");
  vi.stubEnv("MARKETING_UNSUBSCRIBE_SECRET", "u".repeat(40));
  vi.stubEnv("MARKETING_POSTAL_ADDRESS", "PO Box 1, Sample City, ST 00000");
  h.rows = [{ id: "1", email: "new@example.test", invitation_sent_at: null }, { id: "2", email: "gone@example.test", invitation_sent_at: null }, { id: "3", email: "has@example.test", invitation_sent_at: null }];
  h.clients = [{ owner_email: "Has@Example.test" }];
  h.unsubscribed = ["gone@example.test"];
  h.open = true; h.fail = false; h.sent = []; h.runs = [];
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });

describe("launch invitation job", () => {
  it("refuses a caller without the cron secret", async () => {
    expect((await GET(new Request("http://localhost/api/maintenance/launch-invitation"))).status).toBe(401);
    expect(h.sent).toEqual([]);
  });

  it("sends each waiting person one invitation, with the signup link, unsubscribe link and address when set", async () => {
    await call();
    await call();
    expect(h.sent.map((m) => m.to)).toEqual(["new@example.test"]);
    expect(h.sent[0].text).toContain("https://www.adflo.pro/signup");
    expect(h.sent[0].text).toContain("https://www.adflo.pro/unsubscribe?e=new%40example.test&t=");
    expect(h.sent[0].text).toContain("PO Box 1, Sample City, ST 00000");
  });

  it("sends nothing before January 15 or after January", async () => {
    for (const at of ["2027-01-14T15:00:00Z", "2027-02-01T15:00:00Z"]) { vi.setSystemTime(new Date(at)); await call(); }
    expect(h.sent).toEqual([]);
  });

  it("sends nothing without an unsubscribe secret or open sign-up, and says which", async () => {
    vi.stubEnv("MARKETING_UNSUBSCRIBE_SECRET", "");
    await call();
    vi.stubEnv("MARKETING_UNSUBSCRIBE_SECRET", "u".repeat(40));
    h.open = false;
    await call();
    expect(h.sent).toEqual([]);
    expect(h.runs.map((r) => r.ok)).toEqual([false, false]);
    expect(h.runs[0].detail).toContain("MARKETING_UNSUBSCRIBE_SECRET");
    expect(h.runs[1].detail).toContain("open sign-up");
  });

  it("still sends when no mailing address is set", async () => {
    vi.stubEnv("MARKETING_POSTAL_ADDRESS", "");
    await call();
    expect(h.sent.map((m) => m.to)).toEqual(["new@example.test"]);
    expect(h.sent[0].text.endsWith("\nAdFlo")).toBe(true);
  });

  it("releases the claim when sending fails, so the next run tries again", async () => {
    h.fail = true;
    await call();
    expect(h.rows[0].invitation_sent_at).toBeNull();
    h.fail = false;
    await call();
    expect(h.sent.map((m) => m.to)).toEqual(["new@example.test"]);
  });

  it("only counts on a dry run", async () => {
    expect((await (await call("?dry=1")).json()).waiting).toBe(3);
    expect(h.sent).toEqual([]);
    expect(h.runs).toEqual([]);
  });
});
