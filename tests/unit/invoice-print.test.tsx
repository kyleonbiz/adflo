// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { printInvoice } from "@/components/invoices/download";
import type { Invoice } from "@/lib/invoices/types";

const inv: Invoice = {
  id: "x", number: "INV-0042", client: "Acme Homes", clientEmail: "", description: "", amountCents: 10_000,
  items: [{ description: "Roof repair", qty: 1, rateCents: 10_000 }], taxRate: 0, paymentMethods: ["Cash"],
  sender: { name: "Me LLC", address: "Nashville, TN", phone: "", email: "" },
  issuedOn: "2026-10-01", dueOn: "2026-10-31", status: "sent", paidOn: null,
  recurrence: "none", reminderDays: [7, 1], notes: "",
};

afterEach(() => { document.body.innerHTML = ""; });

describe("printInvoice", () => {
  it("prints the invoice from a hidden frame, so no pop-up is needed", () => {
    printInvoice(inv);
    const frame = document.querySelector("iframe");
    expect(frame).not.toBeNull();
    expect(frame?.getAttribute("aria-hidden")).toBe("true");
    expect(frame?.style.visibility).toBe("hidden");
    expect(frame?.srcdoc).toContain("INV-0042");
    expect(frame?.srcdoc).toContain("Acme Homes");
  });

  it("escapes what the invoice says, so a name cannot inject markup into the print page", () => {
    printInvoice({ ...inv, client: "<img src=x onerror=alert(1)>" });
    const srcdoc = document.querySelector("iframe")?.srcdoc ?? "";
    expect(srcdoc).not.toContain("<img src=x");
    expect(srcdoc).toContain("&lt;img");
  });
});
