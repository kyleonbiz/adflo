import type Stripe from "stripe";
import { getStripe } from "@/lib/billing/server";
import { applyBillingRules, patchFromSubscription, priceConfig, type ClientBilling, type SubLike } from "@/lib/billing/sync";
import { createServiceSupabase } from "@/lib/supabase/server";
import { cancellationRequested, formatMoney, paymentDeclined, paymentReceived, subscriptionEnded, subscriptionStarted } from "@/lib/discord/events";
import { notifyStaff } from "@/lib/discord/notify";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

type AdminDb = NonNullable<ReturnType<typeof createServiceSupabase>>;

/** The company a Stripe customer belongs to, for staff notices. Never a name we cannot match. */
async function companyFor(customer: string | null | undefined, admin: AdminDb): Promise<string> {
  const found = customer ? await admin.from("clients").select("name").eq("stripe_customer_id", customer).maybeSingle() : { data: null };
  return found.data?.name ?? "A client not matched to a company";
}
const customerId = (c: string | { id: string } | null | undefined) => (typeof c === "string" ? c : c?.id ?? null);
const money = (inv: Stripe.Invoice, minor: number) => formatMoney(minor, inv.currency);

/** Tells staff a payment was declined. Names only what staff need to act: the company, the amount and the retry. */
async function announceDeclined(inv: Stripe.Invoice, admin: AdminDb) {
  const nextTry = inv.next_payment_attempt ? new Date(inv.next_payment_attempt * 1000).toISOString().slice(0, 10) : null;
  await notifyStaff(paymentDeclined({ company: await companyFor(customerId(inv.customer), admin), amount: money(inv, inv.amount_due), attempt: inv.attempt_count ?? 1, nextTry }));
}

/** Tells staff a payment came in. A zero-amount invoice (a trial start) is not news. */
async function announcePaid(inv: Stripe.Invoice, admin: AdminDb) {
  if (!inv.amount_paid) return;
  await notifyStaff(paymentReceived({ company: await companyFor(customerId(inv.customer), admin), amount: money(inv, inv.amount_paid) }));
}

/**
 * Stripe calls this when a subscription starts, changes or ends. The signature is checked against STRIPE_WEBHOOK_SECRET
 * before anything is read, each event is applied once, and only the client's billing fields, plan, seats and
 * status change. Not behind sign-in: Stripe is the caller, and the signature is the proof.
 */
export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const admin = createServiceSupabase();
  if (!secret || !process.env.STRIPE_SECRET_KEY || !admin) return reply(503, { ok: false, error: "Not configured." });
  const signature = req.headers.get("stripe-signature");
  if (!signature) return reply(400, { ok: false, error: "Missing signature." });
  const raw = await req.text();
  let event: Stripe.Event;
  try { event = getStripe().webhooks.constructEvent(raw, signature, secret); } catch { return reply(400, { ok: false, error: "Bad signature." }); }

  // Already handled? (Stripe retries.) The insert fails on a repeat id.
  const seen = await admin.from("stripe_events").insert({ id: event.id, type: event.type });
  if (seen.error) return seen.error.code === "23505" ? reply(200, { ok: true, duplicate: true }) : reply(500, { ok: false, error: "Could not record event." });

  try {
    let sub: SubLike | null = null;
    let clientId: string | undefined;
    if (event.type === "checkout.session.completed") {
      const s = event.data.object as Stripe.Checkout.Session;
      if (s.mode !== "subscription" || !s.subscription) return reply(200, { ok: true, ignored: true });
      clientId = s.client_reference_id ?? s.metadata?.client_id ?? undefined;
      sub = (await getStripe().subscriptions.retrieve(typeof s.subscription === "string" ? s.subscription : s.subscription.id)) as unknown as SubLike;
    } else if (["customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted"].includes(event.type)) {
      const s = event.data.object as Stripe.Subscription;
      clientId = s.metadata?.client_id || undefined;
      sub = s as unknown as SubLike;
    } else if (event.type === "invoice.payment_failed" || event.type === "invoice.paid") {
      // Payments are only announced to staff; the cut-off rules are unchanged and run on their own schedule.
      const inv = event.data.object as Stripe.Invoice;
      if (event.type === "invoice.paid") await announcePaid(inv, admin);
      else await announceDeclined(inv, admin);
      return reply(200, { ok: true, notified: true });
    } else {
      return reply(200, { ok: true, ignored: true });
    }

    const customer = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
    const found = clientId
      ? await admin.from("clients").select("id, name, status, past_due_since, auto_suspended_at").eq("id", clientId).maybeSingle()
      : await admin.from("clients").select("id, name, status, past_due_since, auto_suspended_at").eq("stripe_customer_id", customer).maybeSingle();
    if (!found.data) return reply(200, { ok: true, unmatched: true });
    const patch = applyBillingRules(patchFromSubscription(sub, priceConfig()), found.data as ClientBilling);
    const { error } = await admin.from("clients").update(patch).eq("id", found.data.id);
    if (error) {
      await admin.from("stripe_events").delete().eq("id", event.id); // let Stripe retry
      return reply(500, { ok: false, error: "Could not update the client." });
    }
    const company = found.data.name ?? "A client";
    if (event.type === "checkout.session.completed") await notifyStaff(subscriptionStarted({ company }));
    if (event.type === "customer.subscription.deleted") await notifyStaff(subscriptionEnded({ company }));
    if (event.type === "customer.subscription.updated") {
      // Cancelling at the end of the period arrives as an update: flagged only when that setting is newly switched on.
      const s = event.data.object as Stripe.Subscription;
      const prev = (event.data as { previous_attributes?: Record<string, unknown> }).previous_attributes ?? {};
      if (s.cancel_at_period_end && "cancel_at_period_end" in prev) {
        const endsOn = s.cancel_at ? new Date(s.cancel_at * 1000).toISOString().slice(0, 10) : null;
        await notifyStaff(cancellationRequested({ company, endsOn }));
      }
    }
    return reply(200, { ok: true });
  } catch {
    await admin.from("stripe_events").delete().eq("id", event.id);
    return reply(500, { ok: false, error: "Could not handle the event." });
  }
}
