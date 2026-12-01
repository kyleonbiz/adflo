import { beforeEach, describe, expect, it, vi } from "vitest";

const getDms = vi.fn();
const findMembership = vi.fn();
vi.mock("@/lib/dms/server/context", () => ({ getDms: () => getDms(), findMembership: (...a: unknown[]) => findMembership(...a) }));
const maybeSingle = vi.fn();
const getUser = vi.fn();
const selects: unknown[][] = [];
const query = { select: () => query, eq: (...a: unknown[]) => { selects.push(a); return query; }, maybeSingle };
vi.mock("@/lib/supabase/server", () => ({ createServerSupabase: async () => ({ from: () => query, auth: { getUser } }) }));
const sendReminderEmail = vi.fn();
const mailReady = vi.fn();
vi.mock("@/lib/mail/send", () => ({ reminderMailReady: () => mailReady(), reminderAddress: () => "reminders@adflo.pro", sendReminderEmail: (...a: unknown[]) => sendReminderEmail(...a) }));
vi.mock("@/lib/control/errors", () => ({ logAppError: async () => {} }));

import { POST } from "@/app/api/invoices/send/route";
import { resetRateLimits } from "@/lib/dms/server/rate-limit";
import { invoiceFromHeader, readInvoice, sendProblem } from "@/lib/invoices/send";

const saved = (o: Record<string, unknown> = {}) => ({
  number: "INV-1001", client: "Acme Roofing", clientEmail: "ap@acme.example", description: "", items: [{ description: "Flashing", qty: 1, rateCents: 250000 }], taxRate: 0,
  sender: { name: "Pat's Roofing", address: "", phone: "", email: "pat@roofs.example" }, paymentMethods: [], amountCents: 250000, issuedOn: "2026-06-01", dueOn: "2026-06-30",
  status: "sent", paidOn: null, recurrence: "none", reminderDays: [], notes: "", ...o,
});
const post = (body: unknown) => new Request("http://localhost/api/invoices/send", { method: "POST", headers: { "content-type": "application/json", host: "localhost" }, body: JSON.stringify(body) });

beforeEach(() => {
  for (const m of [getDms, findMembership, maybeSingle, getUser, sendReminderEmail, mailReady]) m.mockReset();
  selects.length = 0;
  resetRateLimits();
  getDms.mockResolvedValue({ mode: "live", userId: "u1" });
  findMembership.mockResolvedValue({ workspaceId: "w1", role: "editor", displayName: "Pat" });
  mailReady.mockReturnValue(true);
  getUser.mockResolvedValue({ data: { user: { email: "pat@own.example" } } });
  maybeSingle.mockResolvedValue({ data: { id: "inv-1", data: saved() } });
  sendReminderEmail.mockResolvedValue(undefined);
});

describe("sendProblem", () => {
  const base = { number: "INV-1", status: "sent" as const, clientEmail: "a@b.co", items: [{ description: "x", qty: 1, rateCents: 1 }] };
  it("lets a sent or draft invoice with a real client address go", () => {
    expect(sendProblem(base)).toBeNull();
    expect(sendProblem({ ...base, status: "draft" })).toBeNull();
  });
  it("refuses paid, void, no address, a bad address and no items", () => {
    expect(sendProblem({ ...base, status: "paid" })).toMatch(/already paid/);
    expect(sendProblem({ ...base, status: "void" })).toMatch(/void/);
    expect(sendProblem({ ...base, clientEmail: " " })).toMatch(/no client email/);
    expect(sendProblem({ ...base, clientEmail: "not-an-email" })).toMatch(/does not look right/);
    expect(sendProblem({ ...base, clientEmail: "a@b.co, c@d.co" })).toMatch(/does not look right/);
    expect(sendProblem({ ...base, items: [] })).toMatch(/no line items/);
  });
});

describe("invoiceFromHeader and readInvoice", () => {
  it("cannot be bent by a business name with quotes or line breaks", () => {
    const h = invoiceFromHeader('Pat "The Roof" <x>\r\nBcc: evil@x.com', "reminders@adflo.pro");
    expect(h).not.toMatch(/[\r\n]/);
    expect(h.match(/[<>]/g)).toHaveLength(2); // only the real address's brackets
    expect(h.endsWith(" <reminders@adflo.pro>")).toBe(true);
    expect(invoiceFromHeader("", "reminders@adflo.pro")).toBe("AdFlo <reminders@adflo.pro>");
  });
  it("rejects a saved record without the shape sending needs", () => {
    expect(readInvoice("x", { number: "1" })).toBeNull();
    expect(readInvoice("x", null)).toBeNull();
    expect(readInvoice("inv-1", saved())).toMatchObject({ id: "inv-1", number: "INV-1001" });
  });
});

describe("POST /api/invoices/send", () => {
  it("emails the saved invoice to the address saved on it, in the business's name, replies to the business", async () => {
    const res = await POST(post({ invoiceId: "inv-1" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, data: { sentTo: "ap@acme.example", number: "INV-1001" } });
    expect(sendReminderEmail).toHaveBeenCalledTimes(1);
    const m = sendReminderEmail.mock.calls[0][0] as Record<string, string>;
    expect(m).toMatchObject({ to: "ap@acme.example", replyTo: "pat@roofs.example" });
    expect(m.from).toBe('"Pat\'s Roofing via AdFlo" <reminders@adflo.pro>');
    expect(m.subject).toMatch(/INV-1001/);
    // The invoice is looked up inside the caller's own workspace, by id.
    expect(selects).toContainEqual(["workspace_id", "w1"]);
    expect(selects).toContainEqual(["id", "inv-1"]);
  });
  it("ignores any recipient or wording sent by the browser", async () => {
    await POST(post({ invoiceId: "inv-1", to: "evil@x.com", subject: "hi", body: "pay me" }));
    expect((sendReminderEmail.mock.calls[0][0] as Record<string, string>).to).toBe("ap@acme.example");
    expect(JSON.stringify(sendReminderEmail.mock.calls[0][0])).not.toContain("pay me");
  });
  it("falls back to the owner's own address for replies when the invoice has none", async () => {
    maybeSingle.mockResolvedValue({ data: { id: "inv-1", data: saved({ sender: { name: "Pat", address: "", phone: "", email: "" } }) } });
    await POST(post({ invoiceId: "inv-1" }));
    expect((sendReminderEmail.mock.calls[0][0] as Record<string, string>).replyTo).toBe("pat@own.example");
  });
  it("sends nothing for a viewer, a paid or void invoice, a missing invoice, or a bad request", async () => {
    findMembership.mockResolvedValue({ workspaceId: "w1", role: "viewer", displayName: "V" });
    expect((await POST(post({ invoiceId: "inv-1" }))).status).toBe(403);
    findMembership.mockResolvedValue({ workspaceId: "w1", role: "editor", displayName: "E" });
    maybeSingle.mockResolvedValue({ data: { id: "inv-2", data: saved({ status: "paid" }) } });
    expect((await POST(post({ invoiceId: "inv-2" }))).status).toBe(400);
    maybeSingle.mockResolvedValue({ data: { id: "inv-3", data: saved({ status: "void" }) } });
    expect((await POST(post({ invoiceId: "inv-3" }))).status).toBe(400);
    maybeSingle.mockResolvedValue({ data: null });
    expect((await POST(post({ invoiceId: "inv-4" }))).status).toBe(404);
    expect((await POST(post({}))).status).toBe(400);
    expect(sendReminderEmail).not.toHaveBeenCalled();
  });
  it("says unavailable, and sends nothing, with no database or no email set up", async () => {
    getDms.mockResolvedValue({ mode: "dev", userId: "u1" });
    expect((await POST(post({ invoiceId: "inv-1" }))).status).toBe(503);
    getDms.mockResolvedValue({ mode: "live", userId: "u1" });
    mailReady.mockReturnValue(false);
    expect((await POST(post({ invoiceId: "inv-1" }))).status).toBe(503);
    expect(sendReminderEmail).not.toHaveBeenCalled();
  });
  it("reports a failed send as a failure, not a success", async () => {
    sendReminderEmail.mockRejectedValue(new Error("smtp down"));
    const res = await POST(post({ invoiceId: "inv-1" }));
    expect(res.status).toBe(502);
    expect(await res.json()).toMatchObject({ ok: false });
  });
  it("stops the same invoice being emailed more than three times an hour", async () => {
    for (let i = 0; i < 3; i++) expect((await POST(post({ invoiceId: "inv-1" }))).status).toBe(200);
    expect((await POST(post({ invoiceId: "inv-1" }))).status).toBe(429);
    expect(sendReminderEmail).toHaveBeenCalledTimes(3);
  });
  it("refuses a cross-site request", async () => {
    const req = new Request("http://localhost/api/invoices/send", { method: "POST", headers: { "content-type": "application/json", host: "localhost", "sec-fetch-site": "cross-site" }, body: JSON.stringify({ invoiceId: "inv-1" }) });
    expect((await POST(req)).status).toBe(403);
  });
});
