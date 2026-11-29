"use client";

import { z } from "zod";

// Zod 4 probes whether `new Function` is allowed (to compile faster validators) and falls back quietly when it is not. A strict
// Content-Security-Policy reports that caught probe as a violation, so tell zod up front not to try. Validation is unchanged;
// it just uses the plain path, which is what it would have fallen back to anyway. Runs once, when this module first loads.
z.config({ jitless: true });

/** Renders nothing; it exists so the root layout loads the setting above in the browser. */
export function ZodNoEval() {
  return null;
}
