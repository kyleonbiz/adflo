import { describe, expect, it } from "vitest";
import { safeBlocked, safePage, summarizeReports } from "@/lib/security/csp-report";

describe("safePage", () => {
  it("drops the query and anything that could be an id or a secret link", () => {
    expect(safePage("https://www.adflo.pro/app/support/0b7e6c2a-1111-4222-8333-444455556666?x=1#y")).toBe("/app/support/:id");
    expect(safePage("https://www.adflo.pro/invoice/eyJudW1iZXIiOiJBLTEifQ")).toBe("/invoice/:id");
    expect(safePage("https://www.adflo.pro/share/AbC123_-xyz")).toBe("/share/:id");
    expect(safePage("https://www.adflo.pro/app/overview")).toBe("/app/overview");
    expect(safePage("https://www.adflo.pro/login?next=%2Fapp%2Finvoices&email=a@b.c")).toBe("/login");
  });
  it("copes with junk", () => {
    expect(safePage(undefined)).toBe("");
    expect(safePage(42)).toBe("");
    expect(safePage("::::")).not.toMatch(/:::/);
  });
});

describe("safeBlocked", () => {
  it("keeps only the host of an address", () => {
    expect(safeBlocked("https://evil.example/x.js?token=secret#frag")).toBe("https://evil.example");
    expect(safeBlocked("http://cdn.test:8080/a/b")).toBe("http://cdn.test:8080");
  });
  it("keeps the special values and the kind of data/blob/about address", () => {
    expect(safeBlocked("inline")).toBe("inline");
    expect(safeBlocked("eval")).toBe("eval");
    expect(safeBlocked("data:text/html;base64,PHNjcmlwdD4=")).toBe("data");
    expect(safeBlocked("blob:https://www.adflo.pro/1234")).toBe("blob");
  });
  it("returns nothing for the unusable", () => {
    expect(safeBlocked(undefined)).toBe("");
    expect(safeBlocked("%%%")).toBe("");
  });
});

describe("summarizeReports", () => {
  it("reads the report-uri format", () => {
    expect(summarizeReports({ "csp-report": { "effective-directive": "script-src-elem", "blocked-uri": "https://evil.example/a.js?k=v", "document-uri": "https://www.adflo.pro/invoice/abcDEF123", "source-file": "https://www.adflo.pro/_next/x.js", "line-number": 12, disposition: "report" } })).toEqual([
      { directive: "script-src-elem", blocked: "https://evil.example", page: "/invoice/:id", source: "https://www.adflo.pro", line: 12, disposition: "report" },
    ]);
  });
  it("reads the Reporting API format, and skips other report types", () => {
    const out = summarizeReports([
      { type: "csp-violation", body: { effectiveDirective: "img-src", blockedURL: "https://x.test/p.png", documentURL: "https://www.adflo.pro/app/overview", disposition: "report" } },
      { type: "deprecation", body: { id: "x" } },
    ]);
    expect(out).toEqual([{ directive: "img-src", blocked: "https://x.test", page: "/app/overview", source: "", line: null, disposition: "report" }]);
  });
  it("falls back to the violated directive", () => {
    expect(summarizeReports({ "csp-report": { "violated-directive": "style-src 'self'", "blocked-uri": "inline" } })[0].directive).toBe("style-src");
  });
  it("takes at most ten, and ignores junk and control characters", () => {
    const many = Array.from({ length: 30 }, () => ({ type: "csp-violation", body: { effectiveDirective: "img-src" } }));
    expect(summarizeReports(many)).toHaveLength(10);
    for (const junk of [null, undefined, 5, "x", [], {}, { "csp-report": null }, { "csp-report": {} }, [null, 1, "a"]]) expect(summarizeReports(junk)).toEqual([]);
    const s = summarizeReports({ "csp-report": { "effective-directive": "img-src\n\u0000", "blocked-uri": "inline" } })[0];
    expect(s.directive).not.toMatch(/[\n\u0000]/);
  });
});
