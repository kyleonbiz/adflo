import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const h = vi.hoisted(() => ({ count: 0 as number | null, countError: false, inserted: [] as unknown[], insertError: null as null | { code: string; message: string }, mails: [] as unknown[] }));
vi.mock("@/lib/supabase/server", () => ({
  createServiceSupabase: () => ({
    from: () => ({
      select: () => ({ gte: async () => (h.countError ? { count: null, error: { message: "x" } } : { count: h.count, error: null }) }),
      insert: async (row: unknown) => { h.inserted.push(row); return { error: h.insertError }; },
    }),
  }),
}));
vi.mock("nodemailer", () => ({ default: { createTransport: () => ({ sendMail: async (m: unknown) => { h.mails.push(m); } }) } }));
vi.mock("@/lib/discord/notify", () => ({ notifyStaff: async () => undefined }));

import { POST } from "@/app/api/launch-list/route";

let n = 0; // each request comes from its own address, so the per-address limit is not what the tests hit
const send = (body: Record<string, unknown>) => POST(new Request("https://www.adflo.pro/api/launch-list", {
  method: "POST",
  headers: { "content-type": "application/json", origin: "https://www.adflo.pro", host: "www.adflo.pro", "x-forwarded-for": `203.0.113.${++n}` },
  body: JSON.stringify({ email: "pat@example.com", consent: true, elapsedMs: 8000, ...body }),
}));

beforeEach(() => {
  h.count = 0; h.countError = false; h.inserted = []; h.insertError = null; h.mails = [];
  vi.stubEnv("SMTP_USER", "sales@adflo.pro"); vi.stubEnv("SMTP_PASSWORD", "x");
  vi.stubEnv("NODE_ENV", "production");
});

describe("launch list route: spam handling", () => {
  it("saves a normal sign-up and sends the confirmation and the sales notice", async () => {
    const res = await send({ email: `normal${Math.random()}@example.com` });
    expect(res.status).toBe(200);
    expect(h.inserted).toHaveLength(1);
    expect(h.mails).toHaveLength(2);
  });
  it("asks a too-fast submission to try again and saves nothing", async () => {
    const res = await send({ email: `fast${Math.random()}@example.com`, elapsedMs: 100 });
    expect(res.status).toBe(429);
    expect(h.inserted).toHaveLength(0);
    expect(h.mails).toHaveLength(0);
  });
  it("pretends success to the hidden-field trap and saves nothing", async () => {
    const res = await send({ email: `bot${Math.random()}@example.com`, website: "http://spam" });
    expect(res.status).toBe(200);
    expect(h.inserted).toHaveLength(0);
  });
  it("keeps the sign-up but emails nobody when the hour is busy", async () => {
    h.count = 60;
    const res = await send({ email: `busy${Math.random()}@example.com` });
    expect(res.status).toBe(200);
    expect(h.inserted).toHaveLength(1);
    expect(h.mails).toHaveLength(0);
  });
  it("emails nobody when the count cannot be read", async () => {
    h.countError = true;
    const res = await send({ email: `err${Math.random()}@example.com` });
    expect(res.status).toBe(200);
    expect(h.mails).toHaveLength(0);
  });
  it("refuses new sign-ups in a flood", async () => {
    h.count = 300;
    const res = await send({ email: `flood${Math.random()}@example.com` });
    expect(res.status).toBe(429);
    expect(h.inserted).toHaveLength(0);
  });
});
