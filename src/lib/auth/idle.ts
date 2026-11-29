import { safeNext } from "@/lib/safe-redirect";
import { staffNext } from "@/lib/control/login";

export type IdleSurface = "app" | "control";

/**
 * How long someone can sit without touching the page before they are signed out, and how long before that they are warned.
 * Staff get less time: the Control center shows every client's records.
 */
export const IDLE_POLICY: Record<IdleSurface, { idleMs: number; warnMs: number }> = {
  app: { idleMs: 30 * 60_000, warnMs: 60_000 },
  control: { idleMs: 15 * 60_000, warnMs: 60_000 },
};

export type IdlePhase = { phase: "active" } | { phase: "warning"; secondsLeft: number } | { phase: "expired" };

/** Where someone stands, given when they last did something. A time in the future (a clock that moved) counts as now. */
export function idlePhase(lastActivity: number, now: number, policy: { idleMs: number; warnMs: number }): IdlePhase {
  const idle = Math.max(0, now - Math.min(lastActivity, now));
  if (idle >= policy.idleMs) return { phase: "expired" };
  if (idle >= policy.idleMs - policy.warnMs) return { phase: "warning", secondsLeft: Math.max(1, Math.ceil((policy.idleMs - idle) / 1000)) };
  return { phase: "active" };
}

/** A saved activity time, or null when it is missing or not a sensible number. */
export function parseActivity(raw: string | null | undefined): number | null {
  if (!raw || !/^\d{10,16}$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) ? n : null;
}

/** The sign-in page to send someone to after an idle sign-out, remembering the page they were on (only ever one of our own). */
export function idleSignInHref(surface: IdleSurface, from: string | null | undefined): string {
  const next = surface === "control" ? staffNext(from) : safeNext(from, "/app/overview");
  return `${surface === "control" ? "/control/login" : "/login"}?reason=idle&next=${encodeURIComponent(next)}`;
}

export const IDLE_NOTICE = "You were signed out because you were away for a while. Log in to pick up where you left off.";
