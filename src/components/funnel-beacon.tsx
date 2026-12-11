"use client";

import { useEffect } from "react";
import type { FunnelEvent } from "@/lib/funnel/events";

/**
 * Counts one anonymous step once per browser tab session. Sends only the step's name: no cookie, no identifier. Does nothing when
 * the browser sends Do Not Track or Global Privacy Control.
 */
export function FunnelBeacon({ event }: { event: FunnelEvent }) {
  useEffect(() => {
    const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
    if (nav.doNotTrack === "1" || nav.globalPrivacyControl) return;
    const key = `adflo.funnel.${event}`;
    try { if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, "1"); } catch { /* storage blocked: count it anyway */ }
    fetch("/api/funnel", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ event }), keepalive: true }).catch(() => undefined);
  }, [event]);
  return null;
}
