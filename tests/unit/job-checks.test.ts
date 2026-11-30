import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { jobCheck, mailChecks } from "@/lib/control/health";
import { AUTOMATION_JOBS } from "@/lib/control/jobs";

const NOW = Date.parse("2026-11-30T15:00:00Z");
const ago = (h: number) => new Date(NOW - h * 3_600_000).toISOString();
const spec = AUTOMATION_JOBS.find((j) => j.job === "vendor-chase")!;
const crons = (JSON.parse(readFileSync("vercel.json", "utf8")) as { crons: { path: string; schedule: string }[] }).crons;

describe("every scheduled job is watched", () => {
  const original = new Set(["cleanup-uploads", "purge-workspaces", "stray-accounts", "revenue-snapshot", "onboarding-reminders"]);

  it("each cron in vercel.json is either one of the original cleanup jobs or has a monitoring entry that says when it runs", () => {
    for (const c of crons) {
      const job = c.path.split("/").pop()!;
      if (original.has(job)) continue;
      const s = AUTOMATION_JOBS.find((j) => j.job === job);
      expect(s, `${job} is scheduled but not monitored`).toBeDefined();
      const [min, hour, , , dow] = c.schedule.split(" ");
      expect(s!.when, job).toContain(`${hour.padStart(2, "0")}:${min.padStart(2, "0")} UTC`);
      if (dow === "1-5") expect(s!.when).toMatch(/weekdays/);
      if (dow === "1") expect(s!.when).toMatch(/Mondays/);
    }
  });

  it("every monitored job is actually scheduled", () => {
    for (const s of AUTOMATION_JOBS) expect(crons.some((c) => c.path.endsWith(`/${s.job}`)), s.job).toBe(true);
  });
});

describe("jobCheck", () => {
  it("warns when the secret is missing, or the job has never run, saying when it should", () => {
    expect(jobCheck(spec, false, null, NOW)).toMatchObject({ level: "warn", detail: expect.stringContaining("CRON_SECRET") });
    expect(jobCheck(spec, true, null, NOW)).toMatchObject({ level: "warn", detail: expect.stringContaining("weekdays at 14:37 UTC") });
  });

  it("is fine after a good recent run, and shows its counts", () => {
    expect(jobCheck(spec, true, { ran_at: ago(5), ok: true, detail: "3 sent, 0 failed, 2 workspaces on" }, NOW)).toEqual({ name: "Vendor document chase", level: "ok", detail: "Last ran 5 hours ago. 3 sent, 0 failed, 2 workspaces on" });
  });

  it("warns on a failed run and on a silence that is too long, with a weekday job allowed its weekend", () => {
    expect(jobCheck(spec, true, { ran_at: ago(2), ok: false, detail: "1 failed" }, NOW)).toMatchObject({ level: "warn", detail: expect.stringContaining("hit a problem") });
    expect(jobCheck(spec, true, { ran_at: ago(72), ok: true, detail: "" }, NOW).level).toBe("ok"); // Friday to Monday
    expect(jobCheck(spec, true, { ran_at: ago(100), ok: true, detail: "" }, NOW)).toMatchObject({ level: "warn", detail: expect.stringContaining("check Cron Jobs") });
    const daily = AUTOMATION_JOBS.find((j) => j.job === "trial-nudges")!;
    expect(jobCheck(daily, true, { ran_at: ago(40), ok: true, detail: "" }, NOW).level).toBe("warn");
    const monthly = AUTOMATION_JOBS.find((j) => j.job === "monthly-billing")!;
    expect(jobCheck(monthly, true, { ran_at: ago(24 * 20), ok: true, detail: "" }, NOW).level).toBe("ok");
    expect(jobCheck(monthly, true, { ran_at: ago(24 * 40), ok: true, detail: "" }, NOW).detail).toContain("40 days ago");
  });
});

describe("mailChecks", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("warns for each way of sending that is not set up, and is quiet when it is", () => {
    vi.stubEnv("RESEND_API_KEY", ""); vi.stubEnv("SMTP_USER", ""); vi.stubEnv("SMTP_PASSWORD", "");
    expect(mailChecks().map((c) => [c.name, c.level])).toEqual([["Reminder email", "warn"], ["Onboarding email", "warn"]]);
    vi.stubEnv("RESEND_API_KEY", "re_x");
    expect(mailChecks().map((c) => c.level)).toEqual(["ok", "warn"]);
    vi.stubEnv("SMTP_USER", "u"); vi.stubEnv("SMTP_PASSWORD", "p");
    expect(mailChecks().map((c) => c.level)).toEqual(["ok", "ok"]);
  });
});
