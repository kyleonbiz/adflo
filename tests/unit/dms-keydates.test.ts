import { describe, expect, it } from "vitest";
import { extractKeyDates } from "@/lib/dms/keydates";

describe("extractKeyDates", () => {
  it("finds labelled dates on a permit", () => {
    expect(extractKeyDates("CITY BUSINESS PERMIT\nDate issued: 01/05/2026\nExpiration date: 01/05/2027\nRenewal date: December 1, 2026")).toEqual({ issuedOn: "2026-01-05", startsOn: null, expiresOn: "2027-01-05", renewalOn: "2026-12-01" });
  });
  it("finds warranty and certification wording", () => {
    expect(extractKeyDates("Purchase date: 2026-03-02\nWarranty expires 2031-03-02")).toMatchObject({ startsOn: "2026-03-02", expiresOn: "2031-03-02" });
    expect(extractKeyDates("Valid through: 06/30/2027")).toMatchObject({ expiresOn: "2027-06-30" });
  });
  it("returns null when no date is labelled, and never invents one", () => {
    expect(extractKeyDates("Meeting notes from 2026-02-02, nothing about terms")).toBeNull();
    expect(extractKeyDates("")).toBeNull();
  });
});
