"use client";

import { useEffect, useState } from "react";
import { adsConfig, loadGoogleTag, readConsent, trackingRefused, writeConsent } from "@/lib/marketing/google-ads";

/**
 * Asks once, then loads the Google tag only if the visitor agrees. Mounted on the landing page and /launch only, so the click id
 * on the ad's address is kept until the sign-up. Renders nothing when the tag is not configured or the browser refuses tracking.
 */
export function AdsTag() {
  const cfg = adsConfig();
  const [ask, setAsk] = useState(false);

  useEffect(() => {
    if (!cfg) return;
    if (trackingRefused(navigator as Navigator & { globalPrivacyControl?: boolean })) return;
    const choice = readConsent(localStorage);
    if (choice === "granted") loadGoogleTag(cfg.id);
    // The choice lives in browser storage, which the server cannot read, so it can only be known after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    else if (choice === null) setAsk(true);
  }, [cfg]);

  if (!cfg || !ask) return null;
  const choose = (value: "granted" | "denied") => {
    writeConsent(localStorage, value);
    if (value === "granted") loadGoogleTag(cfg.id);
    setAsk(false);
  };
  return (
    <div role="region" aria-label="Advertising cookies" className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-xl rounded-xl border bg-white p-4 text-sm shadow-lg">
      <p className="text-foreground/85">
        Can we use a cookie from Google to measure whether our ads lead to sign-ups? It is used only for that. Saying no changes nothing about the site.
        {" "}<a href="/privacy" className="font-medium text-primary underline-offset-2 hover:underline">Privacy</a>
      </p>
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={() => choose("granted")} className="rounded-lg bg-primary px-4 py-2 font-medium text-white">Yes, that is fine</button>
        <button type="button" onClick={() => choose("denied")} className="rounded-lg border px-4 py-2 font-medium">No thanks</button>
      </div>
    </div>
  );
}
