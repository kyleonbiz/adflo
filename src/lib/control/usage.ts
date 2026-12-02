import { ADD_ONS, limitsFor } from "./tiers";

/** This month's counters for one workspace (UTC month). */
export interface Usage { aiActions: number; tokens: number; ocrReads: number; quickActions: number; /** Claude actions so far today (UTC). Absent when the database has not been updated to count them, which means no daily cap applies. */ aiToday?: number }
export const NO_USAGE: Usage = { aiActions: 0, tokens: 0, ocrReads: 0, quickActions: 0 };

export type Metered = "ai" | "ocr";
export type Verdict = { ok: true } | { ok: false; code: "limit_reached" | "daily_limit_reached"; message: string };

const addOnLine = () => `Email support@adflo.pro to add ${ADD_ONS[2].label.toLowerCase()} for $${ADD_ONS[2].priceCents / 100}, or wait for next month.`;

/**
 * Whether one more Claude action or OCR read is allowed this month. A plan with no limits (a retired or legacy plan,
 * or no client record) is never limited, so nobody is cut off by accident. Quick actions are never limited.
 */
export function checkLimit(plan: string | null | undefined, usage: Usage, kind: Metered): Verdict {
  const limits = plan ? limitsFor(plan) : null;
  if (!plan || !limits) return { ok: true };
  if (kind === "ai") {
    if (usage.aiActions >= limits.aiActions)
      return { ok: false, code: "limit_reached", message: `You have used all ${limits.aiActions} Claude actions included this month. The built-in quick actions still work. ${addOnLine()}` };
    if (limits.tokenBackstop != null && usage.tokens >= limits.tokenBackstop)
      return { ok: false, code: "limit_reached", message: `You have reached this month's Claude usage limit. The built-in quick actions still work. ${addOnLine()}` };
    // A daily cap on top of the monthly one, so one runaway day cannot use the whole month. It resets at midnight UTC.
    if (limits.aiPerDay != null && (usage.aiToday ?? 0) >= limits.aiPerDay)
      return { ok: false, code: "daily_limit_reached", message: `You have used today's ${limits.aiPerDay} Claude actions. They come back at midnight UTC, and the built-in quick actions still work.` };
    return { ok: true };
  }
  if (usage.ocrReads >= limits.ocrPerMonth)
    return { ok: false, code: "limit_reached", message: `You have used all ${limits.ocrPerMonth} photo reads included this month. Upload a PDF, Word, text or CSV file or enter the details by hand. ${addOnLine()}` };
  return { ok: true };
}
