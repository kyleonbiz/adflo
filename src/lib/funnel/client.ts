import type { FunnelEvent } from "./events";

/**
 * Counts one anonymous step or button press. Sends only the name: no cookie, no identifier. Does nothing when the browser
 * sends Do Not Track or Global Privacy Control. Never throws, so a counting problem can never get in the way of a click.
 */
export function sendFunnelEvent(event: FunnelEvent): void {
  try {
    const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
    if (nav.doNotTrack === "1" || nav.globalPrivacyControl) return;
    void fetch("/api/funnel", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ event }), keepalive: true }).catch(() => undefined);
  } catch { /* ignore */ }
}
