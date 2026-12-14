import { NextResponse } from "next/server";
import { WORKSPACE_COOKIE, cleanWorkspaceId } from "@/lib/dms/memberships";
import { sameOrigin } from "@/lib/dms/server/respond";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { createServerSupabase } from "@/lib/supabase/server";

const MESSAGES: Record<string, string> = {
  last_owner: "You are the only owner of this workspace. Make someone else an owner first, then leave.",
  not_found: "You are not a member of that workspace any more.",
};

/**
 * Removes the signed-in person from one workspace. Their share links there are revoked, as when an admin removes them.
 * The only owner cannot leave. The database does the checks.
 */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ ok: false, error: { code: "forbidden", message: "Cross-origin request blocked." } }, { status: 403 });
  const body = (await request.json().catch(() => null)) as { workspaceId?: unknown } | null;
  const id = cleanWorkspaceId(typeof body?.workspaceId === "string" ? body.workspaceId : null);
  if (!id || !getSupabaseEnv()) return NextResponse.json({ ok: false, error: { code: "invalid", message: "Choose a workspace to leave." } }, { status: 400 });

  const supabase = await createServerSupabase();
  const { data: user } = await supabase.auth.getUser();
  if (!user.user) return NextResponse.json({ ok: false, error: { code: "unauthenticated", message: "Please sign in." } }, { status: 401 });
  const { error } = await supabase.rpc("dms_leave_workspace", { p_workspace: id });
  if (error) {
    const code = Object.keys(MESSAGES).find((k) => error.message.includes(k)) ?? "internal";
    return NextResponse.json({ ok: false, error: { code, message: MESSAGES[code] ?? "Could not leave the workspace. Try again." } }, { status: code === "internal" ? 500 : 409 });
  }
  const res = NextResponse.json({ ok: true, data: { workspaceId: id } });
  res.cookies.delete(WORKSPACE_COOKIE); // the next visit opens the oldest workspace they still belong to
  return res;
}
