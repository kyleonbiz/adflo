/**
 * The legal documents shown on the public site. They are written and versioned in the Control center (Agreements), and the site shows
 * the newest version that has taken effect, so there is only one copy to keep right. Only the documents listed here are ever shown:
 * other agreement templates (drafts, per-client terms) stay private.
 */
export const LEGAL_DOCS = [
  { slug: "terms", title: "Terms of Service", short: "Terms of Service" },
  { slug: "subscription-billing", title: "Subscription & Billing Terms", short: "Subscription & Billing Terms" },
  { slug: "acceptable-use", title: "Acceptable Use Policy", short: "Acceptable Use Policy" },
  { slug: "ai-disclosure", title: "AI Disclosure", short: "AI Disclosure" },
  { slug: "data-processing", title: "Data Processing Agreement", short: "Data Processing Agreement" },
  { slug: "email-consent", title: "Email Consent & CAN-SPAM Notice", short: "Email Consent & CAN-SPAM Notice" },
] as const;

export type LegalSlug = (typeof LEGAL_DOCS)[number]["slug"];
export const legalDoc = (slug: string) => LEGAL_DOCS.find((d) => d.slug === slug) ?? null;

export interface LegalVersion { version: number; body: string; effective_date: string }

/** The newest version that has taken effect by `today` (a version dated in the future is not shown yet). Null when there is none. */
export function pickEffective(rows: LegalVersion[], today: string): LegalVersion | null {
  return [...rows].filter((r) => typeof r.body === "string" && r.body.trim().length > 20 && r.effective_date <= today).sort((a, b) => b.version - a.version)[0] ?? null;
}
