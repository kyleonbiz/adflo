import { findStaff } from "@/lib/control/gate";
import { buildCard } from "@/lib/facebook/queue";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { createServerSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Staff only: the picture a post will go out with, so it can be checked before it is approved. Made the same way as at publishing. */
export async function GET(req: Request) {
  const none = (status: number) => new Response(null, { status, headers: { "cache-control": "no-store" } });
  if (!getSupabaseEnv()) return none(503);
  const supabase = await createServerSupabase();
  if (!(await findStaff(supabase))) return none(404);
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!/^[0-9a-f-]{36}$/.test(id)) return none(400);
  const { data } = await supabase.from("facebook_posts").select("id, body, card").eq("id", id).maybeSingle();
  if (!data) return none(404);
  try {
    const { png } = await buildCard(supabase, { id: data.id as string, body: data.body as string, card: data.card });
    return new Response(png as BodyInit, { headers: { "content-type": "image/png", "cache-control": "private, no-store" } });
  } catch {
    return none(502);
  }
}
