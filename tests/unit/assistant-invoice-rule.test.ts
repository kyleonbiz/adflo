import { describe, expect, it } from "vitest";
import { invoiceRuleTurn } from "@/lib/assistant/invoice-rule";
import { applyProposal, type Proposal } from "@/lib/assistant/proposal";
import { sampleInvoices } from "../support/invoices-sample-data";

const today = "2026-06-15";
const NOW = Date.parse("2026-06-15T12:00:00Z");
const turn = (m: string) => invoiceRuleTurn(m, today, NOW, () => "p-test");

describe("invoice rule reply", () => {
  it("turns a plain request into an Approve card that saves nothing by itself", () => {
    const t = turn("Invoice Acme Roofing $2,500 for the flashing repair due Friday")!;
    expect(t.proposals).toHaveLength(1);
    const p = t.proposals![0] as Proposal;
    expect(p).toMatchObject({ service: "invoices", id: "p-test", fields: { client: "Acme Roofing", amount: "2500.00", dueOn: "2026-06-19", description: "flashing repair" } });
    expect(p.expiresAt).toBeGreaterThan(NOW);
    expect(t.text).toMatch(/Approve/);
  });

  it("approving it makes a draft invoice with the right total, on the same path as the AI's proposals", () => {
    const p = turn("invoice Acme $1,200 due Friday")!.proposals![0] as Proposal;
    const r = applyProposal(p, { today, now: NOW, contacts: [], vendors: [], invoices: sampleInvoices(today), newId: (x) => `${x}-1` });
    expect(r.ok).toBe(true);
    if (r.ok && r.kind === "invoices") {
      expect(r.record).toMatchObject({ client: "Acme", amountCents: 120000, dueOn: "2026-06-19", status: "draft" });
    }
  });

  it("asks for what is missing and links to the form with the rest filled in", () => {
    const t = turn("create an invoice for Acme due Friday")!;
    expect(t.proposals).toBeUndefined();
    expect(t.text).toMatch(/How much/);
    expect(t.links![0].href).toContain("client=Acme");
    expect(t.links![0].href).toContain("dueOn=2026-06-19");
    expect(turn("invoice $500")!.text).toMatch(/Who is the invoice for/);
  });

  it("will not guess a total from two amounts", () => {
    const t = turn("invoice Acme $400 for labor and $600 for materials")!;
    expect(t.proposals).toBeUndefined();
    expect(t.text).toMatch(/more than one amount/);
    expect(t.links![0].href).toContain("client=Acme");
  });

  it("refuses to pass along a card number", () => {
    const t = turn("invoice Pat 4111 1111 1111 1111 $500");
    if (t) {
      expect(t.proposals).toBeUndefined();
      expect(JSON.stringify(t)).not.toContain("4111");
    }
  });

  it("leaves everything else to the other rules and the AI", () => {
    for (const m of ["new invoice", "what invoices are overdue?", "add a contact named Pat", "How are we doing?", "remind me to send the invoice tomorrow"]) expect(turn(m)).toBeNull();
  });
});
