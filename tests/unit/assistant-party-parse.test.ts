import { describe, expect, it } from "vitest";
import { parsePartyRequest } from "@/lib/assistant/party-parse";

const contact = (s: string) => { const r = parsePartyRequest(s); if (r.kind !== "contact") throw new Error(`${s} -> ${JSON.stringify(r)}`); return r; };
const vendor = (s: string) => { const r = parsePartyRequest(s); if (r.kind !== "vendor") throw new Error(`${s} -> ${JSON.stringify(r)}`); return r; };

describe("parsePartyRequest: contacts", () => {
  it("reads a name, email, phone, company and kind", () => {
    expect(contact("Add a lead named Jane Roe at Roe Roofing, jane@roe.com, 555-123-4567")).toEqual({
      kind: "contact", missing: [], fields: { name: "Jane Roe", email: "jane@roe.com", phone: "555-123-4567", company: "Roe Roofing", category: "Lead" },
    });
    expect(contact("add Jane Roe as a lead").fields).toEqual({ name: "Jane Roe", category: "Lead" });
    expect(contact("new customer John Smith 555-123-4567").fields).toEqual({ name: "John Smith", phone: "555-123-4567", category: "Customer" });
    expect(contact("Add a contact named Pat Lee").fields).toEqual({ name: "Pat Lee" });
  });

  it("copes with the different ways of saying it", () => {
    expect(contact("hey Addy, could you add Jane Roe to my contacts").fields.name).toBe("Jane Roe");
    expect(contact("save Jane Roe in my address book as a partner").fields).toEqual({ name: "Jane Roe", category: "Partner" });
    expect(contact("create a new client: Maria Gomez, maria@gomez.example").fields).toEqual({ name: "Maria Gomez", email: "maria@gomez.example", category: "Customer" });
    expect(contact("add Sam Ito (sam@ito.example) as a contact").fields).toEqual({ name: "Sam Ito", email: "sam@ito.example" });
    expect(contact("add jane roe as a lead").fields.name).toBe("Jane Roe"); // all lowercase gets capitals
    expect(contact("add Jane Roe as a contact, works at Acme Co").fields).toEqual({ name: "Jane Roe", company: "Acme Co" });
    expect(contact("add a contact: Jane Roe, Roe Roofing").fields).toEqual({ name: "Jane Roe", company: "Roe Roofing" });
  });

  it("asks for the name when only other details are given", () => {
    expect(contact("add 5551234567 as a contact")).toMatchObject({ missing: ["name"], fields: { phone: "5551234567" } });
    expect(contact("add a lead jane@roe.com")).toMatchObject({ missing: ["name"], fields: { email: "jane@roe.com", category: "Lead" } });
  });
});

describe("parsePartyRequest: vendors", () => {
  it("reads a vendor with its contact person, email, phone and category", () => {
    expect(vendor("Add Ridgeline Supply as a vendor, contact Dana Cole, dana@ridgeline.com, 555-222-3333, category Supplies")).toEqual({
      kind: "vendor", missing: [], fields: { name: "Ridgeline Supply", contactName: "Dana Cole", email: "dana@ridgeline.com", phone: "555-222-3333", category: "Supplies" },
    });
    expect(vendor("new vendor: ABC Plumbing, abc@plumbing.example").fields).toEqual({ name: "ABC Plumbing", email: "abc@plumbing.example" });
    expect(vendor("add a supplier named Bank of Oakland, help@bankoak.example").fields.name).toBe("Bank of Oakland");
    expect(vendor("add a subcontractor Lopez Electric, lopez@electric.example, category plumbing").fields.category).toBe("Construction & trades");
  });

  it("only sets a category it can match, and never invents one", () => {
    expect(vendor("add vendor Zeta Co, z@zeta.example, category Supplies").fields.category).toBe("Supplies");
    expect(vendor("add vendor Zeta Co, z@zeta.example, category banana").fields.category).toBeUndefined();
  });

  it("asks for the email, which vendors need", () => {
    expect(vendor("add a vendor named Ridgeline Supply")).toMatchObject({ missing: ["email"], fields: { name: "Ridgeline Supply" } });
    expect(vendor("add a vendor dana@ridgeline.com")).toMatchObject({ missing: ["name"], fields: { email: "dana@ridgeline.com" } });
  });
});

describe("parsePartyRequest: steps aside unless it is clear", () => {
  it("leaves unclear or other requests to the form and the AI", () => {
    for (const s of [
      "", "add Jane Roe works at Acme Co", "add a contact", "new vendor", "add a vendor", "contacts", "What contacts do I have?", "show my vendors", "who is my plumber",
      "could you put Jane Roe from the roofing job in my address book as a lead", // a name with a sentence in it: the AI reads this one
      "add a contact and then send them an email about the quote and also call them tomorrow morning", "remind me to add a vendor",
      "add the vendor and customer Pat", "invoice Acme $500",
    ]) expect(parsePartyRequest(s).kind, s).toBe("none");
  });

  it("does not take a card number or a long number for a phone or a name", () => {
    const r = parsePartyRequest("add a contact named Pat Lee 4111 1111 1111 1111");
    expect(JSON.stringify(r)).not.toContain("4111");
  });
});
