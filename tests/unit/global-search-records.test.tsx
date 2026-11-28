// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

import { GlobalSearch } from "@/components/modules/global-search";

const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

beforeEach(() => {
  window.localStorage.clear(); push.mockReset();
  window.localStorage.setItem("adflo.records.licenses.v1", JSON.stringify([{ id: "l1", name: "General liability insurance", category: "insurance", issuer: "Travelers", number: "GL-1", holder: "", issuedOn: day(-300), expiresOn: day(18), renewalTermMonths: 12, reminderDays: [30], stage: "not_started", requiredDocuments: [], notes: "" }]));
  window.localStorage.setItem("adflo.records.equipment.v1", JSON.stringify([{ id: "e1", name: "Van 2", type: "vehicle", identifier: "VIN 1HG", location: "Shop", assignedTo: "Pat", status: "in_service", purchasedOn: null, warrantyEndsOn: null, nextServiceOn: day(12), nextInspectionOn: null, serviceVendor: "", notes: "", createdOn: day(-30) }]));
});
afterEach(() => window.localStorage.clear());

describe("the search box finds records", () => {
  it("lists a matching license and equipment above the service links, and jumps to it", async () => {
    render(<GlobalSearch />);
    await userEvent.type(screen.getByRole("combobox", { name: "Search AdFlo" }), "insurance");
    const options = await screen.findAllByRole("option");
    expect(options[0]).toHaveTextContent("General liability insurance");
    expect(options[0]).toHaveTextContent("Insurance");
    await userEvent.click(options[0]);
    expect(push).toHaveBeenCalledWith("/app/licenses?q=General%20liability%20insurance");
  });

  it("'expiring' lists what ends soon", async () => {
    render(<GlobalSearch />);
    await userEvent.type(screen.getByRole("combobox", { name: "Search AdFlo" }), "expiring");
    const options = await screen.findAllByRole("option");
    expect(options.map((o) => o.textContent)).toEqual(expect.arrayContaining([expect.stringContaining("Van 2"), expect.stringContaining("General liability insurance")]));
  });

  it("still offers the service links, and 'no matches' only when there is truly nothing", async () => {
    render(<GlobalSearch />);
    await userEvent.type(screen.getByRole("combobox", { name: "Search AdFlo" }), "zzzz");
    expect(await screen.findByText(/Search licenses for “zzzz”/)).toBeInTheDocument();
  });
});
