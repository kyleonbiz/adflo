import { describe, expect, it } from "vitest";
import { BUTTON_EVENTS, BUTTON_LABELS, buildButtonClicks, isFunnelEvent } from "@/lib/funnel/events";
import { QUOTES } from "@/lib/marketing/quotes";
import { readFileSync } from "node:fs";

describe("website button counters", () => {
  it("accepts every button and still rejects unknown names", () => {
    for (const e of BUTTON_EVENTS) expect(isFunnelEvent(e)).toBe(true);
    expect(isFunnelEvent("cta_unknown")).toBe(false);
  });
  it("lists the most pressed first and includes buttons nobody pressed", () => {
    const rows = buildButtonClicks({ cta_hero: 5, cta_nav: 9 });
    expect(rows[0]).toMatchObject({ key: "cta_nav", count: 9 });
    expect(rows).toHaveLength(Object.keys(BUTTON_LABELS).length);
    expect(rows.find((r) => r.key === "cta_sticky")?.count).toBe(0);
  });
  it("the database check constraint allows every name the code counts", () => {
    const sql = readFileSync("supabase/migrations/20261225100000_funnel_button_counts.sql", "utf8");
    const allowed = [...sql.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
    for (const e of ["visit", "demo_open", "signup_view", ...BUTTON_EVENTS]) expect(allowed).toContain(e);
  });
});

describe("customer quotes", () => {
  it("every quote that is added names a real person, role and company", () => {
    for (const q of QUOTES) { expect(q.text.length).toBeGreaterThan(10); expect(q.name && q.role && q.company).toBeTruthy(); }
  });
});
