import { describe, expect, it } from "vitest";
import { formatDayLong } from "@/lib/dates";
import { documentExpiryItems } from "@/lib/documents/expiry-bell";

const today = "2026-12-14";
const doc = (id: string, displayName: string, expiresOn: string) => ({ id, displayName, expiresOn });

describe("documentExpiryItems", () => {
  it("shows documents expiring within 60 days, and expired ones, as bell items", () => {
    const items = documentExpiryItems([doc("a", "Insurance certificate", "2027-01-20")], today);
    expect(items).toEqual([{
      id: "docexp-a-2027-01-20", area: "Documents", severity: "warning", label: "Expiring",
      text: `Insurance certificate expires ${formatDayLong("2027-01-20")}`,
      href: "/app?q=Insurance%20certificate",
    }]);
  });

  it("marks expired documents critical and says when they expired", () => {
    const [item] = documentExpiryItems([doc("b", "Licence copy", "2026-12-10")], today);
    expect(item.severity).toBe("critical");
    expect(item.label).toBe("Expired");
    expect(item.text.startsWith("Licence copy expired ")).toBe(true);
  });

  it("says 'expires today' on the day itself", () => {
    const [item] = documentExpiryItems([doc("c", "Permit", today)], today);
    expect(item.text).toBe("Permit expires today");
    expect(item.severity).toBe("warning");
  });

  it("leaves out documents beyond the 60-day horizon", () => {
    expect(documentExpiryItems([doc("d", "Lease", "2027-03-01")], today)).toEqual([]);
  });

  it("puts the most urgent first", () => {
    const items = documentExpiryItems([doc("e", "Later", "2027-01-30"), doc("f", "Soonest", "2026-12-20"), doc("g", "Past", "2026-12-01")], today);
    expect(items.map((i) => i.text.split(" ")[0])).toEqual(["Past", "Soonest", "Later"]);
  });

  it("changes the id when the expiry day changes, so a new date shows as new", () => {
    const before = documentExpiryItems([doc("h", "Van", "2026-12-20")], today)[0].id;
    const after = documentExpiryItems([doc("h", "Van", "2027-01-05")], today)[0].id;
    expect(before).not.toBe(after);
  });
});
