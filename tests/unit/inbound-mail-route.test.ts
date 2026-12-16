import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/server", () => ({ createServiceSupabase: () => null, createServerSupabase: async () => ({}) }));
import { POST } from "@/app/api/inbound-mail/route";

const body = JSON.stringify({ from: "a@x.com", to: "abcdefghjk23456789xy@inbox.adflo.pro", subject: "Hi" });
const post = (url: string, init: RequestInit & { json?: boolean } = {}) =>
  POST(new Request(url, { method: "POST", headers: { "content-type": "application/json", ...(init.headers as Record<string, string>) }, body: init.body ?? body }));

describe("POST /api/inbound-mail", () => {
  beforeEach(() => { vi.stubEnv("INBOUND_MAIL_SECRET", "s3cret-value"); });
  afterEach(() => { vi.unstubAllEnvs(); });

  it("refuses everything when no secret is configured", async () => {
    vi.stubEnv("INBOUND_MAIL_SECRET", "");
    expect((await post("https://x.test/api/inbound-mail?key=")).status).toBe(401);
  });
  it("refuses a missing or wrong secret", async () => {
    expect((await post("https://x.test/api/inbound-mail")).status).toBe(401);
    expect((await post("https://x.test/api/inbound-mail?key=nope")).status).toBe(401);
    expect((await post("https://x.test/api/inbound-mail", { headers: { "x-inbound-secret": "nope" } })).status).toBe(401);
  });
  it("accepts the secret in the URL, a header, or Basic auth, then needs a readable message", async () => {
    const basic = `Basic ${Buffer.from("user:s3cret-value").toString("base64")}`;
    for (const r of [
      post("https://x.test/api/inbound-mail?key=s3cret-value", { body: "{}" }),
      post("https://x.test/api/inbound-mail", { headers: { "x-inbound-secret": "s3cret-value" }, body: "{}" }),
      post("https://x.test/api/inbound-mail", { headers: { authorization: basic }, body: "{}" }),
    ]) expect((await r).status).toBe(400); // past the secret check, then not a message
    expect((await post("https://x.test/api/inbound-mail?key=s3cret-value", { body: "not json" })).status).toBe(400);
  });
  it("says 503 when the database is not configured", async () => {
    expect((await post("https://x.test/api/inbound-mail?key=s3cret-value")).status).toBe(503);
  });
});
