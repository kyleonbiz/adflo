import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { safeNext } from "@/lib/safe-redirect";

/** Completes email-confirmation / OAuth code exchange. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  // A confirmation with no `next` (or one the allow-list dropped) goes to set-up: /start accepts any invitation for this
  // email and then opens the dashboard, so a new or invited person is never dropped on the dashboard first.
  const next = safeNext(url.searchParams.get("next"), "/start");
  if (code) {
    const supabase = await createServerSupabase();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, url.origin));
  }
  return NextResponse.redirect(new URL("/login?error=callback", url.origin));
}
