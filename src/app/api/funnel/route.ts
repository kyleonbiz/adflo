import { NextResponse } from "next/server";
import { isFunnelEvent } from "@/lib/funnel/events";
import { checkRateShared } from "@/lib/dms/server/rate-limit";
import { readSmallJson, sameOrigin } from "@/lib/dms/server/respond";
import { createServiceSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** Always 204: a visitor's browser must never log an error because a count was skipped. */
const done = () => new NextResponse(null, { status: 204, headers: { "cache-control": "no-store" } });

/**
 * Public: counts one anonymous step ("visit", "demo_open", "signup_view") on today's tally. Nothing about the visitor is stored,
 * not even their address (it is only used in memory to slow down floods). Counting can never break a page, so a refusal or a failure is silent (always 204, nothing is counted).
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return done();
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  if (!(await checkRateShared(ip, { name: "funnel", max: 30, windowMs: 10 * 60_000 })).ok) return done();
  const body = await readSmallJson(req);
  const event = body && typeof body === "object" ? (body as Record<string, unknown>).event : null;
  if (!isFunnelEvent(event)) return done();
  const admin = createServiceSupabase();
  if (admin) await admin.rpc("funnel_bump", { p_event: event }).then(() => undefined, () => undefined);
  return done();
}
