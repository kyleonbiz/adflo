// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const h = vi.hoisted(() => ({ queries: [] as Record<string, unknown>[] }));
const doc = (id: string, name: string, category = "warranty") => ({ id, displayName: name, category });
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/lib/dms/client/http-api", () => ({
  createHttpApi: () => ({ listDocuments: async (q: Record<string, unknown>) => { h.queries.push(q); return { items: q.category ? [doc("d1", "Rheem water heater warranty.pdf"), doc("d2", "Carrier AC warranty.pdf")] : [doc("d1", "Rheem water heater warranty.pdf"), doc("d9", "Lease.pdf", "contract")], total: 2, page: 1, pageSize: 30 }; } }),
}));
import { EquipmentPage } from "@/components/equipment/equipment-page";
import type { Equipment } from "@/lib/equipment/types";

const KEY = "adflo.records.equipment.v1";
const item = (o: Partial<Equipment> = {}): Equipment => ({ id: "e1", name: "Water heater", type: "appliance", identifier: "", location: "", assignedTo: "", status: "in_service", purchasedOn: null, warrantyEndsOn: "2030-01-01", nextServiceOn: null, nextInspectionOn: null, serviceVendor: "", notes: "", createdOn: "2025-01-10", ...o });
const saved = () => (JSON.parse(window.localStorage.getItem(KEY) ?? "[]") as Equipment[])[0];

beforeEach(() => { h.queries = []; window.localStorage.clear(); window.localStorage.setItem(KEY, JSON.stringify([item()])); });
afterEach(() => window.localStorage.clear());

describe("warranty documents on an equipment item", () => {
  it("links a document from the Warranties folder to the item, shows it on the card, and unlinks it", async () => {
    render(<EquipmentPage />);
    await userEvent.click(await screen.findByRole("button", { name: "Warranty documents for Water heater" }));
    await userEvent.click(await screen.findByRole("button", { name: "Link Rheem water heater warranty.pdf" }));
    expect(saved().warrantyDocs).toEqual([{ id: "d1", name: "Rheem water heater warranty.pdf" }]);
    expect(h.queries[0]).toMatchObject({ category: "warranty" });
    expect(await screen.findAllByTestId("warranty-doc")).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Link Rheem water heater warranty.pdf" })).toBeNull(); // already linked
    await userEvent.click(screen.getByRole("button", { name: "Unlink Rheem water heater warranty.pdf" }));
    expect(saved().warrantyDocs).toEqual([]);
  });
  it("can search every document, not just the Warranties folder", async () => {
    render(<EquipmentPage />);
    await userEvent.click(await screen.findByRole("button", { name: "Warranty documents for Water heater" }));
    await userEvent.click(await screen.findByLabelText(/Search every document/));
    expect(await screen.findByRole("button", { name: "Link Lease.pdf" })).toBeTruthy();
    expect(h.queries.at(-1)).toMatchObject({ category: null });
  });
  it("shows linked documents on the card as links to E-Files", async () => {
    window.localStorage.setItem(KEY, JSON.stringify([item({ warrantyDocs: [{ id: "d1", name: "Rheem warranty.pdf" }] })]));
    render(<EquipmentPage />);
    const link = await screen.findByTestId("equipment-warranty-doc");
    expect(link.getAttribute("href")).toBe("/app?q=Rheem%20warranty.pdf");
  });
});
