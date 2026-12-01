import { describe, expect, it } from "vitest";
import { applyProposal, type Proposal } from "@/lib/assistant/proposal";
import { partyRuleTurn } from "@/lib/assistant/party-rule";
import { sampleContacts } from "../support/contacts-sample-data";
import { sampleVendors } from "../support/vendors-sample-data";

const today = "2026-06-15";
const NOW = Date.parse("2026-06-15T12:00:00Z");
const turn = (m: string) => partyRuleTurn(m, NOW, () => "p-test");
const ctx = (over: Partial<Parameters<typeof applyProposal>[1]> = {}) => ({ today, now: NOW, contacts: [], vendors: [], invoices: [], newId: (x: string) => `${x}-1`, ...over });

describe("contact and vendor rule replies", () => {
  it("turns a plain request into a contact card, and approving it makes the contact", () => {
    const t = turn("Add a lead named Jane Roe at Roe Roofing, jane@roe.example, 555-123-4567")!;
    expect(t.proposals).toHaveLength(1);
    const p = t.proposals![0] as Proposal;
    expect(p).toMatchObject({ service: "contacts", fields: { name: "Jane Roe", email: "jane@roe.example", company: "Roe Roofing", category: "Lead" } });
    expect(t.text).toMatch(/Approve/);
    const r = applyProposal(p, ctx());
    expect(r.ok).toBe(true);
    if (r.ok && r.kind === "contacts") expect(r.record).toMatchObject({ name: "Jane Roe", email: "jane@roe.example", company: "Roe Roofing", category: "Lead" });
  });

  it("turns a plain request into a vendor card, and approving it makes the vendor with its required documents", () => {
    const t = turn("Add Ridgeline Supply as a vendor, contact Dana Cole, dana@ridgeline.example, category Supplies")!;
    const p = t.proposals![0] as Proposal;
    expect(p).toMatchObject({ service: "vendors", fields: { name: "Ridgeline Supply", contactName: "Dana Cole", email: "dana@ridgeline.example", category: "Supplies" } });
    const r = applyProposal(p, ctx());
    expect(r.ok).toBe(true);
    if (r.ok && r.kind === "vendors") {
      expect(r.record).toMatchObject({ name: "Ridgeline Supply", status: "onboarding" });
      expect(r.record.documents.length).toBeGreaterThan(0);
    }
  });

  it("approving something already there is refused, not saved twice", () => {
    const existing = sampleContacts(today)[0];
    const p = turn(`add ${existing.name} as a contact, ${existing.email}`)!.proposals![0] as Proposal;
    const r = applyProposal(p, ctx({ contacts: [existing] }));
    expect(r.ok).toBe(false);
    const v = sampleVendors(today)[0];
    const pv = turn(`add ${v.name} as a vendor, ${v.email}`)!.proposals![0] as Proposal;
    expect(applyProposal(pv, ctx({ vendors: [v] })).ok).toBe(false);
  });

  it("asks for what is missing and links to the form with the rest filled in", () => {
    const noEmail = turn("add a vendor named Ridgeline Supply")!;
    expect(noEmail.proposals).toBeUndefined();
    expect(noEmail.text).toMatch(/email address/);
    expect(noEmail.links![0].href).toContain("name=Ridgeline");
    const noName = turn("add a lead jane@roe.example")!;
    expect(noName.text).toMatch(/What is their name/);
    expect(noName.links![0].href).toContain("add=1");
  });

  it("refuses to pass along a card number", () => {
    const t = turn("add a contact named Pat Lee 4111 1111 1111 1111");
    if (t) {
      expect(t.proposals).toBeUndefined();
      expect(JSON.stringify(t)).not.toContain("4111");
    }
  });

  it("leaves everything else to the other rules and the AI", () => {
    for (const m of ["add a contact", "new vendor", "what contacts do I have?", "invoice Acme $500", "remind me to call Jane tomorrow", "How are we doing?"]) expect(turn(m)).toBeNull();
  });
});
