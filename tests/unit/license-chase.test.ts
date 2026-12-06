import { describe, expect, it } from "vitest";
import { MAX_NUDGES, NUDGE_GAP_DAYS, logLicenseNudge, nudgeEmail, nudgeTargets } from "@/lib/licenses/auto-chase";
import { renewLicense } from "@/lib/licenses/logic";
import type { License } from "@/lib/licenses/types";

const TODAY = "2026-12-07";
const lic = (over: Partial<License> = {}): License => ({
  id: "l1", name: "General liability insurance", category: "insurance", issuer: "", number: "", holder: "", issuedOn: "2025-12-01",
  expiresOn: "2026-12-20", renewalTermMonths: 12, reminderDays: [60, 30, 7], stage: "not_started", requiredDocuments: [], notes: "",
  ...over,
});

describe("license chase: who gets a nudge", () => {
  it("nudges a renewal that has not started and is inside its window", () => {
    const t = nudgeTargets([lic()], TODAY);
    expect(t.map((x) => x.license.id)).toEqual(["l1"]);
    expect(t[0].sent).toBe(0);
  });

  it("nudges a renewal in progress, and an expired one", () => {
    const ids = nudgeTargets([lic({ id: "a", stage: "in_progress" }), lic({ id: "b", expiresOn: "2026-11-30" })], TODAY).map((x) => x.license.id);
    expect(ids.sort()).toEqual(["a", "b"]);
  });

  it("never nudges a submitted renewal, or one that is still comfortably active", () => {
    expect(nudgeTargets([lic({ stage: "submitted" })], TODAY)).toEqual([]);
    expect(nudgeTargets([lic({ expiresOn: "2027-09-01" })], TODAY)).toEqual([]);
  });

  it("waits a week between nudges, then nudges again", () => {
    const last = (days: number) => new Date(Date.parse(`${TODAY}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);
    expect(nudgeTargets([lic({ autoNudgedOn: [last(NUDGE_GAP_DAYS - 1)] })], TODAY)).toEqual([]);
    expect(nudgeTargets([lic({ autoNudgedOn: [last(NUDGE_GAP_DAYS)] })], TODAY)).toHaveLength(1);
  });

  it("stops after the cap, so a forgotten renewal does not nag forever", () => {
    const old = Array.from({ length: MAX_NUDGES }, (_, i) => `2026-0${i + 1}-01`);
    expect(nudgeTargets([lic({ autoNudgedOn: old })], TODAY)).toEqual([]);
  });

  it("puts the most urgent first", () => {
    const ids = nudgeTargets([lic({ id: "later", expiresOn: "2027-01-10" }), lic({ id: "soon", expiresOn: "2026-12-10" })], TODAY).map((x) => x.license.id);
    expect(ids).toEqual(["soon", "later"]);
  });
});

describe("license chase: the record", () => {
  it("logs each nudge on the licence, capped to the last few", () => {
    const once = logLicenseNudge(lic(), TODAY);
    expect(once.autoNudgedOn).toEqual([TODAY]);
    const full = logLicenseNudge(lic({ autoNudgedOn: Array.from({ length: 20 }, () => "2026-01-01") }), TODAY);
    expect(full.autoNudgedOn).toHaveLength(MAX_NUDGES);
  });

  it("starts fresh after a renewal", () => {
    const renewed = renewLicense(lic({ autoNudgedOn: [TODAY] }), TODAY, { expiresOn: "2027-12-20" });
    expect(renewed.autoNudgedOn).toEqual([]);
  });
});

describe("license chase: the email", () => {
  it("counts the renewals, lists each with the days left, and escapes names", () => {
    const targets = nudgeTargets([lic({ name: "Bond <script>", requiredDocuments: [{ id: "d", label: "COI", received: false }] }), lic({ id: "b", name: "Permit", expiresOn: "2026-12-10" })], TODAY);
    const mail = nudgeEmail(targets, TODAY, { team: "Acme Roofing", appUrl: "https://www.adflo.pro/app/licenses" });
    expect(mail.subject).toBe("2 renewals still to start in AdFlo");
    expect(mail.text).toContain("- Permit: 3 days left");
    expect(mail.text).toContain("1 document still needed");
    expect(mail.html).not.toContain("<script>");
    expect(mail.html).toContain("&lt;script&gt;");
  });
});
