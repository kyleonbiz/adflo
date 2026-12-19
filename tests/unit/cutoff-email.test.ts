import { describe, expect, it } from "vitest";
import { cutoffEmail, renewalEmail, renewalNoticeDue } from "@/lib/billing/cutoff-email";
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

describe("renewal reminder", () => {
  const NOW = new Date("2026-12-19T12:00:00Z");
  const inDays = (n: number) => new Date(NOW.getTime() + n * 86_400_000).toISOString();
  const c = { status: "active", billing_status: "active", billing_interval: "month", current_period_end: inDays(2), cancel_at_period_end: false, renewal_notice_for: null };
  it("goes out 3 days ahead for monthly and 7 for yearly, once per renewal", () => {
    expect(renewalNoticeDue(c, NOW)).toBe(true);
    expect(renewalNoticeDue({ ...c, current_period_end: inDays(5) }, NOW)).toBe(false);
    expect(renewalNoticeDue({ ...c, billing_interval: "year", current_period_end: inDays(5) }, NOW)).toBe(true);
    expect(renewalNoticeDue({ ...c, renewal_notice_for: c.current_period_end }, NOW)).toBe(false);
  });
  it("skips subscriptions that are cancelling, overdue or already past their end", () => {
    expect(renewalNoticeDue({ ...c, cancel_at_period_end: true }, NOW)).toBe(false);
    expect(renewalNoticeDue({ ...c, billing_status: "past_due" }, NOW)).toBe(false);
    expect(renewalNoticeDue({ ...c, current_period_end: inDays(-1) }, NOW)).toBe(false);
  });
  it("says when the card is charged and links to Billing", () => {
    const m = renewalEmail({ company: "Acme Roofing", ownerName: "Pat Lee", renewsOn: "January 3, 2027", billingUrl: "https://www.adflo.pro/app/billing" });
    expect(m.subject).toBe("Your AdFlo subscription renews on January 3, 2027");
    expect(m.text).toContain("Hi Pat,");
    expect(m.html).toContain("https://www.adflo.pro/app/billing");
  });
});
