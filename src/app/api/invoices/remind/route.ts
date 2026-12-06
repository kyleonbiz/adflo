import { z } from "zod";
import { logAutomation } from "@/lib/audit/server";
import { chaseEmail } from "@/lib/invoices/chase";
import { MAX_BULK_REMINDERS, MAX_MANUAL_REMINDERS_PER_DAY, planBulkReminders, type ReminderSkip } from "@/lib/invoices/bulk-remind";
import type { Invoice } from "@/lib/invoices/types";
import { replyAddress } from "@/lib/mail/reply-to";
import { reminderAddress, reminderMailReady, sendReminderEmail } from "@/lib/mail/send";
import { createServerSupabase, createServiceSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const reply = (body: unknown, status: number) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

/** Roles that may change invoices (Employee and up). Read-only members cannot send reminders. */
const EDIT_ROLES = ["editor", "admin", "owner"];

const body = z.object({ ids: z.array(z.string().min(1).max(120)).min(1).max(MAX_BULK_REMINDERS) });
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const oneLine = (s: string) => s.replace(/[\r\n\u0000-\u001f<>",;]+/g, " ").replace(/\s{2,}/g, " ").trim();
const isDay = (v: unknown) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
// Saved records are plain JSON a person wrote: skip one that lacks the shape a reminder needs, rather than fail the whole request.
const goodInvoice = (d: Record<string, unknown>): boolean =>
  typeof d.number === "string" && typeof d.client === "string" && typeof d.clientEmail === "string"
  && ["draft", "sent", "paid", "void"].includes(d.status as string) && isDay(d.dueOn) && Number.isFinite(d.amountCents)
  && isObj(d.sender) && typeof (d.sender as Record<string, unknown>).name === "string" && Array.isArray(d.paymentMethods);

/**
 * A team member asks for payment reminders on the invoices they have selected. Only the sent, unpaid invoices that are due today or
 * overdue, with a client email, are emailed (see planBulkReminders); the rest are reported back with the reason. The email goes out
 * in the business's name with replies to the invoice's sender (else the business email, else the owner). Each send is written to
 * the activity log. Signed-in only, and only for people who can edit invoices in that workspace.
 */
export async function POST(req: Request) {
  // Cookie-authenticated: refuse a cross-site request.
  if (req.headers.get("sec-fetch-site") === "cross-site") return reply({ ok: false, error: "Forbidden." }, 403);
  const origin = req.headers.get("origin");
  if (origin) {
    try { if (new URL(origin).host !== req.headers.get("host")) return reply({ ok: false, error: "Forbidden." }, 403); }
    catch { return reply({ ok: false, error: "Forbidden." }, 403); }
  }

  let ids: string[];
  try { ids = body.parse(await req.json()).ids; }
  catch { return reply({ ok: false, error: `Choose between 1 and ${MAX_BULK_REMINDERS} invoices.` }, 400); }

  const supabase = await createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return reply({ ok: false, error: "Sign in to send reminders." }, 401);

  const admin = createServiceSupabase();
  if (!admin || !reminderMailReady()) return reply({ ok: false, error: "Email is not set up, so reminders cannot be sent." }, 503);

  // Read through the user's own access: the database returns only invoices in workspaces they belong to.
  const { data: rows, error } = await supabase.from("workspace_records").select("id, workspace_id, data").eq("kind", "invoices").in("id", ids);
  if (error) return reply({ ok: false, error: "Could not load the invoices." }, 500);
  const found = ((rows ?? []) as { id: string; workspace_id: string; data: unknown }[]).filter((r) => isObj(r.data) && goodInvoice(r.data));
  if (found.length === 0) return reply({ ok: false, error: "None of those invoices could be found." }, 404);

  const workspaces = [...new Set(found.map((r) => r.workspace_id))];
  if (workspaces.length !== 1) return reply({ ok: false, error: "Send reminders for one business at a time." }, 400);
  const wsId = workspaces[0];

  const { data: member } = await supabase.from("workspace_members").select("role").eq("workspace_id", wsId).eq("user_id", auth.user.id).maybeSingle();
  if (!EDIT_ROLES.includes((member as { role?: string } | null)?.role ?? "")) {
    return reply({ ok: false, error: "Only people who can edit invoices can send reminders." }, 403);
  }

  const { data: settingsRows } = await supabase.from("workspace_records").select("data").eq("workspace_id", wsId).eq("kind", "settings").limit(1);
  const settings = (settingsRows?.[0] as { data?: unknown } | undefined)?.data;
  const settingsObj = isObj(settings) ? settings : undefined;

  const today = new Date().toISOString().slice(0, 10);
  const invoices = found.map((r) => ({ ...(r.data as Record<string, unknown>), id: r.id }) as unknown as Invoice);

  // The business's manual reminders sent today, across all requests: the daily cap. Read through the user's own access.
  const { count: sentToday, error: countError } = await supabase.from("workspace_records").select("id", { count: "exact", head: true })
    .eq("workspace_id", wsId).eq("kind", "invoices").contains("data", { manualReminderOn: today });
  if (countError) return reply({ ok: false, error: "Could not check today's reminders." }, 500);
  const dailyRemaining = Math.max(0, MAX_MANUAL_REMINDERS_PER_DAY - (sentToday ?? 0));

  const plan = planBulkReminders(invoices, today, { dailyRemaining });
  const skipped: ReminderSkip[] = [...plan.skipped];
  const notFound = ids.length - found.length;
  const rowById = new Map(found.map((r) => [r.id, r.data as Record<string, unknown>]));

  let sent = 0, failed = 0;
  const sentIds: Invoice[] = [];
  for (const inv of plan.send) {
    const original = rowById.get(inv.id)!;
    // Recorded on the invoice first, as the scheduled job does: the gap and the daily cap see it, and the scheduled job will not
    // chase the same invoice again today. If the email then cannot be sent, the record is taken back so a retry is possible.
    const recorded = { ...original, remindersSent: [...(inv.remindersSent ?? []), today], manualReminderOn: today };
    const writeBack = (data: Record<string, unknown>) =>
      admin.from("workspace_records").update({ data, updated_at: new Date().toISOString() }).eq("workspace_id", wsId).eq("kind", "invoices").eq("id", inv.id);
    const save = await writeBack(recorded);
    if (save.error) { failed++; continue; }
    try {
      const replyTo = await replyAddress(admin, wsId, settingsObj, inv.sender.email);
      if (!replyTo) { await writeBack(original); failed++; continue; }
      const business = oneLine(inv.sender.name) || "Your business";
      const mail = chaseEmail(inv, today);
      await sendReminderEmail({
        to: inv.clientEmail.trim(), subject: mail.subject, text: mail.body,
        from: `${business} via AdFlo <${reminderAddress()}>`, replyTo,
      });
      sent++;
      sentIds.push(inv);
    } catch {
      await writeBack(original);
      failed++; // never log the record or the error text: it can hold client data
    }
  }

  if (sentIds.length > 0) {
    await logAutomation(admin, wsId, today, sentIds.map((inv) => ({
      job: "invoice-reminder", key: `reminder-${inv.id}`, verb: "emailed a payment reminder for",
      what: `invoice ${oneLine(inv.number)} to ${oneLine(inv.client)}`, area: "Invoices", href: "/app/invoices",
    })));
  }

  return reply({ ok: true, sent, failed, skipped: skipped.map((s) => ({ number: s.number, reason: s.reason })), notFound }, 200);
}
