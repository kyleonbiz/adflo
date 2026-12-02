import { describe, expect, it } from "vitest";
import { docsPort } from "@/lib/assistant/documents";
import { runTool, runToolAsync, toolsFor, type ToolState } from "@/lib/assistant/tools";
import { buildSnapshot, findRecords, sanitizeSnapshot } from "@/lib/assistant/snapshot";
import { emptyConfig } from "@/lib/setup/types";

const state = (over: Partial<ToolState> = {}): ToolState => ({ config: emptyConfig(), today: "2026-12-01", links: [], ...over });
const doc = (id: string, name: string, category: string, expiresAt: string | null) => ({ id, displayName: name, category, tags: [], createdAt: "2026-11-01T10:00:00Z", expiresAt });

const fakeService = (items = [doc("d1", "Truck insurance.pdf", "insurance", "2026-12-20T00:00:00Z"), doc("d2", "Lease.pdf", "contract", null)]) => ({
  async listDocuments() { return { items, total: items.length }; },
  async getDocument(id: string) { const d = items.find((x) => x.id === id); return { category: d?.category ?? "other", displayName: d?.displayName }; },
  async readCertificate() { return { status: "found", certificate: { insured: "Acme LLC", holder: "City", producer: null, policies: [{ kind: "General liability", insurer: "Zed", policyNumber: "SECRET-12345", effectiveOn: "2026-01-01", expiresOn: "2027-01-01" }] } }; },
  async readBill() { return { status: "no_details" }; },
  async readKeyDates() { return { status: "found", dates: { issuedOn: "2025-01-05", startsOn: null, expiresOn: "2027-01-05", renewalOn: null } }; },
});

describe("read-only roles", () => {
  it("get no tool that proposes, drafts or creates", () => {
    const names = toolsFor(false).map((t) => t.name);
    for (const n of ["propose_action", "propose_change", "prepare_draft", "create_task"]) expect(names).not.toContain(n);
    expect(names).toEqual(expect.arrayContaining(["find_records", "find_documents", "read_document"]));
    expect(toolsFor(true).map((t) => t.name)).toContain("propose_change");
  });
  it("are refused even if a write tool is called anyway", () => {
    const s = state({ canWrite: false });
    for (const n of ["propose_action", "propose_change", "prepare_draft", "create_task"]) expect(JSON.parse(runTool(s, n, { title: "x", service: "contacts", fields: { name: "A" } })).error).toMatch(/read-only/i);
    expect(s.proposals ?? []).toEqual([]);
    expect(s.tasks ?? []).toEqual([]);
  });
});

describe("find_documents and read_document", () => {
  it("lists files with names, categories and expiry days, never contents", async () => {
    const r = JSON.parse(await runToolAsync(state({ docs: docsPort(fakeService()) }), "find_documents", { query: "truck" }));
    expect(r.files[0]).toMatchObject({ id: "d1", category: "insurance", expires: "2026-12-20", days_to_expiry: 19 });
    expect(JSON.stringify(r)).not.toMatch(/snippet|storageKey/);
  });
  it("keeps only files expiring within the window", async () => {
    const r = JSON.parse(await runToolAsync(state({ docs: docsPort(fakeService()) }), "find_documents", { expiring_within_days: 10 }));
    expect(r.files).toEqual([]);
    const r2 = JSON.parse(await runToolAsync(state({ docs: docsPort(fakeService()) }), "find_documents", { expiring_within_days: 30 }));
    expect(r2.files.map((f: { id: string }) => f.id)).toEqual(["d1"]);
  });
  it("reads a certificate without policy numbers and says nothing is saved", async () => {
    const out = await runToolAsync(state({ docs: docsPort(fakeService()) }), "read_document", { id: "d1" });
    expect(out).toContain("General liability");
    expect(out).not.toContain("SECRET-12345");
    expect(out).toMatch(/nothing is saved/i);
  });
  it("offers a license record for each coverage on a certificate", async () => {
    const out = JSON.parse(await runToolAsync(state({ docs: docsPort(fakeService()) }), "read_document", { id: "d1" }));
    expect(out.license_drafts).toEqual([{ name: "General liability insurance", category: "insurance", issuer: "Zed", expiresOn: "2027-01-01" }]);
  });
  it("reads only the stated dates of other documents, and offers a license draft for a license", async () => {
    const svc = fakeService([doc("d3", "Food permit.pdf", "license", null), doc("d2", "Lease.pdf", "contract", null)]);
    const lic = JSON.parse(await runToolAsync(state({ docs: docsPort(svc) }), "read_document", { id: "d3" }));
    expect(lic).toMatchObject({ kind: "license or permit", expires: "2027-01-05", license_draft: { name: "Food permit", expiresOn: "2027-01-05" } });
    expect(lic.note).toMatch(/nothing is saved/i);
    const con = JSON.parse(await runToolAsync(state({ docs: docsPort(svc) }), "read_document", { id: "d2" }));
    expect(con.license_draft).toBeUndefined();
  });
  it("declines files it cannot read, and fails safely without access", async () => {
    const none = { ...fakeService(), readKeyDates: async () => ({ status: "no_dates" }) };
    expect(await runToolAsync(state({ docs: docsPort(none) }), "read_document", { id: "d2" })).toMatch(/no dates/i);
    expect(JSON.parse(await runToolAsync(state(), "find_documents", {})).error).toBeDefined();
    const broken = { ...fakeService(), listDocuments: async () => { throw new Error("db down"); } };
    expect(JSON.parse(await runToolAsync(state({ docs: docsPort(broken) }), "find_documents", {})).error).toMatch(/could not open/i);
  });
});

describe("team members in what Addy can read", () => {
  const person = { id: "p1", name: "Jane Roe", role: "Lead electrician", kind: "employee" as const, status: "active" as const, email: "jane@example.com", phone: "555", startedOn: null, endedOn: null, notes: "private note", createdOn: "2026-01-01" };
  const snap = buildSnapshot({ invoices: [], licenses: [], projects: [], vendors: [], people: [person] }, "2026-12-01");
  it("carries name, role and status only", () => {
    expect(snap.totals.person).toBe(1);
    expect(JSON.stringify(snap)).not.toMatch(/jane@example|555|private note/);
    expect(findRecords(snap, { kind: "person", query: "electrician" }, "2026-12-01").rows[0]).toMatchObject({ name: "Jane Roe", status: "active" });
  });
  it("shows the soonest credential expiry and how many need attention", () => {
    const lic = { id: "l1", name: "Electrician card", category: "License", issuer: "State", holder: "Jane Roe", number: "", expiresOn: "2026-12-10", notes: "", personId: "p1" } as never;
    const withLic = buildSnapshot({ invoices: [], licenses: [lic], projects: [], vendors: [], people: [person] }, "2026-12-01");
    const row = withLic.rows.find((r) => r.kind === "person");
    expect(row?.date).toBe("2026-12-10");
    expect(row?.extra).toMatch(/1 credential need attention/);
    expect(findRecords(withLic, { kind: "person", due_within_days: 30 }, "2026-12-01").matches).toBe(1);
  });
  it("survives the round trip through the server's check", () => {
    expect(sanitizeSnapshot(JSON.parse(JSON.stringify(snap)))?.totals.person).toBe(1);
  });
});
