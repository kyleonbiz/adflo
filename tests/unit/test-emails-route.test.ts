import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ staff: { email: "staff@adflo.test" } as { email: string } | null, ready: true, fail: false, sent: [] as Record<string, unknown>[] }));
vi.mock("@/lib/control/api", () => ({
  fail: (status: number, code: string, message: string) => new Response(JSON.stringify({ ok: false, error: { code, message } }), { status }),
  staffRoute: async (_req: Request, handler: (c: { staff: unknown }) => Promise<Response>) => (h.staff ? handler({ staff: h.staff }) : new Response("{}", { status: 403 })),
}));
vi.mock("@/lib/mail/onboarding", () => ({
  onboardingMailReady: () => h.ready,
  sendOnboardingEmail: async (m: Record<string, unknown>) => { if (h.fail) throw new Error("down"); h.sent.push(m); },
}));

import { POST } from "@/app/api/control/test-emails/route";
const call = () => POST(new Request("http://localhost/api/control/test-emails", { method: "POST" }));

beforeEach(() => { h.staff = { email: "staff@adflo.test" }; h.ready = true; h.fail = false; h.sent = []; });

describe("staff test emails", () => {
  it("sends both payment emails and the launch invitation, marked as tests, only to the signed-in staff member", async () => {
    const res = await call();
    expect(res.status).toBe(200);
    expect(h.sent.map((m) => m.to)).toEqual(["staff@adflo.test", "staff@adflo.test", "staff@adflo.test"]);
    expect(h.sent.map((m) => m.subject)).toEqual(["[Test] Your AdFlo payment is overdue", "[Test] Your AdFlo account is paused", "[Test] AdFlo is open: start your free trial"]);
  });
  it("says so when email is not set up or sending fails, and refuses non-staff", async () => {
    h.ready = false;
    expect((await call()).status).toBe(503);
    h.ready = true; h.fail = true;
    expect((await call()).status).toBe(502);
    h.staff = null;
    expect((await call()).status).toBe(403);
  });
});
