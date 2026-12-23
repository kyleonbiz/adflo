import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { staffNext } from "@/lib/control/login";

export const dynamic = "force-dynamic";

/**
 * Where the emailed staff sign-in link lands. It trades the one-time code for a staff session (the staff cookie, because this path is
 * in the Control center), then sends the person on. The Control center still checks that they are staff and asks for the two-factor
 * code, so the link alone never opens anything.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = staffNext(url.searchParams.get("next"));
  if (code) {
    const supabase = await createServerSupabase();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, url.origin));
  }
  return NextResponse.redirect(new URL("/control/login?link=expired", url.origin));
}
