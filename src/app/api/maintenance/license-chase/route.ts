import { secretMatches } from "@/app/api/maintenance/cleanup-uploads/route";
import { logAutomation } from "@/lib/audit/server";
import { recordJobRun } from "@/lib/control/job-runs";
import { logLicenseNudge, nudgeEmail, nudgeTargets } from "@/lib/licenses/auto-chase";
import type { License } from "@/lib/licenses/types";
import { reminderMailReady, sendReminderEmail } from "@/lib/mail/send";
import { siteOrigin } from "@/lib/site-url";
import { createServiceSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const reply = (body: unknown, status: number) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

const MAX_ROWS = 2000;
const MAX_RECIPIENTS = 5;
/** Whatever the records say, one run never emails more than this many people in total. */
const MAX_PER_RUN = 100;

type Row = { id: string; data: Record<string, unknown>; updated_at?: string };
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isDayString = (v: unknown) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
// Saved records are plain JSON a person (or an older version of the app) wrote: skip one that lacks the shape the chase needs,
// rather than let one bad row stop everyone's reminders.
const goodLicense = (r: Row): boolean => typeof r.data.name === "string" && isDayString(r.data.expiresOn) && Array.isArray(r.data.requiredDocuments);

/**
 * Weekday job (Vercel Cron): for each workspace that has switched on "Remind the owners about renewals that have not started"
 * in Settings (off unless they did), emails the owners and admins about licenses whose renewal is not yet started and is due soon
 * or overdue. Once a week per license, at most six times. Each nudge is written on the license first, so a failed save never causes
 * a repeat; if no email can be sent the nudges are taken back. Suspended and cancelled clients are skipped.
 * Protected by CRON_SECRET. `?dry=1` counts what would be sent and sends nothing. Needs SUPABASE_SERVICE_ROLE_KEY and an email
 * sender (RESEND_API_KEY, or SMTP_USER and SMTP_PASSWORD).
 */
async function run(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return reply({ ok: false, error: "Not configured." }, 503);
  const bearer = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? null;
  if (!secretMatches(bearer ?? req.headers.get("x-cron-secret"), secret)) return reply({ ok: false, error: "Unauthorized." }, 401);
  const admin = createServiceSupabase();
  if (!admin) return reply({ ok: false, error: "Not configured." }, 503);
  const dry = new URL(req.url).searchParams.get("dry") === "1";
  if (!dry && !reminderMailReady()) return reply({ ok: false, error: "Email is not set up (RESEND_API_KEY, or SMTP_USER and SMTP_PASSWORD)." }, 503);

  const today = new Date().toISOString().slice(0, 10);
  const origin = siteOrigin(req.url);
  const { data: clients, error } = await admin.from("clients").select("name, workspace_id").in("status", ["trial", "active"]).not("workspace_id", "is", null);
  if (error) { await recordJobRun("license-chase", false, "could not load clients"); return reply({ ok: false, error: "Could not load clients." }, 500); }

  let on = 0, due = 0, sent = 0, failed = 0, noRecipients = 0;
  for (const c of (clients ?? []) as { name: string; workspace_id: string }[]) {
    if (sent + failed >= MAX_PER_RUN) break;
    try {
      const load = async (kind: string): Promise<Row[]> => {
        const { data } = await admin.from("workspace_records").select("id, data, updated_at").eq("workspace_id", c.workspace_id).eq("kind", kind).limit(MAX_ROWS);
        return ((data ?? []) as Row[]).filter((r) => isObj(r.data));
      };
      const settings = (await load("settings"))[0]?.data;
      const optedIn = isObj(settings?.automation) && (settings!.automation as Record<string, unknown>).licenseChase === true;
      if (!optedIn) continue;
      on++;

      const rows = (await load("licenses")).filter(goodLicense);
      const byId = new Map(rows.map((r) => [r.id, r]));
      const targets = nudgeTargets(rows.map((r) => ({ ...r.data, id: r.id }) as unknown as License), today);
      if (targets.length === 0) continue;
      due += targets.length;
      if (dry) continue;

      const { data: members } = await admin.from("workspace_members").select("user_id, role").eq("workspace_id", c.workspace_id).in("role", ["owner", "admin"]).limit(MAX_RECIPIENTS);
      const emails: string[] = [];
      for (const m of (members ?? []) as { user_id: string }[]) {
        const { data } = await admin.auth.admin.getUserById(m.user_id);
        const e = data.user?.email?.trim();
        if (e && data.user?.email_confirmed_at) emails.push(e);
      }
      if (emails.length === 0) { noRecipients++; continue; }

      // Written to each license first, and only if nobody has changed it since this run read it: the write is conditional on its
      // updated_at, so a person's edit made in the meantime is never overwritten. A licence that changed is left for tomorrow.
      // If nothing can be emailed below, the nudge is taken back off, again only if the licence is still as we wrote it.
      const saved: { id: string; original: Row; writtenAt: string }[] = [];
      for (const t of targets) {
        if (sent + failed >= MAX_PER_RUN) break;
        const row = byId.get(t.license.id)!;
        if (!row.updated_at) continue;
        const next = { ...row.data, autoNudgedOn: logLicenseNudge(t.license, today).autoNudgedOn };
        const save = await admin.from("workspace_records").update({ data: next })
          .eq("workspace_id", c.workspace_id).eq("kind", "licenses").eq("id", row.id).eq("updated_at", row.updated_at)
          .select("id, updated_at");
        if (save.error) { failed++; continue; }
        const written = (save.data ?? [])[0] as { updated_at?: string } | undefined;
        if (!written?.updated_at) continue; // changed since it was read: leave it for tomorrow
        saved.push({ id: row.id, original: row, writtenAt: written.updated_at });
      }
      if (saved.length === 0) continue;

      const picked = saved.map((s) => targets.find((t) => t.license.id === s.id)!);
      const mail = nudgeEmail(picked, today, { team: c.name, appUrl: `${origin}/app/licenses` });
      let workspaceSent = 0;
      for (const to of emails) {
        try { await sendReminderEmail({ to, ...mail }); sent++; workspaceSent++; } catch { failed++; }
      }
      if (workspaceSent === 0) {
        // Nothing reached anyone: take the nudges back so tomorrow's run tries again.
        for (const s of saved) await admin.from("workspace_records").update({ data: s.original.data }).eq("workspace_id", c.workspace_id).eq("kind", "licenses").eq("id", s.id).eq("updated_at", s.writtenAt);
      } else {
        await logAutomation(admin, c.workspace_id, today, saved.map((s) => {
          const t = picked.find((p) => p.license.id === s.id)!;
          return { job: "license-chase", key: s.id, verb: "reminded the owners about", what: `${oneLine(t.license.name)} renewal not started`, area: "Licenses", href: "/app/licenses" };
        }));
      }
    } catch {
      failed++; // never log the records or the error text: it can hold client data
    }
  }
  if (!dry) await recordJobRun("license-chase", failed === 0, `${sent} sent, ${failed} failed, ${on} workspace${on === 1 ? "" : "s"} on${noRecipients ? `, ${noRecipients} with no owner or admin email` : ""}`);
  return reply({ ok: true, dry, workspacesOn: on, due, sent, failed, noRecipients }, 200);
}

const oneLine = (s: string) => s.replace(/[\r\n\u0000-\u001f<>",;]+/g, " ").replace(/\s{2,}/g, " ").trim();

export const GET = run;
export const POST = run;
