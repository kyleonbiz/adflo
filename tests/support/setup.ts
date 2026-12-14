import { afterEach, beforeEach, vi } from "vitest";

// The tests describe an unconfigured app and set the variables they need themselves. A developer machine or a cloud session
// that already has real Supabase, cron, mail or Stripe settings must not leak into them.
for (const name of Object.keys(process.env)) {
  if (/^(NEXT_PUBLIC_)?SUPABASE_|^CRON_SECRET$|^SMTP_|^STRIPE_|^NEXT_PUBLIC_STRIPE_/.test(name)) delete process.env[name];
}

if (typeof window !== "undefined") {
  await import("@testing-library/jest-dom/vitest");
  const { cleanup } = await import("@testing-library/react");
  afterEach(() => cleanup());
  // The browser preview opens with the contractor sample for a first-time visitor; these tests start from an empty browser.
  beforeEach(() => { try { window.localStorage.setItem("adflo.sample-opt-out.v1", "1"); } catch { /* storage unavailable */ } });
  // jsdom has no canvas; the demo's sample-image generator falls back gracefully.
  HTMLCanvasElement.prototype.getContext = vi.fn(() => null) as never;
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as never;
  Element.prototype.scrollIntoView ??= () => {};
  Element.prototype.hasPointerCapture ??= () => false;
}
