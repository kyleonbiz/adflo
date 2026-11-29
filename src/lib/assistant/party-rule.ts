import type { Turn } from "./engine";
import { buildDraft } from "./guardrails";
import { parsePartyRequest } from "./party-parse";
import { buildProposal } from "./proposal";

/**
 * Answers "add Jane Roe as a lead, jane@roe.com" and "add Ridgeline Supply as a vendor, dana@ridgeline.com" without any AI:
 * a proposal card the owner approves, exactly like the one the AI produces, or a question about what is missing. Returns
 * null when the message is not a clear request, so the other rules (or the AI) take it. Never saves anything.
 */
export function partyRuleTurn(message: string, now: number, newId: () => string): Turn | null {
  const parsed = parsePartyRequest(message);
  if (parsed.kind === "none") return null;
  const service = parsed.kind === "contact" ? "contacts" : "vendors";
  const noun = parsed.kind === "contact" ? "contact" : "vendor";

  if (parsed.missing.length === 0) {
    const built = buildProposal(service, parsed.fields, now, newId());
    if (built.ok) return { role: "assistant", text: `I prepared this ${noun}. Check it and press Approve. Nothing is saved until you do.`, proposals: [built.proposal] };
    return { role: "assistant", text: `I could not prepare that one: ${built.error}`, links: [{ label: `Open the ${noun} form`, href: service === "contacts" ? "/app/contacts?add=1" : "/app/vendors?new=1" }] };
  }

  const open = buildDraft(service, parsed.fields);
  const fallback = service === "contacts" ? "/app/contacts?add=1" : "/app/vendors?new=1";
  const links = [{ label: `Open the ${noun} form`, href: open.ok ? open.href : fallback }];
  const missing: string[] = parsed.missing;
  const ask = missing.includes("name") && missing.includes("email") ? "What is their name and email address?"
    : missing.includes("name") ? "What is their name?" : "A vendor needs an email address. What is theirs?";
  return { role: "assistant", text: `${ask} Type the whole request again with it, or open the form and fill in the rest yourself.`, links };
}
