// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
import { EquipmentPage } from "@/components/equipment/equipment-page";
import type { Equipment } from "@/lib/equipment/types";

const KEY = "adflo.records.equipment.v1";
const today = new Date().toISOString().slice(0, 10);
const item = (o: Partial<Equipment> = {}): Equipment => ({ id: "e1", name: "Van 2", type: "vehicle", identifier: "VIN 1HG", location: "Shop", assignedTo: "Pat", status: "in_service", purchasedOn: "2024-05-01", warrantyEndsOn: null, nextServiceOn: null, nextInspectionOn: null, serviceVendor: "", notes: "", createdOn: "2025-01-10", serviceEveryDays: 90, ...o });
const saved = () => (JSON.parse(window.localStorage.getItem(KEY) ?? "[]") as Equipment[])[0];

beforeEach(() => { window.localStorage.clear(); window.localStorage.setItem(KEY, JSON.stringify([item()])); });
afterEach(() => window.localStorage.clear());

describe("equipment history in the page", () => {
  it("logging a service writes it to the history", async () => {
    render(<EquipmentPage />);
    await userEvent.click(await screen.findByRole("button", { name: "Log service for Van 2" }));
    expect(saved().history).toEqual([expect.objectContaining({ kind: "service", on: today, auto: true })]);
  });

  it("changing where it is kept or who has it writes that to the history", async () => {
    render(<EquipmentPage />);
    await userEvent.click(await screen.findByRole("button", { name: "Edit Van 2" }));
    const location = await screen.findByLabelText("Where it is kept");
    await userEvent.clear(location); await userEvent.type(location, "Yard");
    const who = screen.getByLabelText("Assigned to");
    await userEvent.clear(who); await userEvent.type(who, "Sam");
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(saved().history!.map((h) => h.text)).toEqual(["Moved from Shop to Yard", "Passed from Pat to Sam"]);
  });

  it("the history dialog shows the story and takes a new line with a cost", async () => {
    render(<EquipmentPage />);
    await userEvent.click(await screen.findByRole("button", { name: "History of Van 2" }));
    const lines = await screen.findAllByTestId("history-line");
    expect(lines.map((l) => l.textContent)).toEqual([expect.stringContaining("Added to AdFlo"), expect.stringContaining("Purchased")]);
    expect(screen.getByTestId("history-spent")).toHaveTextContent("Not recorded");

    await userEvent.type(screen.getByLabelText("Details"), "New brake pads");
    await userEvent.type(screen.getByLabelText("Cost ($)"), "480");
    await userEvent.click(within(screen.getByRole("form", { name: "Add to the history" })).getByRole("button", { name: "Add" }));
    expect(saved().history).toEqual([expect.objectContaining({ kind: "service", text: "New brake pads", cost: 480 })]);
    expect(screen.getByTestId("history-spent")).toHaveTextContent("$480.00");
    expect(screen.getAllByTestId("history-line")[0]).toHaveTextContent("New brake pads");
  });

  it("asks for what happened, and points to the item's documents", async () => {
    render(<EquipmentPage />);
    await userEvent.click(await screen.findByRole("button", { name: "History of Van 2" }));
    await userEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Say what happened.");
    expect(screen.getByRole("link", { name: /Find documents for Van 2/ })).toHaveAttribute("href", "/app?q=Van%202");
  });
});
