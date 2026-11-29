import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetRateLimits } from "@/lib/dms/server/rate-limit";
import { POST } from "@/app/api/csp-report/route";

const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
const report = { "csp-report": { "effective-directive": "script-src-elem", "blocked-uri": "https://evil.example/a.js?token=secret", "document-uri": "https://www.adflo.pro/invoice/abc123" } };
const post = (body: string, type = "application/csp-report", extra: Record<string, string> = {}) =>
  POST(new Request("https://www.adflo.pro/api/csp-report", { method: "POST", headers: { "content-type": type, ...extra }, body }));

beforeEach(() => { resetRateLimits(); warn.mockClear(); });
afterEach(() => resetRateLimits());

describe("POST /api/csp-report", () => {
  it("answers 204 with nothing, and logs a short sanitised line", async () => {
    const res = await post(JSON.stringify(report));
    expect(res.status).toBe(204);
    expect(await res.text()).toBe("");
    expect(warn).toHaveBeenCalledTimes(1);
    const [tag, line] = warn.mock.calls[0] as [string, string];
    expect(tag).toBe("[csp-report]");
    expect(JSON.parse(line)).toMatchObject({ directive: "script-src-elem", blocked: "https://evil.example", page: "/invoice/:id" });
    expect(line).not.toContain("secret");
    expect(line).not.toContain("abc123");
  });
  it("takes the Reporting API format too", async () => {
    const res = await post(JSON.stringify([{ type: "csp-violation", body: { effectiveDirective: "img-src", blockedURL: "https://x.test/p.png", documentURL: "https://www.adflo.pro/app/overview" } }]), "application/reports+json");
    expect(res.status).toBe(204);
    expect(warn).toHaveBeenCalledTimes(1);
  });
  it("says nothing different for junk, so it cannot be probed", async () => {
    for (const [body, type] of [["{not json", "application/csp-report"], ["nope", "text/plain"], ["{}", "application/csp-report"], ["[]", "application/reports+json"], ["", "application/csp-report"]] as const) {
      const res = await post(body, type);
      expect(res.status).toBe(204);
      expect(await res.text()).toBe("");
    }
    expect(warn).not.toHaveBeenCalled();
  });
  it("ignores anything large", async () => {
    expect((await post(JSON.stringify(report), "application/csp-report", { "content-length": String(1_000_000) })).status).toBe(204);
    expect((await post(JSON.stringify({ "csp-report": { "effective-directive": "x".repeat(40_000) } }))).status).toBe(204);
    expect(warn).not.toHaveBeenCalled();
  });
  it("stops logging a source that floods it, still answering 204", async () => {
    for (let i = 0; i < 60; i++) await post(JSON.stringify(report));
    expect(warn).toHaveBeenCalledTimes(60);
    warn.mockClear();
    const res = await post(JSON.stringify(report));
    expect(res.status).toBe(204);
    expect(warn).not.toHaveBeenCalled();
  });
  it("never logs more than ten lines for one report", async () => {
    const many = Array.from({ length: 50 }, () => ({ type: "csp-violation", body: { effectiveDirective: "img-src" } }));
    await post(JSON.stringify(many), "application/reports+json");
    expect(warn).toHaveBeenCalledTimes(10);
  });
});
