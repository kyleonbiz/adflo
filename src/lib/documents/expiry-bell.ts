import type { AttentionItem } from "@/lib/dashboard/logic";
import { daysBetween, formatDayLong } from "@/lib/dates";

/** Documents expiring within this many days (or already expired) reach the bell. Matches the Documents page panel. */
export const DOCUMENT_EXPIRY_HORIZON_DAYS = 60;

export interface ExpiringDocumentRow {
  id: string;
  displayName: string;
  /** The expiration day, `YYYY-MM-DD`. */
  expiresOn: string;
}

/**
 * Documents whose expiration is near or past, as bell items. Expired ones are critical; the rest are warnings.
 * The id carries the expiry day, so changing the date makes the item "new" again. Pure, so it is the thing to test.
 */
export function documentExpiryItems(rows: ExpiringDocumentRow[], today: string): AttentionItem[] {
  return rows
    .map((r) => ({ r, days: daysBetween(today, r.expiresOn) }))
    .filter(({ days }) => days <= DOCUMENT_EXPIRY_HORIZON_DAYS)
    .sort((a, b) => a.days - b.days)
    .map(({ r, days }): AttentionItem => {
      const expired = days < 0;
      const when = days === 0 ? "expires today" : expired ? `expired ${formatDayLong(r.expiresOn)}` : `expires ${formatDayLong(r.expiresOn)}`;
      return {
        id: `docexp-${r.id}-${r.expiresOn}`,
        area: "Documents",
        severity: expired ? "critical" : "warning",
        label: expired ? "Expired" : "Expiring",
        text: `${r.displayName} ${when}`,
        href: `/app?q=${encodeURIComponent(r.displayName)}`,
      };
    });
}
