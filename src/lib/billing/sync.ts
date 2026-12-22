import { TIERS } from "@/lib/control/tiers";

const AI_PLAN = TIERS[0];
const STANDARD_PLAN = TIERS[1];

/** The parts of a Stripe subscription we read. Stripe moved `current_period_end` onto the items in newer API versions, so both are accepted. */
export interface SubLike {
  id: string;
  status: string;
  customer: string | { id: string };
  cancel_at_period_end?: boolean;
  current_period_end?: number;
  items: { data: { price: { id: string; recurring?: { interval?: string } | null }; quantity?: number | null; current_period_end?: number }[] };
}

/** Stripe price ids, read from the environment. Only the plan prices are required. */
/** `monthly` and `annual` are the AdFlo AI prices; `standardMonthly` and `standardAnnual` are AdFlo Standard. One extra-seat price serves both. */
export interface PriceConfig { monthly?: string; annual?: string; standardMonthly?: string; standardAnnual?: string; extraSeat?: string }
export const priceConfig = (env: Record<string, string | undefined> = process.env): PriceConfig => ({
  monthly: env.STRIPE_PRICE_MONTHLY || env.STRIPE_PRICE_CORE_PLUS_MONTHLY || undefined,
  annual: env.STRIPE_PRICE_ANNUAL || env.STRIPE_PRICE_CORE_PLUS_ANNUAL || undefined,
  standardMonthly: env.STRIPE_PRICE_STANDARD_MONTHLY || undefined,
  standardAnnual: env.STRIPE_PRICE_STANDARD_ANNUAL || undefined,
  extraSeat: env.STRIPE_PRICE_EXTRA_SEAT || undefined,
});

export type ClientPatch = Partial<{
  plan: string; seats_limit: number; status: "active" | "cancelled";
  stripe_customer_id: string; stripe_subscription_id: string; billing_status: string;
  billing_interval: "month" | "year" | null; current_period_end: string | null; cancel_at_period_end: boolean;
  past_due_since: string | null; auto_suspended_at: string | null; cutoff_warning_sent_at: string | null;
}>;

/**
 * What a subscription change means for the client record. Plan and seats follow the AdFlo plan prices (included seats plus
 * any extra-seat quantity); the client is active while Stripe says active, trialing or past due (a missed payment does not switch service
 * off at once: the daily cut-off job does that after 72 hours, see `cutoffDue`), and cancelled once the subscription ends. Anything unrecognised is left alone.
 */
export function patchFromSubscription(sub: SubLike, cfg: PriceConfig): ClientPatch {
  const items = sub.items?.data ?? [];
  const isStandard = (id: string) => !!id && (id === cfg.standardMonthly || id === cfg.standardAnnual);
  const planItem = items.find((i) => i.price.id === cfg.monthly || i.price.id === cfg.annual || isStandard(i.price.id));
  const edition = planItem && isStandard(planItem.price.id) ? STANDARD_PLAN : AI_PLAN;
  const extra = cfg.extraSeat ? items.filter((i) => i.price.id === cfg.extraSeat).reduce((n, i) => n + (i.quantity ?? 0), 0) : 0;
  const end = sub.current_period_end ?? planItem?.current_period_end ?? items[0]?.current_period_end;
  const interval = planItem ? (planItem.price.id === cfg.annual || planItem.price.id === cfg.standardAnnual ? "year" : "month") : null;
  const patch: ClientPatch = {
    stripe_customer_id: typeof sub.customer === "string" ? sub.customer : sub.customer.id,
    stripe_subscription_id: sub.id,
    billing_status: sub.status,
    billing_interval: interval,
    current_period_end: end ? new Date(end * 1000).toISOString() : null,
    cancel_at_period_end: !!sub.cancel_at_period_end,
  };
  if (planItem) { patch.plan = edition.name; patch.seats_limit = edition.seatsIncluded + extra; }
  if (["active", "trialing", "past_due"].includes(sub.status)) patch.status = "active";
  else if (["canceled", "incomplete_expired"].includes(sub.status)) patch.status = "cancelled";
  return patch;
}

/** A suspended client stays suspended until staff lift it, whatever Stripe says. (Payment recovering lifts an automatic cut-off: see `applyBillingRules`.) */
export function applyStatusRule(patch: ClientPatch, current: string): ClientPatch {
  if (current === "suspended" && patch.status) { const { status: _drop, ...rest } = patch; void _drop; return rest; }
  return patch;
}

/** Hours without payment before service is cut off. */
export const CUTOFF_HOURS = 72;
/** Stripe statuses that mean a payment is outstanding. */
export const LAPSED_STATUSES = ["past_due", "unpaid"] as const;
const lapsed = (status: string) => (LAPSED_STATUSES as readonly string[]).includes(status);
const healthy = (status: string) => status === "active" || status === "trialing";

export interface ClientBilling { status: string; past_due_since: string | null; auto_suspended_at: string | null }

/**
 * What a subscription change means for the 72-hour cut-off clock, on top of the plain patch. The clock starts when the
 * subscription first goes past due or unpaid and keeps its start while it stays that way; it clears when payment is healthy again.
 * If the client was cut off automatically and payment has recovered, service is switched back on. A client suspended by staff
 * is never switched back on by a payment: `auto_suspended_at` is only set by the cut-off job.
 */
export function applyBillingRules(patch: ClientPatch, current: ClientBilling, now: Date = new Date()): ClientPatch {
  const status = patch.billing_status ?? "";
  const out: ClientPatch = applyStatusRule(patch, current.status);
  if (lapsed(status)) {
    if (!current.past_due_since) out.past_due_since = now.toISOString();
  } else if (healthy(status)) {
    out.past_due_since = null;
    out.auto_suspended_at = null;
    out.cutoff_warning_sent_at = null;
    if (current.status === "suspended" && current.auto_suspended_at) out.status = "active";
  }
  return out;
}

/** Whether a client has gone the full cut-off period without paying and has not already been cut off. */
export function cutoffDue(c: { status: string; billing_status: string | null; past_due_since: string | null; auto_suspended_at: string | null }, now: Date = new Date()): boolean {
  if (c.status !== "active" || c.auto_suspended_at || !c.past_due_since || !lapsed(c.billing_status ?? "")) return false;
  const since = Date.parse(c.past_due_since);
  return Number.isFinite(since) && now.getTime() - since >= CUTOFF_HOURS * 3_600_000;
}

/** The label shown to people for a Stripe subscription status. */
export const BILLING_LABEL: Record<string, string> = {
  active: "Active", trialing: "Trial", past_due: "Payment overdue", unpaid: "Unpaid", canceled: "Cancelled", incomplete: "Waiting for payment", incomplete_expired: "Expired", paused: "Paused",
};

/** Whether the overdue warning is due: lapsed for the warning period, still inside the cut-off period, and not warned yet. */
export function warningDue(c: { status: string; billing_status: string | null; past_due_since: string | null; auto_suspended_at: string | null; cutoff_warning_sent_at: string | null }, warnAfterHours: number, now: Date = new Date()): boolean {
  if (c.status !== "active" || c.auto_suspended_at || c.cutoff_warning_sent_at || !c.past_due_since || !lapsed(c.billing_status ?? "")) return false;
  const since = Date.parse(c.past_due_since);
  if (!Number.isFinite(since)) return false;
  const hours = (now.getTime() - since) / 3_600_000;
  return hours >= warnAfterHours && hours < CUTOFF_HOURS;
}
