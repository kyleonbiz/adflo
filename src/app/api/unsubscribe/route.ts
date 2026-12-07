import { NextResponse } from "next/server";
import { sameOrigin } from "@/lib/dms/server/respond";
import { isEmail, normalizeEmail, tokenMatches, UNSUBSCRIBE_SECRET_ENV } from "@/lib/marketing/unsubscribe";
import { recordUnsubscribe } from "@/lib/marketing/unsubscribe-store";

export const dynamic = "force-dynamic";

/**
 * Public: the Unsubscribe button on /unsubscribe. The address and token come from the link in the email; a wrong token
 * changes nothing. Redirects back to the page with the result, so the form works without JavaScript.
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return new NextResponse("Cross-origin request blocked.", { status: 403 });
  const form = await req.formData().catch(() => null);
  const email = normalizeEmail(String(form?.get("email") ?? ""));
  const token = form?.get("t");
  const secret = process.env[UNSUBSCRIBE_SECRET_ENV];
  const ok = isEmail(email) && tokenMatches(email, token, secret) && (await recordUnsubscribe(email));
  return NextResponse.redirect(new URL(ok ? "/unsubscribe?status=done" : "/unsubscribe?status=error", req.url), 303);
}
