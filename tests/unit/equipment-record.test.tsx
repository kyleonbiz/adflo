// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
import { EquipmentPage } from "@/components/equipment/equipment-page";
import type { Equipment } from "@/lib/equipment/types";

const KEY = "adflo.records.equipment.v1";
const item = (o: Partial<Equipment> = {}): Equipment => ({
  id: "e1", name: "Water heater", type: "appliance", identifier: "SN-4471", location: "Garage", assignedTo: "Sam", status: "in_service",
  purchasedOn: "2024-03-02", warrantyEndsOn: "2030-01-01", nextServiceOn: null, nextInspectionOn: null, serviceVendor: "Acme Plumbing", notes: "Drain yearly",
  createdOn: "2025-01-10", ...o,
});

beforeEach(() => { window.localStorage.clear(); window.localStorage.setItem(KEY, JSON.stringify([item()])); });
afterEach(() => window.localStorage.clear());

describe("equipment record page", () => {
  it("opens an item as a record with a breadcrumb, its details and tabs, and goes back to the list", async () => {
    render(<EquipmentPage />);
    await userEvent.click(await screen.findByRole("button", { name: "Water heater" }));

    const crumbs = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(within(crumbs).getByRole("button", { name: "Equipment" })).toBeTruthy();
    expect(within(crumbs).getByText("Water heater", { selector: "[aria-current='page']" })).toBeTruthy();

    const tabs = screen.getByRole("tablist", { name: "Record sections" });
    expect(within(tabs).getAllByRole("tab").map((t) => t.textContent)).toEqual(["Details", "Activity2", "Documents0", "People"]);

    const details = screen.getByRole("region", { name: "Dates" });
    expect(within(details).getByText("Warranty ends")).toBeTruthy();
    expect(screen.getByText("Acme Plumbing")).toBeTruthy();

    await userEvent.click(within(tabs).getByRole("tab", { name: /Documents/ }));
    expect(screen.getByText(/No warranty documents yet/)).toBeTruthy();

    await userEvent.click(within(crumbs).getByRole("button", { name: "Equipment" }));
    expect(screen.queryByRole("tablist", { name: "Record sections" })).toBeNull();
    expect(await screen.findAllByTestId("equipment-row")).toHaveLength(1);
  });

  it("lists the activity newest first: the date it was added, then the purchase", async () => {
    render(<EquipmentPage />);
    await userEvent.click(await screen.findByRole("button", { name: "Water heater" }));
    await userEvent.click(screen.getByRole("tab", { name: /Activity/ }));
    const rows = within(screen.getByRole("tabpanel")).getAllByRole("listitem");
    expect(rows[0].textContent).toContain("Added to AdFlo");
    expect(rows[1].textContent).toContain("Purchased");
  });
});
