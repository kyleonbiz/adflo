import type { Turn } from "./engine";
import { buildDraft } from "./guardrails";
import { parseInvoiceRequest, type InvoiceFields } from "./invoice-parse";
import { buildProposal } from "./proposal";

const BLANK = "/app/invoices?new=1";

/** What was understood, as one plain sentence: "Acme, $1,200.00, due 2026-06-19". */
const said = (f: Partial<InvoiceFields>): string =>
  [f.client, f.amount && `$${Number(f.amount).toLocaleString("en-US", { minimumFractionDigits: 2 })}`, f.dueOn && `due ${f.dueOn}`].filter(Boolean).join(", ");

/**
 * Answers "invoice Acme $1,200 due Friday" without any AI: a proposal card the owner approves, exactly like the one the AI
 * produces, or a question about what is missing. Returns null when the message is not a clear invoice request, so the
 * other rules (or the AI) take it. Never saves anything: the card needs Approve, and the same checks as the form apply.
 */
export function invoiceRuleTurn(message: string, today: string, now: number, newId: () => string): Turn | null {
  const parsed = parseInvoiceRequest(message, today);
  if (parsed.kind === "none") return null;

  if (parsed.kind === "ready") {
    const built = buildProposal("invoices", parsed.fields, now, newId());
    if (built.ok) return { role: "assistant", text: "I prepared this invoice. Check it and press Approve. Nothing is saved until you do.", proposals: [built.proposal] };
    return { role: "assistant", text: `I could not prepare that one: ${built.error}`, links: [{ label: "Open a blank invoice", href: BLANK }] };
  }

  const open = buildDraft("invoices", parsed.fields);
  const links = open.ok ? [{ label: "Open the invoice form", href: open.href }] : [{ label: "Open a blank invoice", href: BLANK }];
  if (parsed.multiple) {
    return { role: "assistant", text: "That has more than one amount. I can only prepare a single-amount invoice from a sentence, so open the form and add each line there.", links };
  }
  const have = said(parsed.fields);
  const both = parsed.missing.includes("client") && parsed.missing.includes("amount");
  const ask = both ? "Who is it for, and how much?" : parsed.missing.includes("client") ? "Who is the invoice for?" : "How much is it for?";
  return { role: "assistant", text: `${have ? `I have ${have}. ` : ""}${ask} Type the whole request again with it, or open the form and fill in the rest yourself.`, links };
}
