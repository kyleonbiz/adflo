import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createServerSupabase, createServiceSupabase } from "@/lib/supabase/server";

export interface InboxCaller { supabase: SupabaseClient; admin: SupabaseClient; userId: string; workspaceId: string; role: string }

const reply = (body: unknown, status: number) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
export const json = reply;

/**
 * Who is asking, for the Inbox routes: a signed-in member of a workspace who can edit (the inbox holds mail from outside, so
 * read-only members do not see it), from our own site. Returns the caller, or the response to send instead.
 */
export async function inboxCaller(req: Request): Promise<InboxCaller | Response> {
  if (req.headers.get("sec-fetch-site") === "cross-site") return reply({ ok: false, error: "Forbidden." }, 403);
  const origin = req.headers.get("origin");
  if (origin) {
    try { if (new URL(origin).host !== req.headers.get("host")) return reply({ ok: false, error: "Forbidden." }, 403); }
    catch { return reply({ ok: false, error: "Forbidden." }, 403); }
  }
  const supabase = await createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return reply({ ok: false, error: "Sign in first." }, 401);
  const admin = createServiceSupabase();
  if (!admin) return reply({ ok: false, error: "The inbox is not set up yet." }, 503);
  const { data: m } = await supabase.from("workspace_members").select("workspace_id, role").eq("user_id", auth.user.id).order("created_at", { ascending: true }).limit(1).maybeSingle();
  const member = m as { workspace_id?: string; role?: string } | null;
  if (!member?.workspace_id) return reply({ ok: false, error: "You do not belong to a workspace yet." }, 403);
  if (!["editor", "admin", "owner"].includes(member.role ?? "")) return reply({ ok: false, error: "Only people who can edit can use the inbox." }, 403);
  return { supabase, admin, userId: auth.user.id, workspaceId: member.workspace_id, role: member.role! };
}
