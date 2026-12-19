import { describe, expect, it } from "vitest";
import { cutoffEmail } from "@/lib/billing/cutoff-email";
import { warningDue } from "@/lib/billing/sync";

const d = { company: "Acme Roofing", ownerName: "Pat Lee", billingUrl: "https://www.adflo.pro/app/billing" };

describe("payment emails", () => {
  it("warns that service switches off after 72 hours, in the branded layout with a Manage billing button", () => {
    const m = cutoffEmail("warning", d);
    expect(m.subject).toBe("Your AdFlo payment is overdue");
    expect(m.text).toContain("Hi Pat,");
    expect(m.text).toContain("72 hours");
    expect(m.html).toContain("Manage billing");
    expect(m.html).toContain("https://www.adflo.pro/app/billing");
    expect(m.html).toContain("Administrative Operations Platform");
  });
  it("tells a paused client that nothing was deleted and how to come back", () => {
    const m = cutoffEmail("paused", d);
    expect(m.subject).toBe("Your AdFlo account is paused");
    expect(m.text).toContain("Nothing has been deleted");
  });
  it("keeps stray characters in names out of the message", () => {
    expect(cutoffEmail("warning", { ...d, company: "A<b>\nCo", ownerName: "" }).text).toContain("Hi there,");
  });
});

describe("warningDue", () => {
  const NOW = new Date("2026-11-30T12:00:00Z");
  const ago = (h: number) => new Date(NOW.getTime() - h * 3_600_000).toISOString();
  const c = { status: "active", billing_status: "past_due", past_due_since: ago(30), auto_suspended_at: null, cutoff_warning_sent_at: null };
  it("is due between 24 and 72 hours, once", () => {
    expect(warningDue(c, 24, NOW)).toBe(true);
    expect(warningDue({ ...c, past_due_since: ago(23) }, 24, NOW)).toBe(false);
    expect(warningDue({ ...c, past_due_since: ago(73) }, 24, NOW)).toBe(false);
    expect(warningDue({ ...c, cutoff_warning_sent_at: ago(1) }, 24, NOW)).toBe(false);
  });
});
