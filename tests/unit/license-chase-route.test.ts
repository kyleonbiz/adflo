import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The licence chase job: it emails owners about renewals, so it must never overwrite a licence a person has just changed, and must
// take its own nudge back when nothing can be sent. Supabase and mail are replaced with an in-memory fake that applies the same
// "only if updated_at is still the same" check the database would.
type Row = { id: string; workspace_id: string; kind: string; data: Record<string, unknown>; updated_at: string };
const state = vi.hoisted(() => ({
  rows: [] as Row[],
  sent: [] as Record<string, unknown>[],
  failSend: false,
  beforeWrite: null as null | (() => void),
}));

const T1 = "2026-12-01T09:00:00.000Z";
const DB_WRITE_TIME = "2026-12-07T14:27:05.000Z"; // what the database trigger stamps on every write

function table(name: string) {
  const f: Record<string, unknown> = {};
  let patch: Record<string, unknown> | null = null;
  let returning = false;
  const matching = () => state.rows.filter((r) =>
    name === "workspace_records"
    && (f.workspace_id === undefined || r.workspace_id === f.workspace_id)
    && (f.kind === undefined || r.kind === f.kind)
    && (f.id === undefined || r.id === f.id)
    && (f.updated_at === undefined || r.updated_at === f.updated_at));
  const chain: Record<string, unknown> = {
    select: (cols?: string) => { returning = !!cols?.includes("updated_at"); return chain; },
    update: (d: Record<string, unknown>) => { patch = d; return chain; },
    eq: (k: string, v: unknown) => { f[k] = v; return chain; },
    in: () => chain,
    not: () => chain,
    limit: () => chain,
    then: (resolve: (v: unknown) => unknown) => {
      if (patch) {
        if (state.beforeWrite) { const hook = state.beforeWrite; state.beforeWrite = null; hook(); }
        const hits = matching();
        for (const r of hits) { if (patch.data) r.data = patch.data as Record<string, unknown>; r.updated_at = DB_WRITE_TIME; }
        return resolve({ data: returning ? hits.map((r) => ({ id: r.id, updated_at: r.updated_at })) : null, error: null });
      }
      if (name === "clients") return resolve({ data: [{ name: "Acme Roofing", workspace_id: "ws1" }], error: null });
      if (name === "workspace_members") return resolve({ data: [{ user_id: "u1", role: "owner" }], error: null });
      return resolve({ data: matching().map((r) => ({ id: r.id, data: r.data, updated_at: r.updated_at })), error: null });
    },
  };
  return chain;
}

vi.mock("@/lib/supabase/server", () => ({
  createServiceSupabase: () => ({
    from: (name: string) => table(name),
    auth: { admin: { getUserById: async () => ({ data: { user: { email: "owner@acme.test", email_confirmed_at: T1 } } }) } },
  }),
}));
vi.mock("@/app/api/maintenance/cleanup-uploads/route", () => ({ secretMatches: (a: string | null, b: string) => a === b }));
vi.mock("@/lib/audit/server", () => ({ logAutomation: async () => undefined }));
vi.mock("@/lib/control/job-runs", () => ({ recordJobRun: async () => undefined }));
vi.mock("@/lib/mail/send", () => ({
  reminderMailReady: () => true,
  sendReminderEmail: async (m: Record<string, unknown>) => { if (state.failSend) throw new Error("smtp down"); state.sent.push(m); },
}));

import { GET } from "@/app/api/maintenance/license-chase/route";

const SECRET = "0123456789abcdef";
const run = () => GET(new Request("https://www.adflo.pro/api/maintenance/license-chase", { headers: { authorization: `Bearer ${SECRET}` } }));
const licence = (over: Record<string, unknown> = {}) => ({
  name: "General liability insurance", category: "insurance", expiresOn: "2026-12-20", renewalTermMonths: 12, reminderDays: [60, 30, 7],
  stage: "not_started", requiredDocuments: [], ...over,
});
const row = (id: string, kind: string, data: Record<string, unknown>, updated_at = T1): Row => ({ id, workspace_id: "ws1", kind, data, updated_at });
const licenceRow = () => state.rows.find((r) => r.id === "l1")!;

describe("license chase job", () => {
  beforeEach(() => {
    vi.stubEnv("CRON_SECRET", SECRET);
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-07T12:00:00Z"));
    state.failSend = false; state.sent = []; state.beforeWrite = null;
    state.rows = [row("s", "settings", { automation: { licenseChase: true } }), row("l1", "licenses", licence())];
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });

  it("emails the owner and records the nudge on the licence", async () => {
    const body = await (await run()).json();
    expect(body).toMatchObject({ ok: true, sent: 1, failed: 0 });
    expect(state.sent).toHaveLength(1);
    expect(licenceRow().data).toMatchObject({ autoNudgedOn: ["2026-12-07"] });
  });

  it("does not overwrite an edit a person makes while the run is going", async () => {
    // Between the run reading the licence and writing the nudge, the owner renames it.
    state.beforeWrite = () => {
      const r = licenceRow();
      r.data = { ...r.data, name: "General liability (renamed by owner)" };
      r.updated_at = "2026-12-07T11:59:00.000Z";
    };
    const body = await (await run()).json();
    expect(body).toMatchObject({ sent: 0, failed: 0 });
    expect(state.sent).toHaveLength(0);
    expect(licenceRow().data).toMatchObject({ name: "General liability (renamed by owner)" });
    expect(licenceRow().data).not.toHaveProperty("autoNudgedOn");
  });

  it("takes the nudge back when no email can be sent, so tomorrow's run tries again", async () => {
    state.failSend = true;
    const before = { ...licenceRow().data };
    const body = await (await run()).json();
    expect(body).toMatchObject({ sent: 0, failed: 1 });
    expect(licenceRow().data).toEqual(before);
  });
});
