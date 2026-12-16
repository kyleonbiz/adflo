import { describe, expect, it } from "vitest";
import { summarizeTrial, trialCheckinEmail, trialInactiveEmail, trialMidwayEmail } from "@/lib/control/trial-midway";

const TODAY = "2026-12-11";
const d = { company: "Acme Roofing", ownerName: "Pat Lee", daysLeft: 7, appUrl: "https://www.adflo.pro/app/overview", continueUrl: "https://www.adflo.pro/trial/continue" };

describe("summarizeTrial", () => {
  it("counts renewals in the next 60 days, soonest first, and what has already expired", () => {
    const s = summarizeTrial({ totalRecords: 9, documents: 2, licenses: [
      { name: "State license", expiresOn: "2027-01-20" }, { name: "City license", expiresOn: "2026-12-20" },
      { name: "Old permit", expiresOn: "2026-12-01" }, { name: "Far away", expiresOn: "2027-09-01" }, { name: "Bad", expiresOn: "soon" },
    ] }, TODAY);
    expect(s.soon.map((x) => [x.name, x.days])).toEqual([["City license", 9], ["State license", 40]]);
    expect(s.expired).toBe(1);
    expect(s.tracked).toBe(9);
    expect(s.ownWork).toBe(true);
  });

  it("does not count the five example records as the owner's own work", () => {
    expect(summarizeTrial({ totalRecords: 5, documents: 0, licenses: [] }, TODAY).ownWork).toBe(false);
    expect(summarizeTrial({ totalRecords: 5, documents: 1, licenses: [] }, TODAY).ownWork).toBe(true);
    expect(summarizeTrial({ totalRecords: 6, documents: 0, licenses: [] }, TODAY).ownWork).toBe(true);
  });
});

describe("trialMidwayEmail", () => {
  it("summarizes what is tracked, names the next renewals and the days left", () => {
    const s = summarizeTrial({ totalRecords: 8, documents: 3, licenses: [{ name: "City license", expiresOn: "2026-12-20" }] }, TODAY);
    const m = trialMidwayEmail(s, d);
    expect(m.subject).toBe("1 renewal coming up: your AdFlo trial so far");
    expect(m.text).toContain("City license: December 20, 2026 (in 9 days)");
    expect(m.text).toContain("7 days left in your free trial");
    expect(m.text).toContain("Records tracked: 8");
    expect(m.text).toContain("/trial/continue");
    expect(m.html).toContain("Documents stored");
  });

  it("says plainly when nothing is due soon", () => {
    const m = trialMidwayEmail(summarizeTrial({ totalRecords: 8, documents: 0, licenses: [] }, TODAY), { ...d, daysLeft: 1 });
    expect(m.text).toContain("Nothing is due in the next 60 days");
    expect(m.text).toContain("1 day left");
  });

  it("helps someone who has added nothing yet to start, without a summary", () => {
    const m = trialMidwayEmail(summarizeTrial({ totalRecords: 5, documents: 0, licenses: [] }, TODAY), d);
    expect(m.subject).toMatch(/add your first records/i);
    expect(m.text).toContain("1. Add your licenses");
    expect(m.text).not.toContain("Records tracked");
  });

  it("keeps names to one line and out of the markup", () => {
    const s = summarizeTrial({ totalRecords: 8, documents: 0, licenses: [{ name: "A<b>\r\nB", expiresOn: "2026-12-20" }] }, TODAY);
    const m = trialMidwayEmail(s, d);
    expect(m.html).not.toContain("<b>");
    expect(m.text).toContain("A b B: December 20");
  });
});

describe("trialInactiveEmail", () => {
  const away = { company: "Acme Roofing", ownerName: "Pat Lee", daysAway: 5, daysLeft: 9, appUrl: "https://www.adflo.pro/app/overview", continueUrl: "https://www.adflo.pro/trial/continue" };

  it("gives one real reason to come back: the soonest deadline being watched", () => {
    const s = summarizeTrial({ totalRecords: 8, documents: 1, licenses: [{ name: "City license", expiresOn: "2026-12-20" }, { name: "State license", expiresOn: "2027-01-20" }] }, TODAY);
    const m = trialInactiveEmail(s, away);
    expect(m.subject).toBe("City license expires in 9 days: pick up where you left off");
    expect(m.text).toContain("5 days since you last opened AdFlo");
    expect(m.text).toContain("9 days left");
    expect(m.text).toContain("City license expires December 20, 2026");
    expect(m.text).toContain("just reply to this email");
    expect(m.html).toContain("Pick up where you left off");
  });

  it("without a deadline, says how to start instead", () => {
    const m = trialInactiveEmail(summarizeTrial({ totalRecords: 5, documents: 0, licenses: [] }, TODAY), { ...away, daysAway: 1, daysLeft: 1 });
    expect(m.subject).toBe("Pick up where you left off in AdFlo");
    expect(m.text).toContain("1 day since");
    expect(m.text).toContain("about ten minutes");
  });
});

describe("trialCheckinEmail", () => {
  it("is a short note that asks how it is going and invites a reply, with no summary or button", () => {
    const m = trialCheckinEmail({ company: "Acme Roofing", ownerName: "Pat Lee", daysLeft: 7 });
    expect(m.subject).toBe("How is AdFlo going for Acme Roofing?");
    expect(m.text).toContain("Hi Pat,");
    expect(m.text).toContain("a week into your free AdFlo trial for Acme Roofing, with 7 days left");
    expect(m.text).toContain("Reply to this email");
    expect(m.text).toContain("The AdFlo team");
    expect(m.text).not.toContain("http");
    expect(m.html).not.toContain("Or paste this link"); // no button
  });

  it("keeps names to one line and out of the markup", () => {
    const m = trialCheckinEmail({ company: "A<b>\r\nB", ownerName: "", daysLeft: 1 });
    expect(m.text).toContain("Hi there,");
    expect(m.text).toContain("1 day left");
    expect(m.html).not.toContain("<b>");
  });
});
