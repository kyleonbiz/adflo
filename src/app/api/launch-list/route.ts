import nodemailer from "nodemailer";
import { NextResponse } from "next/server";
import { checkRateShared } from "@/lib/dms/server/rate-limit";
import { readSmallJson, sameOrigin } from "@/lib/dms/server/respond";
import { CANONICAL_ORIGIN } from "@/lib/site-url";
import { createServiceSupabase } from "@/lib/supabase/server";
import { UNSUBSCRIBE_SECRET_ENV, unsubscribeUrl } from "@/lib/marketing/unsubscribe";
import { launchListConfirmationText, launchListText, parseLaunchList, type LaunchListSignup } from "@/lib/marketing/launch-list";
import { TOO_FAST_MESSAGE, filledTooFast, floodLevel } from "@/lib/marketing/spam-guard";
import { launchListSignup } from "@/lib/discord/events";
import { notifyStaff } from "@/lib/discord/notify";

export const dynamic = "force-dynamic";

const reply = (status: number, body: Record<string, unknown>) => NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });

function transport() {
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASSWORD;
  if (!user || !pass) return null;
  return { user, mail: nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user, pass } }) };
}

/** Each step after the save is best-effort: a failed email or sheet update must not lose the sign-up. */
async function afterSave(s: LaunchListSignup) {
  await notifyStaff(launchListSignup({ email: s.email, name: s.name, role: s.role }));
  const smtp = transport();
  if (smtp) {
    const from = process.env.DEMO_REQUEST_FROM || `AdFlo <${smtp.user}>`;
    const unsubscribe = unsubscribeUrl(s.email, process.env[UNSUBSCRIBE_SECRET_ENV], CANONICAL_ORIGIN);
    await smtp.mail.sendMail({
      from,
      to: s.email,
      subject: "You're on the AdFlo launch list",
      text: launchListConfirmationText(unsubscribe),
    }).catch((err) => console.error("launch-list confirmation email failed", err));
    await smtp.mail.sendMail({
      from,
      to: process.env.LAUNCH_LIST_TO || "sales@adflo.pro",
      replyTo: s.email,
      subject: `AdFlo launch list: ${s.email}`,
      text: launchListText(s),
    }).catch((err) => console.error("launch-list sales notice failed", err));
  }

  const sheet = process.env.LAUNCH_LIST_SHEET_URL;
  if (sheet) {
    await fetch(sheet, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: s.email, name: s.name, role: s.role, signedUpAt: new Date().toISOString() }),
      redirect: "follow",
    }).catch((err) => console.error("launch-list sheet update failed", err));
  }
}

/**
 * Public: the /launch page. Each sign-up is saved to the launch_list_signups table (the master list). A new sign-up gets a
 * confirmation email, the sales inbox is told, and the row is copied to the Google Sheet at LAUNCH_LIST_SHEET_URL if set.
 * Needs SUPABASE_SERVICE_ROLE_KEY to save.
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return reply(403, { ok: false, error: "Cross-origin request blocked." });
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  if (!(await checkRateShared(ip, { name: "launch-list", max: 5, windowMs: 10 * 60_000 })).ok) return reply(429, { ok: false, error: "Too many requests. Please wait a few minutes and try again." });

  const raw = await readSmallJson(req);
  // Hidden field a person never fills in; bots do. Pretend it worked.
  if (raw && typeof raw === "object" && (raw as Record<string, unknown>).website) return reply(200, { ok: true });
  if (filledTooFast(raw)) return reply(429, { ok: false, error: TOO_FAST_MESSAGE });
  const parsed = parseLaunchList(raw);
  if (!parsed.ok) return reply(400, { ok: false, error: "Check the highlighted fields.", fields: parsed.errors });

  const db = createServiceSupabase();
  if (!db) return reply(503, { ok: false, error: "The launch list is not switched on yet." });
  const s = parsed.value;

  // A flood of fake sign-ups must not become a flood of emails to strangers and to sales. This count is read from the database,
  // so it holds across every server instance without any extra service. Past the first limit the sign-up is kept, nothing is sent.
  const since = new Date(Date.now() - 60 * 60_000).toISOString();
  const recent = await db.from("launch_list_signups").select("id", { count: "exact", head: true }).gte("created_at", since);
  const level = floodLevel(recent.error ? null : recent.count ?? 0);
  if (level === "full") {
    console.error("launch-list: hourly sign-up cap reached, refusing new sign-ups");
    return reply(429, { ok: false, error: "We are getting a lot of sign-ups right now. Please try again in an hour." });
  }

  const { error } = await db.from("launch_list_signups").insert({ email: s.email, name: s.name, role: s.role });
  if (error?.code === "23505") return reply(200, { ok: true }); // already on the list: say so, and send nothing again
  if (error) {
    console.error("launch-list save failed", error.message);
    return reply(502, { ok: false, error: "We could not save your place. Please try again in a moment." });
  }

  if (level === "no_email") console.error("launch-list: hourly email cap reached, saved without sending email");
  else await afterSave(s);
  return reply(200, { ok: true });
}
