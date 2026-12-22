import { describe, expect, it } from "vitest";
import { applyStatusRule, patchFromSubscription, priceConfig, type SubLike } from "@/lib/billing/sync";

const cfg = { monthly: "price_m", annual: "price_y", extraSeat: "price_seat" };
const sub = (over: Partial<SubLike> = {}, items: SubLike["items"]["data"] = [{ price: { id: "price_m" }, quantity: 1 }]): SubLike =>
  ({ id: "sub_1", status: "active", customer: "cus_1", current_period_end: 1_800_000_000, items: { data: items }, ...over });

describe("patchFromSubscription", () => {
  it("puts an AdFlo subscription on the plan with its 1 included seat and marks the client active", () => {
    expect(patchFromSubscription(sub(), cfg)).toMatchObject({
      plan: "adflo", seats_limit: 1, status: "active", billing_status: "active", billing_interval: "month",
      stripe_customer_id: "cus_1", stripe_subscription_id: "sub_1", cancel_at_period_end: false,
    });
  });
  it("puts a Standard subscription on adflo-standard, monthly or yearly, with extra seats", () => {
    const std = { ...cfg, standardMonthly: "price_sm", standardAnnual: "price_sy" };
    expect(patchFromSubscription(sub({}, [{ price: { id: "price_sm" }, quantity: 1 }]), std)).toMatchObject({ plan: "adflo-standard", seats_limit: 1, billing_interval: "month" });
    expect(patchFromSubscription(sub({}, [{ price: { id: "price_sy" }, quantity: 1 }, { price: { id: "price_seat" }, quantity: 2 }]), std)).toMatchObject({ plan: "adflo-standard", seats_limit: 3, billing_interval: "year" });
  });
  it("knows the annual price and adds extra seats on top of the included ones", () => {
    const p = patchFromSubscription(sub({}, [{ price: { id: "price_y" }, quantity: 1 }, { price: { id: "price_seat" }, quantity: 4 }]), cfg);
    expect(p).toMatchObject({ billing_interval: "year", seats_limit: 5 });
  });
  it("reads the period end from the items when the subscription has none", () => {
    const p = patchFromSubscription(sub({ current_period_end: undefined }, [{ price: { id: "price_m" }, quantity: 1, current_period_end: 1_900_000_000 }]), cfg);
    expect(p.current_period_end).toBe(new Date(1_900_000_000 * 1000).toISOString());
  });
  it("keeps the client active while payment is overdue, and cancels it when the subscription ends", () => {
    expect(patchFromSubscription(sub({ status: "past_due" }), cfg)).toMatchObject({ status: "active", billing_status: "past_due" });
    expect(patchFromSubscription(sub({ status: "canceled" }), cfg)).toMatchObject({ status: "cancelled", billing_status: "canceled" });
  });
  it("leaves plan, seats and status alone for a price it does not know or a status it does not map", () => {
    const p = patchFromSubscription(sub({ status: "incomplete" }, [{ price: { id: "price_other" }, quantity: 1 }]), cfg);
    expect(p).not.toHaveProperty("plan");
    expect(p).not.toHaveProperty("seats_limit");
    expect(p).not.toHaveProperty("status");
  });
  it("accepts a customer object and records a pending cancellation", () => {
    expect(patchFromSubscription(sub({ customer: { id: "cus_9" }, cancel_at_period_end: true }), cfg)).toMatchObject({ stripe_customer_id: "cus_9", cancel_at_period_end: true });
  });
});

describe("applyStatusRule and priceConfig", () => {
  it("never lifts a suspension", () => {
    const p = patchFromSubscription(sub(), cfg);
    expect(applyStatusRule(p, "suspended")).not.toHaveProperty("status");
    expect(applyStatusRule(p, "trial")).toHaveProperty("status", "active");
  });
  it("reads price ids from the environment and ignores blanks", () => {
    expect(priceConfig({ STRIPE_PRICE_MONTHLY: "price_m", STRIPE_PRICE_ANNUAL: "" })).toMatchObject({ monthly: "price_m", annual: undefined, extraSeat: undefined, standardMonthly: undefined });
  });
});

import { applyBillingRules, cutoffDue, CUTOFF_HOURS } from "@/lib/billing/sync";

describe("72-hour payment cut-off", () => {
  const NOW = new Date("2026-11-29T12:00:00Z");
  const ago = (h: number) => new Date(NOW.getTime() - h * 3_600_000).toISOString();
  const lapsedPatch = (status = "past_due") => patchFromSubscription(sub({ status }), cfg);
  const idle = { status: "active", past_due_since: null, auto_suspended_at: null };

  it("starts the clock when payment first goes overdue, and keeps its start while it stays that way", () => {
    expect(applyBillingRules(lapsedPatch(), idle, NOW).past_due_since).toBe(NOW.toISOString());
    expect(applyBillingRules(lapsedPatch("unpaid"), { ...idle, past_due_since: ago(10) }, NOW)).not.toHaveProperty("past_due_since");
  });
  it("clears the clock when payment is healthy again", () => {
    const p = applyBillingRules(patchFromSubscription(sub(), cfg), { ...idle, past_due_since: ago(10) }, NOW);
    expect(p).toMatchObject({ past_due_since: null, auto_suspended_at: null, status: "active" });
  });
  it("switches service back on after an automatic cut-off once payment recovers, but never after a staff suspension", () => {
    const healthy = patchFromSubscription(sub(), cfg);
    expect(applyBillingRules(healthy, { status: "suspended", past_due_since: ago(80), auto_suspended_at: ago(5) }, NOW)).toMatchObject({ status: "active", auto_suspended_at: null });
    expect(applyBillingRules(healthy, { status: "suspended", past_due_since: null, auto_suspended_at: null }, NOW)).not.toHaveProperty("status");
  });
  it("is due only after the full 72 hours, for an active client not already cut off", () => {
    const c = { status: "active", billing_status: "past_due", past_due_since: ago(CUTOFF_HOURS), auto_suspended_at: null };
    expect(CUTOFF_HOURS).toBe(72);
    expect(cutoffDue(c, NOW)).toBe(true);
    expect(cutoffDue({ ...c, past_due_since: ago(71) }, NOW)).toBe(false);
    expect(cutoffDue({ ...c, billing_status: "unpaid" }, NOW)).toBe(true);
    expect(cutoffDue({ ...c, billing_status: "active" }, NOW)).toBe(false);
    expect(cutoffDue({ ...c, status: "suspended" }, NOW)).toBe(false);
    expect(cutoffDue({ ...c, auto_suspended_at: ago(1) }, NOW)).toBe(false);
    expect(cutoffDue({ ...c, past_due_since: null }, NOW)).toBe(false);
  });
});
