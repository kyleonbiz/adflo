import { isDay } from "@/lib/dates";
import { safeSenderName } from "@/lib/mail/share-email";
import type { Invoice } from "./types";

/**
 * Emailing an invoice to its client from AdFlo (the Invoices page's Email button opens the owner's own mail app instead).
 * The rules live here so the server route, the Approve card and the tests all agree. Only a sent or draft invoice with a real
 * client address goes out, and only to the address saved on the invoice: nobody can name a different recipient.
 */
export const INVOICE_EMAIL = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]{2,}$/;

/** Why this invoice cannot be emailed, in words for the owner; null when it can. */
export function sendProblem(inv: Pick<Invoice, "number" | "status" | "clientEmail" | "items">): string | null {
  const name = inv.number;
  if (inv.status === "paid") return `${name} is already paid, so there is nothing to send.`;
  if (inv.status === "void") return `${name} is void. Reopen it in Invoices first.`;
  if (!inv.clientEmail.trim()) return `${name} has no client email. Add one in Invoices (or tell Addy to set it), then ask again.`;
  if (!INVOICE_EMAIL.test(inv.clientEmail.trim())) return `The client email on ${name} (${inv.clientEmail.trim()}) does not look right. Fix it in Invoices first.`;
  if (inv.items.length === 0) return `${name} has no line items yet.`;
  return null;
}

/** The "From" header for an email sent on the business's behalf: "Acme Roofing via AdFlo <reminders@…>". */
export function invoiceFromHeader(businessName: string, address: string): string {
  const name = safeSenderName(businessName);
  return name ? `"${name} via AdFlo" <${address}>` : `AdFlo <${address}>`;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** An invoice read back from saved records, or null when it lacks the shape sending needs (saved records are plain JSON, so check). */
export function readInvoice(id: string, data: unknown): Invoice | null {
  if (!isObj(data)) return null;
  const d = data;
  const ok = typeof d.number === "string" && typeof d.client === "string" && typeof d.clientEmail === "string"
    && Array.isArray(d.items) && d.items.every((i) => isObj(i) && typeof i.description === "string" && Number.isFinite(i.qty) && Number.isFinite(i.rateCents))
    && ["draft", "sent", "paid", "void"].includes(d.status as string) && typeof d.issuedOn === "string" && isDay(d.issuedOn) && typeof d.dueOn === "string" && isDay(d.dueOn)
    && Number.isFinite(d.amountCents) && isObj(d.sender) && typeof d.sender.name === "string" && Array.isArray(d.paymentMethods) && d.paymentMethods.every((p) => typeof p === "string");
  return ok ? ({ ...(d as unknown as Invoice), id, description: typeof d.description === "string" ? d.description : "", taxRate: Number.isFinite(d.taxRate) ? (d.taxRate as number) : 0 }) : null;
}
