import { formatDayLong } from "@/lib/dates";
import { formatMoney, invoiceTotals, lineCents } from "./logic";
import type { Invoice } from "./types";

/** A receipt exists once an invoice is marked paid on a day. */
export const hasReceipt = (inv: Pick<Invoice, "status" | "paidOn">): boolean => inv.status === "paid" && !!inv.paidOn;

/** The receipt's own number: the invoice number with a receipt prefix, so the two are easy to match up. */
export const receiptNumber = (inv: Pick<Invoice, "number">): string => `RCT-${inv.number.replace(/^inv[-\s]*/i, "") || inv.number}`;

/** A safe file name for the receipt PDF. */
export const receiptFileName = (inv: Pick<Invoice, "number">): string => `receipt-${inv.number.replace(/[^\w.-]+/g, "_")}.pdf`;

/**
 * The receipt as text, for the PDF: who was paid, who paid, the day, what it was for and the amount, ending "Paid in full".
 * It records only what AdFlo knows (the day the invoice was marked paid), so it names no payment method.
 */
export function receiptText(inv: Invoice): string {
  const { subtotalCents, taxCents, totalCents } = invoiceTotals(inv.items, inv.taxRate);
  const lines: string[] = [
    "PAYMENT RECEIPT",
    "",
    `Receipt: ${receiptNumber(inv)}`,
    `For invoice: ${inv.number}`,
    `Date paid: ${inv.paidOn ? formatDayLong(inv.paidOn) : ""}`,
    "",
    "RECEIVED BY",
    ...[inv.sender.name, inv.sender.address, inv.sender.phone, inv.sender.email].filter(Boolean),
    "",
    "RECEIVED FROM",
    ...[inv.client, inv.clientEmail].filter(Boolean),
    "",
    "FOR",
    ...inv.items.map((i) => `${i.description}  (${i.qty} x ${formatMoney(i.rateCents)} = ${formatMoney(lineCents(i))})`),
    "",
    `Subtotal: ${formatMoney(subtotalCents)}`,
    ...(inv.taxRate > 0 ? [`Tax (${inv.taxRate}%): ${formatMoney(taxCents)}`] : []),
    `Amount paid: ${formatMoney(totalCents)}`,
    "",
    "PAID IN FULL. Thank you.",
  ];
  return lines.join("\n");
}

/** The first line of the email's note, so a receipt arrives with a human sentence. */
export function receiptNote(inv: Invoice): string {
  return `Thank you. Here is your receipt for invoice ${inv.number}, paid ${inv.paidOn ? formatDayLong(inv.paidOn) : ""}.`;
}
