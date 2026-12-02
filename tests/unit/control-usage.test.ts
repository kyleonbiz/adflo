import { describe, expect, it } from "vitest";
import { checkLimit, NO_USAGE } from "@/lib/control/usage";

const used = (u: Partial<typeof NO_USAGE>) => ({ ...NO_USAGE, ...u });

describe("checkLimit", () => {
  it("allows Claude actions up to 300 a month on the AdFlo plan, then refuses with the add-on", () => {
    expect(checkLimit("adflo", used({ aiActions: 249 }), "ai")).toEqual({ ok: true });
    const v = checkLimit("AdFlo", used({ aiActions: 300 }), "ai");
    expect(v.ok).toBe(false);
    if (!v.ok) { expect(v.code).toBe("limit_reached"); expect(v.message).toMatch(/300 Claude actions/); expect(v.message).toMatch(/\$15/); expect(v.message).toMatch(/quick actions still work/); }
  });
  it("stops at the ~3M token backstop even under the action cap", () => {
    expect(checkLimit("adflo", used({ aiActions: 10, tokens: 2_999_999 }), "ai").ok).toBe(true);
    expect(checkLimit("adflo", used({ aiActions: 10, tokens: 3_600_000 }), "ai").ok).toBe(false);
  });
  it("caps Claude actions at 60 a day, with a message that says when they come back", () => {
    expect(checkLimit("adflo", used({ aiActions: 100, aiToday: 59 }), "ai")).toEqual({ ok: true });
    const v = checkLimit("adflo", used({ aiActions: 100, aiToday: 60 }), "ai");
    expect(v.ok).toBe(false);
    if (!v.ok) { expect(v.code).toBe("daily_limit_reached"); expect(v.message).toMatch(/today's 60 Claude actions/); expect(v.message).toMatch(/midnight UTC/); expect(v.message).toMatch(/quick actions still work/); expect(v.message).not.toMatch(/add/i); }
  });
  it("does not cap by day when the database does not count days yet, and never caps OCR by day", () => {
    expect(checkLimit("adflo", used({ aiActions: 100 }), "ai").ok).toBe(true); // aiToday absent: fails open
    expect(checkLimit("adflo", used({ aiToday: 500, ocrReads: 1 }), "ocr").ok).toBe(true);
  });
  it("reports the monthly limit first when both are reached", () => {
    const v = checkLimit("adflo", used({ aiActions: 300, aiToday: 60 }), "ai");
    expect(!v.ok && v.code).toBe("limit_reached");
  });
  it("limits OCR reads to 200 a month", () => {
    expect(checkLimit("adflo", used({ ocrReads: 199 }), "ocr").ok).toBe(true);
    expect(checkLimit("adflo", used({ ocrReads: 200 }), "ocr").ok).toBe(false);
  });
  it("never limits quick actions, legacy or retired plans, or an unknown plan", () => {
    expect(checkLimit("adflo", used({ quickActions: 1_000_000 }), "ai").ok).toBe(true);
    for (const plan of ["standard", "core", "core +", "enterprise", null, undefined]) {
      expect(checkLimit(plan, used({ aiActions: 9999, ocrReads: 9999, tokens: 9e9 }), "ai").ok).toBe(true);
      expect(checkLimit(plan, used({ ocrReads: 9999 }), "ocr").ok).toBe(true);
    }
  });
});
