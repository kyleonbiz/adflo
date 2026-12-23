import type { SupabaseClient } from "@supabase/supabase-js";
import { buildButtonClicks, buildFunnel, type ButtonClicks, type FunnelEvent, type FunnelStep } from "./events";

/** A new trial starts with this many example records (3 licenses and 2 vendors), which do not count as the owner's own. */
const EXAMPLE_RECORDS = 5;

/**
 * The funnel for the last `days` days, read with the service role: the public counters, plus the later steps taken from the
 * trial accounts themselves. Returns null if the database cannot be read (for instance before the migration is applied).
 */
export async function loadFunnel(admin: SupabaseClient, days = 30, now = new Date()): Promise<FunnelStep[] | null> {
  const since = new Date(now.getTime() - days * 86_400_000);
  const sinceDay = since.toISOString().slice(0, 10);
  const [counters, clients] = await Promise.all([
    admin.from("funnel_counts").select("event, n").gte("day", sinceDay),
    admin.from("clients").select("workspace_id, stripe_subscription_id, billing_status").eq("self_serve", true).gte("created_at", since.toISOString()),
  ]);
  if (counters.error || clients.error) return null;
  const counts: Partial<Record<FunnelEvent, number>> = {};
  for (const r of (counters.data ?? []) as { event: FunnelEvent; n: number }[]) counts[r.event] = (counts[r.event] ?? 0) + Number(r.n);
  const rows = (clients.data ?? []) as { workspace_id: string | null; stripe_subscription_id: string | null; billing_status: string | null }[];
  const workspaces = rows.map((r) => r.workspace_id).filter((x): x is string => !!x);
  let withOwn = new Set<string>();
  if (workspaces.length) {
    const [docs, recs] = await Promise.all([
      admin.from("documents").select("workspace_id").in("workspace_id", workspaces).is("deleted_at", null).eq("status", "ready").limit(5000),
      admin.from("workspace_records").select("workspace_id").in("workspace_id", workspaces).limit(20000),
    ]);
    if (!docs.error) withOwn = new Set((docs.data ?? []).map((d: { workspace_id: string }) => d.workspace_id));
    if (!recs.error) {
      const per = new Map<string, number>();
      for (const r of (recs.data ?? []) as { workspace_id: string }[]) per.set(r.workspace_id, (per.get(r.workspace_id) ?? 0) + 1);
      for (const [w, n] of per) if (n > EXAMPLE_RECORDS) withOwn.add(w);
    }
  }
  const paid = rows.filter((r) => !!r.stripe_subscription_id && ["active", "trialing", "past_due"].includes(r.billing_status ?? "")).length;
  return buildFunnel({ counts, trialsStarted: rows.length, addedRecords: rows.filter((r) => r.workspace_id && withOwn.has(r.workspace_id)).length, paid });
}

/** Made-up figures for the Control center's sample mode. */
export const SAMPLE_FUNNEL: FunnelStep[] = buildFunnel({ counts: { visit: 1240, demo_open: 310, signup_view: 140 }, trialsStarted: 52, addedRecords: 31, paid: 9 });

/** How often each website button was pressed in the last `days` days. Null if the counters cannot be read. */
export async function loadButtonClicks(admin: SupabaseClient, days = 30, now = new Date()): Promise<ButtonClicks[] | null> {
  const sinceDay = new Date(now.getTime() - days * 86_400_000).toISOString().slice(0, 10);
  const { data, error } = await admin.from("funnel_counts").select("event, n").gte("day", sinceDay);
  if (error) return null;
  const counts: Record<string, number> = {};
  for (const r of (data ?? []) as { event: string; n: number }[]) counts[r.event] = (counts[r.event] ?? 0) + Number(r.n);
  return buildButtonClicks(counts);
}

export const SAMPLE_BUTTONS: ButtonClicks[] = buildButtonClicks({ cta_hero: 96, cta_demo: 61, cta_nav: 38, cta_band: 44, cta_tour: 12, cta_pricing_standard: 21, cta_pricing_ai: 33, cta_sticky: 27, cta_sales: 9 });
