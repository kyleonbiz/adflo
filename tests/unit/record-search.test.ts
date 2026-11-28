import { describe, expect, it } from "vitest";
import { parseQuery, searchRecords, MAX_RECORD_HITS } from "@/lib/search/records";
import type { DashboardSources } from "@/lib/dashboard/logic";

const T = "2026-11-28";
const day = (n: number) => new Date(Date.parse(`${T}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const base: DashboardSources & { contacts: never[] } = { invoices: [], licenses: [], projects: [], vendors: [], equipment: [], contacts: [] };
const lic = (id: string, name: string, n: number, o: Record<string, unknown> = {}) => ({ id, name, category: "professional", issuer: "State Board", number: `N-${id}`, holder: "", expiresOn: day(n), notes: "", ...o }) as never;
const src = () => ({
  ...base,
  licenses: [lic("1", "Contractor license", 26), lic("2", "General liability insurance", 18, { category: "insurance", issuer: "Travelers", number: "GL-4471920" }), lic("3", "Old permit", -5), lic("4", "Business license", 300)],
  vendors: [{ id: "v1", name: "Blue Ridge Electric", contactName: "Sam Roe", email: "sam@blueridge.test", phone: "", category: "Construction & trades", notes: "", status: "active", documents: [{ id: "d", type: "Certificate of insurance", required: true, expiresOn: day(40) }], contractEndsOn: null }],
  equipment: [{ id: "e1", name: "Van 2", identifier: "VIN 1HG", location: "Shop", assignedTo: "Pat", type: "vehicle", serviceVendor: "", notes: "", status: "in_service", nextServiceOn: day(12), nextInspectionOn: null }],
  invoices: [{ id: "i1", number: "INV-1042", client: "Zed Co", clientEmail: "ap@zed.test", description: "Roof repair", amountCents: 125000, status: "sent", dueOn: day(5) }],
  contacts: [{ id: "c1", name: "Dana Customer", company: "Zed Co", email: "dana@zed.test", phone: "", category: "Customer", notes: "" }],
  projects: [{ id: "p1", name: "Office move", client: "Zed Co", description: "", tasks: [{ id: "t1", title: "Book movers", assignee: "Pat", dueOn: day(3), done: false }, { id: "t2", title: "Pack boxes", assignee: "", dueOn: null, done: true }] }],
}) as never;

describe("parseQuery", () => {
  it("separates the date filter from the words", () => {
    expect(parseQuery("insurance expiring")).toEqual({ words: ["insurance"], filter: "expiring" });
    expect(parseQuery("Expired")).toEqual({ words: [], filter: "expired" });
    expect(parseQuery("  van  ")).toEqual({ words: ["van"], filter: "none" });
  });
});

describe("searchRecords", () => {
  it("finds a record by name, number, company, person or place across every service", () => {
    const titles = (q: string) => searchRecords(src(), q, T).map((h) => h.title);
    expect(titles("contractor")).toEqual(["Contractor license"]);
    expect(titles("GL-4471920")).toEqual(["General liability insurance"]);
    expect(titles("blueridge")).toEqual(["Blue Ridge Electric"]);
    expect(titles("pat")).toEqual(expect.arrayContaining(["Van 2", "Book movers"]));
    expect(titles("1HG")).toEqual(["Van 2"]);
    expect(titles("zed")).toEqual(expect.arrayContaining(["INV-1042 · Zed Co", "Dana Customer", "Office move"]));
  });

  it("needs every word, puts title matches first, and ignores done tasks", () => {
    expect(searchRecords(src(), "zed roof", T).map((h) => h.title)).toEqual(["INV-1042 · Zed Co"]);
    expect(searchRecords(src(), "pack", T)).toEqual([]);
    const first = searchRecords(src(), "insurance", T);
    expect(first[0].title).toBe("General liability insurance"); // the title says it; the vendor only has an insurance document
    expect(first.map((h) => h.kind)).toContain("Vendor");
  });

  it("says what each one is and where it goes", () => {
    const [h] = searchRecords(src(), "contractor", T);
    expect(h).toMatchObject({ kind: "License", href: "/app/licenses?q=Contractor%20license", dueOn: day(26) });
    expect(h.detail).toContain("26 days");
    expect(searchRecords(src(), "van", T)[0].href).toBe("/app/equipment?q=Van%202");
  });

  it("'expiring' lists what ends in the next 60 days, soonest first, from licenses, vendor documents and equipment (not tasks or invoices, which fall due rather than expire)", () => {
    const hits = searchRecords(src(), "expiring", T);
    expect(hits.map((h) => h.title)).toEqual(["Old permit", "Van 2", "General liability insurance", "Contractor license", "Blue Ridge Electric"]);
    expect(hits.map((h) => h.dueOn)).toEqual([...hits.map((h) => h.dueOn)].sort());
    expect(hits.map((h) => h.title)).not.toContain("Business license"); // 300 days away
    expect(hits.map((h) => h.title)).toContain("Old permit"); // already ended counts too
  });

  it("combines words with the filter, and 'expired' is only what has ended", () => {
    expect(searchRecords(src(), "insurance expiring", T).map((h) => h.title)).toEqual(["General liability insurance", "Blue Ridge Electric"]);
    expect(searchRecords(src(), "expired", T).map((h) => h.title)).toEqual(["Old permit"]);
  });

  it("offers nothing for an empty box, and caps the list", () => {
    expect(searchRecords(src(), "   ", T)).toEqual([]);
    const many = { ...base, licenses: Array.from({ length: 20 }, (_, i) => lic(`m${i}`, `Permit ${i}`, 10)) } as never;
    expect(searchRecords(many, "permit", T)).toHaveLength(MAX_RECORD_HITS);
  });

  it("survives records with missing fields", () => {
    const odd = { ...base, licenses: [{ id: "x", name: "Odd", expiresOn: day(5) }], vendors: [{ id: "y", name: "Odd vendor", documents: [] }] } as never;
    expect(searchRecords(odd, "odd", T).map((h) => h.title).sort()).toEqual(["Odd", "Odd vendor"]);
  });
});
