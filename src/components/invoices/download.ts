import { downloadFile } from "@/lib/download";
import { invoiceToPdf } from "@/lib/invoices/pdf";
import { invoiceHtml, type SharedInvoice } from "@/lib/invoices/share";

/** Saves the invoice to the user's computer as a real PDF named `invoice-<number>.pdf`, laid out like the invoice page. */
export function downloadInvoice(inv: SharedInvoice) {
  downloadFile(`invoice-${inv.number.replace(/[^\w.-]+/g, "_")}.pdf`, invoiceToPdf(inv) as BlobPart, "application/pdf");
}

/**
 * Opens the browser's print sheet for the invoice, laid out like the invoice page (also how to "Save as PDF" from the
 * print dialog). It prints from a hidden frame, so no pop-up window is needed.
 */
export function printInvoice(inv: SharedInvoice) {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.setAttribute("title", `Print ${inv.number}`);
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
  frame.onload = () => {
    const win = frame.contentWindow;
    win?.focus();
    win?.print();
    setTimeout(() => frame.remove(), 2000);
  };
  frame.srcdoc = invoiceHtml(inv);
  document.body.appendChild(frame);
}
