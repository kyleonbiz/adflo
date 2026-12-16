import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { safeNext } from "@/lib/safe-redirect";
import { emailConfirmed } from "@/lib/discord/events";
import { notifyStaff } from "@/lib/discord/notify";

/** Completes email-confirmation / OAuth code exchange. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  // A confirmation with no `next` (or one the allow-list dropped) goes to set-up: /start accepts any invitation for this
  // email and then opens the dashboard, so a new or invited person is never dropped on the dashboard first.
  const next = safeNext(url.searchParams.get("next"), "/start");
  if (code) {
    const supabase = await createServerSupabase();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      // Only a just-confirmed address is news (a sign-in or reset from long ago is not).
      const user = data?.user;
      const confirmedAt = user?.email_confirmed_at ? Date.parse(user.email_confirmed_at) : NaN;
      if (user?.email && Date.now() - confirmedAt < 5 * 60_000) await notifyStaff(emailConfirmed({ email: user.email }));
      return NextResponse.redirect(new URL(next, url.origin));
    }
  }
  return NextResponse.redirect(new URL("/login?error=callback", url.origin));
}
