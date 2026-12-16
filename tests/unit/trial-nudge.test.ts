import { describe, expect, it } from "vitest";
import { daysAway, dueNudge, inactiveCandidate, trialNudgeEmail, type TrialClient } from "@/lib/control/trial-nudge";

const NOW = new Date("2026-11-24T15:00:00Z");
const hours = (h: number) => new Date(NOW.getTime() + h * 3_600_000).toISOString();
const trial = (o: Partial<TrialClient> = {}): TrialClient => ({ selfServe: true, status: "trial", workspaceId: null, hasSubscription: false, endsAt: hours(20), endingSentAt: null, endedSentAt: null, midwaySentAt: null, inactiveSentAt: null, checkinSentAt: null, ...o });

describe("dueNudge", () => {
  it("sends the ending email once the trial is within a day and a bit of ending, and not before", () => {
    expect(dueNudge(trial({ endsAt: hours(20) }), NOW)).toBe("ending");
    expect(dueNudge(trial({ endsAt: hours(30) }), NOW)).toBe("ending");
    expect(dueNudge(trial({ endsAt: hours(48) }), NOW)).toBeNull();
  });

  it("sends the ended email for a trial that ended in the last few days, then never", () => {
    expect(dueNudge(trial({ endsAt: hours(-2) }), NOW)).toBe("ended");
    expect(dueNudge(trial({ endsAt: hours(-90) }), NOW)).toBe("ended");
    expect(dueNudge(trial({ endsAt: hours(-120) }), NOW)).toBeNull();
  });

  it("sends each email only once", () => {
    expect(dueNudge(trial({ endingSentAt: hours(-1) }), NOW)).toBeNull();
    expect(dueNudge(trial({ endsAt: hours(-2), endedSentAt: hours(-1) }), NOW)).toBeNull();
    expect(dueNudge(trial({ endsAt: hours(-2), endingSentAt: hours(-20) }), NOW)).toBe("ended"); // the earlier one does not stop the later one
  });

  it("nudges a trial whether or not it has its own workspace yet", () => {
    expect(dueNudge(trial({ workspaceId: "w1" }), NOW)).toBe("ending");
  });

  it("leaves out anyone who has paid, is not a self-serve trial, or has no end date", () => {
    for (const o of [{ hasSubscription: true }, { selfServe: false }, { status: "active" }, { endsAt: null }, { endsAt: "nonsense" }]) expect(dueNudge(trial(o), NOW)).toBeNull();
  });
});

describe("dueNudge summary and check-in", () => {
  it("sends the summary from day 5 until the last two days, once", () => {
    expect(dueNudge(trial({ endsAt: hours(9 * 24) }), NOW)).toBe("midway");
    expect(dueNudge(trial({ endsAt: hours(100) }), NOW)).toBe("midway");
    expect(dueNudge(trial({ endsAt: hours(9 * 24 + 5) }), NOW)).toBeNull();
    expect(dueNudge(trial({ endsAt: hours(48) }), NOW)).toBeNull();
    expect(dueNudge(trial({ endsAt: hours(100), midwaySentAt: hours(-80) }), NOW)).toBe("checkin");
  });

  it("sends the check-in at day 7, after the summary, and never two in-trial emails within two days", () => {
    expect(dueNudge(trial({ endsAt: hours(7 * 24), midwaySentAt: hours(-48) }), NOW)).toBe("checkin");
    expect(dueNudge(trial({ endsAt: hours(7 * 24 + 10), midwaySentAt: hours(-48) }), NOW)).toBeNull(); // not yet day 7
    expect(dueNudge(trial({ endsAt: hours(7 * 24), midwaySentAt: hours(-20) }), NOW)).toBeNull(); // the summary went yesterday
    expect(dueNudge(trial({ endsAt: hours(7 * 24), midwaySentAt: hours(-80), checkinSentAt: hours(-1) }), NOW)).toBeNull();
    expect(dueNudge(trial({ endsAt: hours(7 * 24), midwaySentAt: hours(-80), inactiveSentAt: hours(-30) }), NOW)).toBeNull(); // a nudge went yesterday
  });

  it("is never due once paid, and the ending email always comes, whatever went before", () => {
    expect(dueNudge(trial({ endsAt: hours(100), hasSubscription: true }), NOW)).toBeNull();
    expect(dueNudge(trial({ endsAt: hours(20), midwaySentAt: hours(-5), checkinSentAt: hours(-5) }), NOW)).toBe("ending");
  });
});

describe("inactiveCandidate", () => {
  it("applies from day 4 until the last three days, when nothing else is due", () => {
    expect(inactiveCandidate(trial({ endsAt: hours(200) }), NOW)).toBe(true);
    expect(inactiveCandidate(trial({ endsAt: hours(100) }), NOW)).toBe(true);
    expect(inactiveCandidate(trial({ endsAt: hours(300) }), NOW)).toBe(false); // under four days old
    expect(inactiveCandidate(trial({ endsAt: hours(72) }), NOW)).toBe(false); // the last three days belong to the ending email
    expect(inactiveCandidate(trial({ endsAt: hours(-5) }), NOW)).toBe(false);
  });

  it("is once only, never for someone who has paid, and not within two days of another in-trial email", () => {
    expect(inactiveCandidate(trial({ endsAt: hours(200), inactiveSentAt: hours(-1) }), NOW)).toBe(false);
    expect(inactiveCandidate(trial({ endsAt: hours(200), hasSubscription: true }), NOW)).toBe(false);
    expect(inactiveCandidate(trial({ endsAt: hours(100), midwaySentAt: hours(-20) }), NOW)).toBe(false);
    expect(inactiveCandidate(trial({ endsAt: hours(100), checkinSentAt: hours(-20) }), NOW)).toBe(false);
    expect(inactiveCandidate(trial({ endsAt: hours(100), midwaySentAt: hours(-80) }), NOW)).toBe(true);
    expect(inactiveCandidate(trial({ selfServe: false, endsAt: hours(200) }), NOW)).toBe(false);
  });
});

describe("daysAway", () => {
  it("counts whole days since the owner was last seen, and is null when unknown", () => {
    expect(daysAway(hours(-24 * 5 - 3), NOW)).toBe(5);
    expect(daysAway(hours(-10), NOW)).toBe(0);
    expect(daysAway(null, NOW)).toBeNull();
    expect(daysAway("nonsense", NOW)).toBeNull();
  });
});

describe("trialNudgeEmail", () => {
  it("says what happens and links to the continue page, in one line per name", () => {
    const m = trialNudgeEmail("ending", { company: "Acme\r\nRoofing", ownerName: "Pat Lee", continueUrl: "https://www.adflo.pro/trial/continue" });
    expect(m.subject).toBe("Your AdFlo trial ends soon");
    expect(m.text).toContain("Hi Pat,");
    expect(m.text).toContain("https://www.adflo.pro/trial/continue");
    expect(m.text).not.toMatch(/\r/);
    expect(trialNudgeEmail("ended", { company: "Acme", ownerName: "", continueUrl: "https://x.test/c" }).subject).toBe("Your AdFlo trial has ended");
    expect(m.text).toContain("Administrative Operations Platform");
  });
});
