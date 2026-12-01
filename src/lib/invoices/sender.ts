/**
 * The "From" details an invoice starts with, when there is no earlier invoice to copy them from: what this browser
 * remembered the last time an invoice was saved, or failing that the business name from setup. The invoice form and
 * Addy's Approve card both use this, so a new workspace's first invoice works the same way from either.
 */
export const INVOICE_SENDER_KEY = "adflo.invoice.sender";

/** The form's own shape (payment methods are one line each, in one string). */
export interface RememberedSender { fromName: string; fromAddress: string; fromPhone: string; fromEmail: string; paymentMethods: string }

/** What an invoice record stores. */
export interface SenderDetails { name: string; address: string; phone: string; email: string; paymentMethods: string[] }

/** The details last used in this browser, or null when nothing was saved or storage is unavailable. */
export function readRememberedSender(key: string = INVOICE_SENDER_KEY): RememberedSender | null {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "null");
    if (saved && typeof saved === "object") {
      const str = (v: unknown) => (typeof v === "string" ? v : "");
      return { fromName: str(saved.fromName), fromAddress: str(saved.fromAddress), fromPhone: str(saved.fromPhone), fromEmail: str(saved.fromEmail), paymentMethods: str(saved.paymentMethods) };
    }
  } catch { /* storage unavailable: nothing remembered */ }
  return null;
}

/** Something to send from when there is no earlier invoice: remembered details, else just the business name from setup. Null when neither has a name. */
export function fallbackSender(businessName: string | undefined, key: string = INVOICE_SENDER_KEY): SenderDetails | null {
  const saved = readRememberedSender(key);
  if (saved && saved.fromName.trim().length >= 2) {
    return {
      name: saved.fromName.trim(), address: saved.fromAddress.trim(), phone: saved.fromPhone.trim(), email: saved.fromEmail.trim(),
      paymentMethods: saved.paymentMethods.split(/\r?\n/).map((p) => p.trim()).filter(Boolean),
    };
  }
  const name = (businessName ?? "").trim();
  return name.length >= 2 ? { name, address: "", phone: "", email: "", paymentMethods: [] } : null;
}
