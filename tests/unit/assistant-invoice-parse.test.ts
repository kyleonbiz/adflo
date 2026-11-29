import { describe, expect, it } from "vitest";
import { parseInvoiceRequest } from "@/lib/assistant/invoice-parse";

const today = "2026-06-15"; // a Monday
const ready = (s: string) => { const r = parseInvoiceRequest(s, today); if (r.kind !== "ready") throw new Error(`${s} -> ${JSON.stringify(r)}`); return r.fields; };

describe("parseInvoiceRequest: the sentences owners actually say", () => {
  it("reads client, amount and due day", () => {
    expect(ready("Create an invoice for Acme Roofing for $1,200 due Friday")).toEqual({ client: "Acme Roofing", amount: "1200.00", dueOn: "2026-06-19" });
    expect(ready("Invoice Acme $1,200 due Friday")).toEqual({ client: "Acme", amount: "1200.00", dueOn: "2026-06-19" });
    expect(ready("create me an invoice for Jones, $3,400, due Dec 15")).toEqual({ client: "Jones", amount: "3400.00", dueOn: "2026-12-15" });
  });

  it("reads what it is for", () => {
    expect(ready("Invoice Smith $850 for gutter repair due in 2 weeks")).toEqual({ client: "Smith", amount: "850.00", description: "gutter repair", dueOn: "2026-06-29" });
    expect(ready("Invoice Acme Roofing $2,500 for the flashing repair, due Friday")).toMatchObject({ client: "Acme Roofing", amount: "2500.00", description: "flashing repair", dueOn: "2026-06-19" });
    expect(ready("bill the Hendersons $75.50 for the inspection")).toMatchObject({ client: "Hendersons", amount: "75.50", description: "inspection" });
  });

  it("copes with polite and chatty openings", () => {
    for (const s of ["hey Addy, create an invoice for Acme for $500", "Addy, could you please make an invoice for Acme for $500?".replace("?", ""), "I need you to draft an invoice for Acme $500", "please invoice Acme $500", "Can you create a new invoice for Acme for $500"]) {
      expect(ready(s)).toMatchObject({ client: "Acme", amount: "500.00" });
    }
  });

  it("takes an email address and a few ways of writing money", () => {
    expect(ready("invoice Acme (billing@acme.com) $500")).toMatchObject({ client: "Acme", clientEmail: "billing@acme.com", amount: "500.00" });
    expect(ready("invoice Acme 500 dollars").amount).toBe("500.00");
    expect(ready("invoice Acme 2.5k").amount).toBe("2500.00");
    expect(ready("invoice Acme $2k").amount).toBe("2000.00");
    expect(ready("invoice Acme 1200").amount).toBe("1200.00");
  });

  it("does not turn part of a name into money", () => {
    expect(ready("invoice Unit 5 Apartments $300")).toMatchObject({ client: "Unit 5 Apartments", amount: "300.00" });
    const r = parseInvoiceRequest("invoice Unit 5 Apartments", today);
    expect(r.kind).toBe("incomplete");
  });
});

describe("parseInvoiceRequest: due dates", () => {
  const due = (phrase: string) => ready(`invoice Acme $100 ${phrase}`).dueOn;
  it("weekdays: the next one after today, and 'next' means the following week", () => {
    expect(due("due Friday")).toBe("2026-06-19");
    expect(due("due next Friday")).toBe("2026-06-26");
    expect(due("due Monday")).toBe("2026-06-22"); // today is a Monday: strictly after today
    expect(due("by Sunday")).toBe("2026-06-21");
  });
  it("relative days, weeks and months", () => {
    expect(due("due tomorrow")).toBe("2026-06-16");
    expect(due("due today")).toBe("2026-06-15");
    expect(due("due on receipt")).toBe("2026-06-15");
    expect(due("due in 10 days")).toBe("2026-06-25");
    expect(due("due in a week")).toBe("2026-06-22");
    expect(due("due next week")).toBe("2026-06-22");
    expect(due("due next month")).toBe("2026-07-15");
    expect(due("due in 2 months")).toBe("2026-08-15");
    expect(due("net 30")).toBe("2026-07-15");
    expect(due("due end of the month")).toBe("2026-06-30");
    expect(due("due end of next month")).toBe("2026-07-31");
  });
  it("calendar dates, rolling into next year once this year's has gone by", () => {
    expect(due("due Dec 15")).toBe("2026-12-15");
    expect(due("due December 15th")).toBe("2026-12-15");
    expect(due("due 15 December")).toBe("2026-12-15");
    expect(due("due 12/15")).toBe("2026-12-15");
    expect(due("due 12/15/2026")).toBe("2026-12-15");
    expect(due("due 2026-07-01")).toBe("2026-07-01");
    expect(due("due Jan 5")).toBe("2027-01-05");
    expect(due("due 6/10")).toBe("2027-06-10");
  });
  it("leaves the date out when it is not a real one", () => {
    expect(parseInvoiceRequest("invoice Acme $100 due Feb 30", today)).toMatchObject({ kind: "ready", fields: { client: "Acme", amount: "100.00" } });
    expect((parseInvoiceRequest("invoice Acme $100 due Feb 30", today) as { fields: { dueOn?: string } }).fields.dueOn).toBeUndefined();
    expect((parseInvoiceRequest("invoice Acme $100 due soonish", today) as { fields: { dueOn?: string } }).fields.dueOn).toBeUndefined();
  });
});

describe("parseInvoiceRequest: says what is missing, or steps aside", () => {
  it("asks for the amount, or the client, when only one is there", () => {
    expect(parseInvoiceRequest("create an invoice for Acme", today)).toEqual({ kind: "incomplete", fields: { client: "Acme" }, missing: ["amount"] });
    expect(parseInvoiceRequest("invoice $500 due Friday", today)).toEqual({ kind: "incomplete", fields: { dueOn: "2026-06-19", amount: "500.00" }, missing: ["client"] });
    expect(parseInvoiceRequest("invoice me $500", today)).toMatchObject({ kind: "incomplete", missing: ["client"] });
  });
  it("does not guess when there are two amounts", () => {
    const r = parseInvoiceRequest("Invoice Acme $400 for labor and $600 for materials", today);
    expect(r).toMatchObject({ kind: "incomplete", multiple: true, missing: ["amount"], fields: { client: "Acme" } });
    expect(parseInvoiceRequest("Invoice Acme $500 and $500", today)).toMatchObject({ kind: "incomplete", multiple: true }); // could be two line items
  });
  it("steps aside for everything that is not a clear invoice request", () => {
    for (const s of [
      "", "new invoice", "create an invoice", "invoice", "invoices", "What invoices are overdue?", "show my invoice for Acme", "who owes me an invoice",
      "how do I create an invoice for a client", "I want to talk about the invoice", "add a contact named Pat", "remind me to send the invoice",
      "invoice status", "Invoice the Hendersons and Smiths and Joneses and Wilsons and Browns and Greens for their long list of work done",
    ]) expect(parseInvoiceRequest(s, today).kind, s).toBe("none");
  });
  it("never reads an amount of zero or an absurd one", () => {
    expect(parseInvoiceRequest("invoice Acme $0", today)).toMatchObject({ kind: "incomplete", missing: ["amount"] });
    expect(parseInvoiceRequest("invoice Acme $99999999999999", today)).toMatchObject({ kind: "incomplete", missing: ["amount"] });
  });
});
