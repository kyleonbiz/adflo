import { NextResponse } from "next/server";
import { WORKSPACE_COOKIE, cleanWorkspaceId } from "@/lib/dms/memberships";
import { sameOrigin } from "@/lib/dms/server/respond";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { createServerSupabase } from "@/lib/supabase/server";

/**
 * Makes one of the person's workspaces the current one. Only a workspace they belong to is accepted; anything else
 * simply leaves the current workspace as it is. Redirects back to the app either way.
 */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return new Response("Cross-origin request blocked.", { status: 403 });
  const form = await request.formData().catch(() => null);
  const id = cleanWorkspaceId(form?.get("workspaceId") as string | null);
  const back = NextResponse.redirect(new URL("/app", request.url), { status: 303 });
  if (!id || !getSupabaseEnv()) return back;

  const supabase = await createServerSupabase();
  const { data: user } = await supabase.auth.getUser();
  if (!user.user) return NextResponse.redirect(new URL("/login", request.url), { status: 303 });
  const { data } = await supabase.rpc("dms_my_workspaces");
  const belongs = ((data ?? []) as { workspace_id: string }[]).some((w) => w.workspace_id === id);
  if (belongs) {
    back.cookies.set(WORKSPACE_COOKIE, id, {
      path: "/", httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 60 * 60 * 24 * 365,
    });
  }
  return back;
}
