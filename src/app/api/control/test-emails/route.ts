import { NextResponse } from "next/server";
import { cutoffEmail } from "@/lib/billing/cutoff-email";
import { fail, staffRoute } from "@/lib/control/api";
import { POSTAL_ADDRESS_ENV, launchInvitationEmail } from "@/lib/marketing/launch-invitation";
import { onboardingMailReady, sendOnboardingEmail } from "@/lib/mail/onboarding";
import { siteOrigin } from "@/lib/site-url";

export const dynamic = "force-dynamic";

/**
 * Staff only (any role): emails the signed-in staff member their own copy of the two payment emails and the launch list invitation,
 * filled with sample details, so they can see them in a real inbox. It only ever sends to the staff member's own address, never to a client.
 */
export function POST(req: Request) {
  return staffRoute(req, async ({ staff }) => {
    if (!onboardingMailReady()) return fail(503, "mail_not_configured", "Email is not set up (SMTP_USER and SMTP_PASSWORD).");
    if (!staff.email) return fail(400, "no_email", "Your staff record has no email address.");
    const sample = { company: "Sample Roofing Co.", ownerName: "Sam Sample", billingUrl: `${siteOrigin(req.url)}/app/billing` };
    try {
      for (const kind of ["warning", "paused"] as const) {
        const m = cutoffEmail(kind, sample);
        await sendOnboardingEmail({ to: staff.email, subject: `[Test] ${m.subject}`, text: m.text, html: m.html });
      }
      const origin = siteOrigin(req.url);
      const invite = launchInvitationEmail({ signupUrl: `${origin}/signup`, unsubscribeLink: `${origin}/unsubscribe`, postalAddress: process.env[POSTAL_ADDRESS_ENV]?.trim() || "[mailing address not set yet]" });
      await sendOnboardingEmail({ to: staff.email, ...invite, subject: `[Test] ${invite.subject}` });
    } catch {
      return fail(502, "send_failed", "The email could not be sent. Check the mailbox settings.");
    }
    return NextResponse.json({ ok: true, sentTo: staff.email, count: 3 });
  }, "billing");
}
