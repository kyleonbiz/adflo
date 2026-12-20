/**
 * Cheap spam checks for the public forms (launch list, demo, partners). They need no outside service and no cookie.
 * Layers: hidden field (in each route), minimum fill time (here), and a database-backed hourly cap on the launch list so a
 * flood cannot turn into thousands of emails (see src/app/api/launch-list/route.ts).
 */

/** A person cannot read and fill a form this fast; autofill plus a click can be close, so the bar is low. */
export const MIN_FILL_MS = 1200;

/** True when the form says it was filled in faster than a person could. Off outside production so test servers are not slowed. */
export function filledTooFast(raw: unknown, env: string | undefined = process.env.NODE_ENV): boolean {
  if (env !== "production") return false;
  const ms = raw && typeof raw === "object" ? (raw as Record<string, unknown>).elapsedMs : undefined;
  return typeof ms !== "number" || !Number.isFinite(ms) || ms < MIN_FILL_MS;
}

/** What the server says to a submission that was too fast: honest, so a real person just presses the button again. */
export const TOO_FAST_MESSAGE = "That was quick. Please check your details and press the button again.";

/** Sign-ups allowed to trigger emails per hour, and sign-ups saved per hour at all. Past the first, rows are kept but nothing is emailed. */
export const LAUNCH_EMAIL_CAP_PER_HOUR = 60;
export const LAUNCH_STORE_CAP_PER_HOUR = 300;

export type FloodLevel = "normal" | "no_email" | "full";

/** Decides what a new launch-list sign-up may do, from how many were saved in the last hour. An unknown count (database error) is treated as busy. */
export function floodLevel(savedLastHour: number | null): FloodLevel {
  if (savedLastHour === null) return "no_email";
  if (savedLastHour >= LAUNCH_STORE_CAP_PER_HOUR) return "full";
  if (savedLastHour >= LAUNCH_EMAIL_CAP_PER_HOUR) return "no_email";
  return "normal";
}
