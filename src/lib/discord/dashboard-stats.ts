import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { DashboardStats } from "./dashboard";

const DAY = 86_400_000;

/**
 * Counts for the dashboard card, read with the service role. Each figure is a count only. A count that fails reads as 0
 * (the card then shows a low number rather than failing the whole update), so an error is logged by the caller, not hidden.
 */
export async function loadDashboardStats(db: SupabaseClient, now = new Date()): Promise<DashboardStats> {
  const weekAgo = new Date(now.getTime() - 7 * DAY).toISOString();
  const weekAhead = new Date(now.getTime() + 7 * DAY).toISOString();
  const nowIso = now.toISOString();
  const count = async (q: PromiseLike<{ count: number | null; error: unknown }>) => {
    const { count: n, error } = await q;
    return error ? 0 : (n ?? 0);
  };
  const paying = ["active", "trialing", "past_due"];
  const [openSupport, trialsActive, trialsEndingWeek, signupsWeek, launchListTotal, payingClients, invoicesPaidWeek, paymentsDeclinedWeek, subscriptionsEndedWeek] = await Promise.all([
    count(db.from("support_tickets").select("id", { count: "exact", head: true }).eq("status", "open")),
    count(db.from("clients").select("id", { count: "exact", head: true }).eq("self_serve", true).eq("status", "trial").is("stripe_subscription_id", null)),
    count(db.from("clients").select("id", { count: "exact", head: true }).eq("self_serve", true).eq("status", "trial").is("stripe_subscription_id", null).gte("trial_ends_at", nowIso).lte("trial_ends_at", weekAhead)),
    count(db.from("clients").select("id", { count: "exact", head: true }).eq("self_serve", true).gte("created_at", weekAgo)),
    count(db.from("launch_list_signups").select("id", { count: "exact", head: true })),
    count(db.from("clients").select("id", { count: "exact", head: true }).not("stripe_subscription_id", "is", null).in("billing_status", paying)),
    count(db.from("stripe_events").select("id", { count: "exact", head: true }).eq("type", "invoice.paid").gte("received_at", weekAgo)),
    count(db.from("stripe_events").select("id", { count: "exact", head: true }).eq("type", "invoice.payment_failed").gte("received_at", weekAgo)),
    count(db.from("stripe_events").select("id", { count: "exact", head: true }).eq("type", "customer.subscription.deleted").gte("received_at", weekAgo)),
  ]);
  return { openSupport, trialsActive, trialsEndingWeek, signupsWeek, launchListTotal, payingClients, invoicesPaidWeek, paymentsDeclinedWeek, subscriptionsEndedWeek };
}
