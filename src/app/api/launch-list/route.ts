import nodemailer from "nodemailer";
import { NextResponse } from "next/server";
import { checkRateShared } from "@/lib/dms/server/rate-limit";
import { readSmallJson, sameOrigin } from "@/lib/dms/server/respond";
import { launchListText, parseLaunchList } from "@/lib/marketing/launch-list";

export const dynamic = "force-dynamic";

const reply = (status: number, body: Record<string, unknown>) => NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });

/**
 * Public: the /launch page. Each sign-up is emailed to the sales inbox (override with LAUNCH_LIST_TO) through the company's
 * Google Workspace mailbox, the same way demo requests are sent. Needs SMTP_USER and SMTP_PASSWORD.
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return reply(403, { ok: false, error: "Cross-origin request blocked." });
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  if (!(await checkRateShared(ip, { name: "launch-list", max: 5, windowMs: 10 * 60_000 })).ok) return reply(429, { ok: false, error: "Too many requests. Please wait a few minutes and try again." });

  const raw = await readSmallJson(req);
  // Hidden field a person never fills in; bots do. Pretend it worked.
  if (raw && typeof raw === "object" && (raw as Record<string, unknown>).website) return reply(200, { ok: true });
  const parsed = parseLaunchList(raw);
  if (!parsed.ok) return reply(400, { ok: false, error: "Check the highlighted fields.", fields: parsed.errors });

  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASSWORD;
  if (!user || !pass) return reply(503, { ok: false, error: "The launch list is not switched on yet." });
  const s = parsed.value;
  try {
    const mail = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user, pass } });
    await mail.sendMail({
      from: process.env.DEMO_REQUEST_FROM || `AdFlo <${user}>`,
      to: process.env.LAUNCH_LIST_TO || "sales@adflo.pro",
      replyTo: s.email,
      subject: `AdFlo launch list: ${s.email}`,
      text: launchListText(s),
    });
  } catch {
    return reply(502, { ok: false, error: "We could not save your place. Please try again in a moment." });
  }
  return reply(200, { ok: true });
}
