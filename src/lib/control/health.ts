import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getServiceRoleKey } from "@/lib/supabase/env";
import { reminderMailReady } from "@/lib/mail/send";
import { onboardingMailReady } from "@/lib/mail/onboarding";
import { AUTOMATION_JOBS, type JobSpec } from "./jobs";
import type { HealthCheck } from "./types";

interface JobRun { ran_at: string; ok: boolean; detail: string }

/** The job is scheduled daily; a run older than this (a missed night plus slack) means the schedule is not firing. */
const CLEANUP_STALE_HOURS = 36;

/** What the Monitoring page says about the nightly cleanup: that it is set up, and, from its last recorded run, that it really runs. */
export function cleanupCheck(secretSet: boolean, run: JobRun | null, now = Date.now(), name = "Scheduled cleanup"): HealthCheck {
  if (!secretSet) return { name, level: "warn", detail: "CRON_SECRET is not set, so the scheduled cleanup jobs cannot run." };
  if (!run) return { name, level: "warn", detail: "It has not run yet. The first run is at 03:17 UTC; if it still shows this tomorrow, check Cron Jobs in Vercel." };
  const hours = Math.max(0, Math.floor((now - Date.parse(run.ran_at)) / 3_600_000));
  const when = hours < 1 ? "less than an hour ago" : `${hours} hour${hours === 1 ? "" : "s"} ago`;
  if (hours > CLEANUP_STALE_HOURS) return { name, level: "warn", detail: `Last ran ${when}. It should run every night; check Cron Jobs in Vercel.` };
  if (!run.ok) return { name, level: "warn", detail: `Last ran ${when} but hit a problem. ${run.detail}`.trim() };
  return { name, level: "ok", detail: `Last ran ${when}. ${run.detail}`.trim() };
}

/** What the Monitoring page says about one scheduled job, from its last recorded run. */
export function jobCheck(spec: JobSpec, secretSet: boolean, run: JobRun | null, now = Date.now()): HealthCheck {
  const name = spec.name;
  if (!secretSet) return { name, level: "warn", detail: "CRON_SECRET is not set, so scheduled jobs cannot run." };
  if (!run) return { name, level: "warn", detail: `It has not run yet. It runs ${spec.when}; if it still shows this after that, check Cron Jobs in Vercel.` };
  const hours = Math.max(0, Math.floor((now - Date.parse(run.ran_at)) / 3_600_000));
  const when = hours < 1 ? "less than an hour ago" : hours < 48 ? `${hours} hour${hours === 1 ? "" : "s"} ago` : `${Math.floor(hours / 24)} days ago`;
  if (hours > spec.staleHours) return { name, level: "warn", detail: `Last ran ${when}. It should run ${spec.when}; check Cron Jobs in Vercel.` };
  if (!run.ok) return { name, level: "warn", detail: `Last ran ${when} but hit a problem. ${run.detail}`.trim() };
  return { name, level: "ok", detail: `Last ran ${when}. ${run.detail}`.trim() };
}

/** What the Monitoring page says about each way AdFlo sends email: that it is set up, since the automations that email people need it. */
export function mailChecks(): HealthCheck[] {
  return [
    reminderMailReady()
      ? { name: "Reminder email", level: "ok", detail: "A sender is configured for reminders, invoices, packets and reports." }
      : { name: "Reminder email", level: "warn", detail: "Neither RESEND_API_KEY nor SMTP_USER and SMTP_PASSWORD is set, so reminder, invoice, packet and report emails cannot be sent." },
    onboardingMailReady()
      ? { name: "Onboarding email", level: "ok", detail: "The onboarding mailbox is configured (trial emails, invitations, billing drafts notices)." }
      : { name: "Onboarding email", level: "warn", detail: "SMTP_USER and SMTP_PASSWORD are not set, so trial, invitation and billing emails cannot be sent." },
  ];
}

const ASSISTANT = "Assistant (Addy)";
const MODELS_URL = "https://api.anthropic.com/v1/models?limit=1";
const KEY_CHECK_TIMEOUT_MS = 5000;
/** The Monitoring page is refreshed often; asking Anthropic once a minute is plenty. */
const KEY_CHECK_CACHE_MS = 60_000;

/**
 * Asks Anthropic whether the configured key is accepted, by listing one model. That call costs nothing and uses no tokens.
 * A rejected key (expired, revoked, wrong) is "down": Addy's AI answers fail until it is replaced, though the built-in
 * rules keep working. A rate limit, an outage or a network problem is only a warning, since it may pass by itself.
 * The key and Anthropic's reply are never put in the result.
 */
export async function checkAnthropicKey(key: string | undefined, fetchFn: typeof fetch = fetch): Promise<HealthCheck> {
  if (!key) return { name: ASSISTANT, level: "warn", detail: "ANTHROPIC_API_KEY is not set, so the assistant answers only by its built-in rules." };
  try {
    const res = await fetchFn(MODELS_URL, {
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01" },
      signal: AbortSignal.timeout(KEY_CHECK_TIMEOUT_MS),
      cache: "no-store",
    });
    if (res.ok) return { name: ASSISTANT, level: "ok", detail: "The API key is accepted by Anthropic (checked just now)." };
    if (res.status === 401 || res.status === 403) {
      return { name: ASSISTANT, level: "down", detail: "Anthropic rejected the API key (expired, revoked or wrong). The AI cannot answer until ANTHROPIC_API_KEY is replaced in Vercel and the site is redeployed. The built-in rules still work." };
    }
    if (res.status === 429) return { name: ASSISTANT, level: "warn", detail: "Anthropic is rate limiting this key right now. The key itself is accepted." };
    return { name: ASSISTANT, level: "warn", detail: `Anthropic answered with a ${res.status} just now. If this does not clear, check status.anthropic.com.` };
  } catch {
    return { name: ASSISTANT, level: "warn", detail: "Could not reach Anthropic to test the key just now. If this does not clear, check status.anthropic.com." };
  }
}

let keyCheckCache: { at: number; key: string; check: HealthCheck } | null = null;

/** The key check, remembered for a minute. The cache is keyed by the key, so replacing it is noticed at once. */
export async function cachedAnthropicKeyCheck(now = Date.now(), fetchFn: typeof fetch = fetch): Promise<HealthCheck> {
  const key = process.env.ANTHROPIC_API_KEY ?? "";
  if (keyCheckCache && keyCheckCache.key === key && now - keyCheckCache.at < KEY_CHECK_CACHE_MS) return keyCheckCache.check;
  const check = await checkAnthropicKey(key || undefined, fetchFn);
  keyCheckCache = { at: now, key, check };
  return check;
}

/** For tests: forget the remembered answer. */
export const resetKeyCheckCache = () => { keyCheckCache = null; };

/**
 * Quick checks that the pieces AdFlo relies on are in place. It reports what is configured, whether the database
 * answers and whether Anthropic accepts the AI key; it cannot see other providers' outages. Nothing here exposes a key or its value.
 */
export async function runHealthChecks(supabase: SupabaseClient): Promise<HealthCheck[]> {
  const checks: HealthCheck[] = [];
  const t0 = Date.now();
  const { error } = await supabase.from("plans").select("id", { head: true, count: "exact" });
  const ms = Date.now() - t0;
  checks.push(error
    ? { name: "Database", level: "down", detail: "The database did not answer. Check Supabase." }
    : { name: "Database", level: ms > 1500 ? "warn" : "ok", detail: `Answered in ${ms} ms.` });
  checks.push(getServiceRoleKey()
    ? { name: "Error logging", level: "ok", detail: "Server errors are recorded." }
    : { name: "Error logging", level: "warn", detail: "SUPABASE_SERVICE_ROLE_KEY is not set, so server errors are not recorded." });
  const { data: runs } = await supabase.from("job_runs").select("job, ran_at, ok, detail").in("job", ["cleanup-uploads", "purge-workspaces", "stray-accounts", "revenue-snapshot", ...AUTOMATION_JOBS.map((j) => j.job)]);
  const lastRun = (job: string) => ((runs ?? []) as (JobRun & { job: string })[]).find((r) => r.job === job) ?? null;
  checks.push(cleanupCheck(!!process.env.CRON_SECRET, lastRun("cleanup-uploads")));
  checks.push(cleanupCheck(!!process.env.CRON_SECRET, lastRun("purge-workspaces"), Date.now(), "Closed workspaces"));
  checks.push(cleanupCheck(!!process.env.CRON_SECRET, lastRun("stray-accounts"), Date.now(), "Stray accounts"));
  checks.push(cleanupCheck(!!process.env.CRON_SECRET, lastRun("revenue-snapshot"), Date.now(), "Revenue snapshot"));
  checks.push(...mailChecks());
  for (const spec of AUTOMATION_JOBS) checks.push(jobCheck(spec, !!process.env.CRON_SECRET, lastRun(spec.job)));
  checks.push(await cachedAnthropicKeyCheck());
  checks.push(process.env.DMS_ALLOW_DEV_MODE === "true"
    ? { name: "Development mode", level: "warn", detail: "DMS_ALLOW_DEV_MODE is on. Turn it off in production." }
    : { name: "Development mode", level: "ok", detail: "Off." });
  return checks;
}
