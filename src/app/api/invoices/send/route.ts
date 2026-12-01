import { z } from "zod";
import { DmsError } from "@/lib/dms/errors";
import { findMembership } from "@/lib/dms/server/context";
import { checkRate } from "@/lib/dms/server/rate-limit";
import { readJson, route } from "@/lib/dms/server/respond";
import { newInvoiceEmail } from "@/lib/invoices/auto";
import { INVOICE_EMAIL, invoiceFromHeader, readInvoice, sendProblem } from "@/lib/invoices/send";
import { reminderAddress, reminderMailReady, sendReminderEmail } from "@/lib/mail/send";
import { siteOrigin } from "@/lib/site-url";
import { createServerSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const bodySchema = z.object({ invoiceId: z.string().min(1).max(80) });

/**
 * Emails one saved invoice to its client, in the business's name, with replies going to the business.
 *
 * The browser sends only which invoice. The recipient, the amount and the wording all come from the saved record, read under the
 * caller's own session (so their workspace and role decide what they can reach), and the address can only be the one on the invoice.
 * Editors and above may send; viewers may not. Without a database or without email set up it answers "unavailable" and nothing is sent,
 * so the caller can fall back to opening the owner's own mail app. Paid and void invoices are refused.
 */
export async function POST(req: Request) {
  const body = await readJson(req);
  const origin = siteOrigin(req.url);
  return route(req, async ({ mode, userId }) => {
    if (mode !== "live") throw new DmsError("unavailable", "Sending from AdFlo needs a connected workspace.");
    if (!reminderMailReady()) throw new DmsError("unavailable", "Email is not switched on yet.");
    const { invoiceId } = bodySchema.parse(body);
    if (!checkRate(userId, { name: "invoice-send", max: 30, windowMs: 60 * 60_000 }).ok) throw new DmsError("rate_limited", "You have emailed a lot of invoices in the last hour. Try again later.");
    // The same invoice at most three times an hour, so a stuck button cannot mail a client over and over.
    if (!checkRate(`${userId}:${invoiceId}`, { name: "invoice-send-one", max: 3, windowMs: 60 * 60_000 }).ok) throw new DmsError("rate_limited", "This invoice was emailed a few times in the last hour. Try again later.");

    const supabase = await createServerSupabase();
    const member = await findMembership(supabase, userId);
    if (!member) throw new DmsError("not_found", "You do not belong to a workspace yet.");
    if (member.role === "viewer") throw new DmsError("forbidden", "Your role can view invoices but not send them.");

    const { data: row } = await supabase.from("workspace_records").select("id, data").eq("workspace_id", member.workspaceId).eq("kind", "invoices").eq("id", invoiceId).maybeSingle();
    const inv = row ? readInvoice(row.id as string, row.data) : null;
    if (!inv) throw new DmsError("not_found", "I could not find that invoice saved yet. Give it a moment and try again.");
    const problem = sendProblem(inv);
    if (problem) throw new DmsError("validation", problem);

    const { data: auth } = await supabase.auth.getUser();
    const own = auth.user?.email ?? "";
    const replyTo = INVOICE_EMAIL.test(inv.sender.email.trim()) ? inv.sender.email.trim() : INVOICE_EMAIL.test(own) ? own : "";
    // A reply must always have somewhere to go.
    if (!replyTo) throw new DmsError("validation", "Add a business email to the invoice (or your account) so the client's reply has somewhere to go.");

    const business = inv.sender.name.trim() || "Your business";
    const mail = newInvoiceEmail(inv, { origin, business });
    try {
      await sendReminderEmail({ to: inv.clientEmail.trim(), ...mail, from: invoiceFromHeader(business, reminderAddress()), replyTo });
    } catch {
      throw new DmsError("storage_failed", "The email could not be sent, so nothing was sent. Try again in a moment.");
    }
    return { sentTo: inv.clientEmail.trim(), number: inv.number };
  });
}
