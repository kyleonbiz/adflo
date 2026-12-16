import { describe, expect, it } from "vitest";
import { hasReceipt, receiptFileName, receiptNote, receiptNumber, receiptText } from "@/lib/invoices/receipt";
import type { Invoice } from "@/lib/invoices/types";

const inv = (o: Partial<Invoice> = {}): Invoice => ({
  id: "1", number: "INV-0042", client: "Globex Corp", clientEmail: "ap@globex.test", description: "Work",
  items: [{ description: "Roof repair", qty: 2, rateCents: 50_000 }, { description: "Materials", qty: 1, rateCents: 12_345 }],
  taxRate: 10, sender: { name: "Acme Roofing", address: "1 Main St", phone: "", email: "hi@acme.test" }, paymentMethods: [],
  amountCents: 122_380, issuedOn: "2026-10-01", dueOn: "2026-10-31", status: "paid", paidOn: "2026-10-20",
  recurrence: "none", reminderDays: [], notes: "", ...o,
});

describe("receipts", () => {
  it("exist only for invoices marked paid on a day", () => {
    expect(hasReceipt(inv())).toBe(true);
    expect(hasReceipt(inv({ status: "sent", paidOn: null }))).toBe(false);
    expect(hasReceipt(inv({ status: "void", paidOn: null }))).toBe(false);
    expect(hasReceipt(inv({ paidOn: null }))).toBe(false);
  });
  it("number and name themselves from the invoice", () => {
    expect(receiptNumber(inv())).toBe("RCT-0042");
    expect(receiptNumber(inv({ number: "A1" }))).toBe("RCT-A1");
    expect(receiptFileName(inv({ number: "INV 7/8" }))).toBe("receipt-INV_7_8.pdf");
  });
  it("text names both sides, the day, the lines and the amount, and invents no payment method", () => {
    const t = receiptText(inv());
    for (const part of ["PAYMENT RECEIPT", "RCT-0042", "INV-0042", "Acme Roofing", "Globex Corp", "Roof repair", "Subtotal: $1,123.45", "Tax (10%): $112.35", "Amount paid: $1,235.80", "PAID IN FULL"]) expect(t).toContain(part);
    expect(t.toLowerCase()).not.toMatch(/credit card|cash|check|paypal/);
    expect(receiptText(inv({ taxRate: 0 }))).not.toContain("Tax (");
  });
  it("note thanks the customer and names the invoice", () => expect(receiptNote(inv())).toContain("INV-0042"));
});
