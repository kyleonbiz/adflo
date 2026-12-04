"use client";

import { useEffect } from "react";

/** Registers the (cache-free) service worker that makes AdFlo installable. Renders nothing. Production only, so development is never served a stale worker. */
export function PwaRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      // Installing is optional: if registration fails the app still works in the browser.
    });
  }, []);
  return null;
}
