import { secretMatches } from "@/app/api/maintenance/cleanup-uploads/route";
import { recordJobRun } from "@/lib/control/job-runs";
import { sendMail } from "@/lib/mail/onboarding";
import { ONBOARDING_FROM_DEFAULT } from "@/lib/mail/onboarding-email";
import { INVITATION_CLOSES, INVITATION_OPENS, POSTAL_ADDRESS_ENV, launchInvitationEmail } from "@/lib/marketing/launch-invitation";
import { UNSUBSCRIBE_SECRET_ENV, unsubscribeUrl } from "@/lib/marketing/unsubscribe";
import { isUnsubscribed } from "@/lib/marketing/unsubscribe-store";
import { CANONICAL_ORIGIN } from "@/lib/site-url";
import { createServiceSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const reply = (body: unknown, status: number) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
/** Stops starting new emails well before the function is cut off. The next day's run picks up the rest. */
const TIME_BUDGET_MS = 240_000;
const MAX_PER_RUN = 500;

/**
 * Daily job (Vercel Cron): from January 15, 2027 it emails each person on the launch list their free trial invitation, once.
 * Before that day it only reports how many are waiting and whether anything is missing, so Monitoring shows a gap early.
 * It sends nothing unless the mailbox, the unsubscribe secret and the mailing address are set and sign-up is open (a closed
 * sign-up would make the invitation's link refuse people). Each row is claimed before sending, so a rerun never sends twice.
 * People who unsubscribed or already have an account are skipped. Protected by CRON_SECRET. `?dry=1` only counts.
 */
async function run(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return reply({ ok: false, error: "Not configured." }, 503);
  const bearer = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? null;
  if (!secretMatches(bearer ?? req.headers.get("x-cron-secret"), secret)) return reply({ ok: false, error: "Unauthorized." }, 401);
  const admin = createServiceSupabase();
  if (!admin) return reply({ ok: false, error: "Not configured." }, 503);
  const dry = new URL(req.url).searchParams.get("dry") === "1";
  const now = Date.now();
  const record = (ok: boolean, detail: string) => (dry ? Promise.resolve() : recordJobRun("launch-invitation", ok, detail));

  if (now >= INVITATION_CLOSES) {
    await record(true, "Finished: the launch invitations were for January 2027.");
    return reply({ ok: true, dry, finished: true }, 200);
  }

  const { data: waiting, error, count } = await admin.from("launch_list_signups")
    .select("id, email", { count: "exact" }).is("invitation_sent_at", null).order("created_at").limit(MAX_PER_RUN);
  if (error) { await record(false, "Could not read the launch list."); return reply({ ok: false, error: "Could not read the launch list." }, 500); }
  const total = count ?? waiting?.length ?? 0;

  const postalAddress = (process.env[POSTAL_ADDRESS_ENV] ?? "").trim();
  const unsubscribeSecret = process.env[UNSUBSCRIBE_SECRET_ENV];
  const { data: open } = await admin.rpc("signup_is_open");
  const missing = [
    !(process.env.SMTP_USER && process.env.SMTP_PASSWORD) && "SMTP_USER and SMTP_PASSWORD",
    !unsubscribeUrl("check@example.com", unsubscribeSecret, CANONICAL_ORIGIN) && UNSUBSCRIBE_SECRET_ENV,
    !postalAddress && POSTAL_ADDRESS_ENV,
    open !== true && "open sign-up",
  ].filter(Boolean).join(", ");

  if (dry || now < INVITATION_OPENS || missing) {
    const due = now >= INVITATION_OPENS;
    await record(!missing, missing ? `${total} waiting. ${due ? "Not sent" : "Cannot send on January 15"} until this is set: ${missing}.` : `${total} waiting for January 15.`);
    return reply({ ok: !missing, dry, due, waiting: total, missing: missing || null }, 200);
  }

  const { data: clients, error: clientsError } = await admin.from("clients").select("owner_email");
  if (clientsError) { await record(false, "Could not check who already has an account."); return reply({ ok: false, error: "Could not load accounts." }, 500); }
  const haveAccount = new Set((clients ?? []).map((c: { owner_email: string | null }) => (c.owner_email ?? "").trim().toLowerCase()));

  const from = process.env.ONBOARDING_FROM || ONBOARDING_FROM_DEFAULT;
  let sent = 0, skipped = 0, failed = 0;
  for (const row of (waiting ?? []) as { id: string; email: string }[]) {
    if (Date.now() - now > TIME_BUDGET_MS) break;
    const email = row.email.trim().toLowerCase();
    // Left for another run rather than marked: an unreadable unsubscribe list also reads as "unsubscribed".
    if (haveAccount.has(email) || (await isUnsubscribed(email))) { skipped++; continue; }
    // Claimed first: only one run can set it, so only one run sends.
    const { data: claimed, error: claimError } = await admin.from("launch_list_signups")
      .update({ invitation_sent_at: new Date().toISOString() }).eq("id", row.id).is("invitation_sent_at", null).select("id");
    if (claimError) { failed++; continue; }
    if (!claimed?.length) continue;
    try {
      const unsubscribeLink = unsubscribeUrl(email, unsubscribeSecret, CANONICAL_ORIGIN)!;
      await sendMail({ from, to: email, ...launchInvitationEmail({ signupUrl: `${CANONICAL_ORIGIN}/signup`, unsubscribeLink, postalAddress }) });
      sent++;
    } catch {
      failed++;
      await admin.from("launch_list_signups").update({ invitation_sent_at: null }).eq("id", row.id);
    }
  }
  await record(failed === 0, `${sent} invited, ${skipped} skipped (unsubscribed or already signed up), ${failed} failed, ${Math.max(0, total - sent - skipped)} still waiting.`);
  // Counts only: no names or addresses are returned or logged.
  return reply({ ok: true, dry, sent, skipped, failed }, 200);
}

export const GET = run;
export const POST = run;
