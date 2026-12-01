// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
import { PeoplePage } from "@/components/people/people-page";
import { LicenseFormDialog } from "@/components/licenses/license-form-dialog";
import type { Equipment } from "@/lib/equipment/types";
import type { License } from "@/lib/licenses/types";
import type { Person } from "@/lib/people/types";

const K = (k: string) => `adflo.records.${k}.v1`;
const today = new Date().toISOString().slice(0, 10);
const person = (o: Partial<Person> = {}): Person => ({ id: "p1", name: "Sam Rivera", role: "Electrician", kind: "employee", status: "active", email: "", phone: "", startedOn: null, endedOn: null, notes: "", createdOn: "2026-01-01", ...o });
const lic = (o: Partial<License> = {}): License => ({ id: "l1", name: "Journeyman card", category: "certification", issuer: "State", number: "J-1", holder: "", personId: "p1", issuedOn: "2020-01-01", expiresOn: "2020-06-01", renewalTermMonths: 12, reminderDays: [30], stage: "not_started", requiredDocuments: [], notes: "", ...o });
const truck = (o: Partial<Equipment> = {}): Equipment => ({ id: "e1", name: "Truck 2", type: "vehicle", identifier: "", location: "", assignedTo: "Sam Rivera", status: "in_service", purchasedOn: null, warrantyEndsOn: null, nextServiceOn: null, nextInspectionOn: null, serviceVendor: "", notes: "", createdOn: "2026-01-01", ...o });
const people = () => JSON.parse(window.localStorage.getItem(K("people")) ?? "[]") as Person[];

beforeEach(() => window.localStorage.clear());
afterEach(() => window.localStorage.clear());

describe("People page", () => {
  it("starts empty with a way to add the first person, and saves them", async () => {
    render(<PeoplePage />);
    await userEvent.click((await screen.findAllByRole("button", { name: /Add person/ }))[0]);
    await userEvent.click(screen.getByRole("button", { name: "Add person", hidden: false }));
    expect(await screen.findByText("Enter a name")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Name"), "Lee Park");
    await userEvent.type(screen.getByLabelText("Role or trade"), "Plumber");
    await userEvent.click(screen.getByRole("button", { name: "Add person" }));
    expect(people()).toEqual([expect.objectContaining({ name: "Lee Park", role: "Plumber", status: "active", kind: "employee" })]);
  });

  it("shows expired credentials on the row and in the profile, with the equipment they have", async () => {
    window.localStorage.setItem(K("people"), JSON.stringify([person()]));
    window.localStorage.setItem(K("licenses"), JSON.stringify([lic()]));
    window.localStorage.setItem(K("equipment"), JSON.stringify([truck()]));
    render(<PeoplePage />);
    const row = await screen.findByTestId("person-row");
    expect(within(row).getByText("1 expired")).toBeInTheDocument();
    await userEvent.click(within(row).getByRole("button", { name: "Sam Rivera" }));
    const profile = await screen.findByRole("dialog");
    expect(within(profile).getByText("Journeyman card")).toBeInTheDocument();
    expect(within(profile).getByText("Expired")).toBeInTheDocument();
    expect(within(profile).getByText("Truck 2")).toBeInTheDocument();
  });

  it("each row has a keyboard-operable arrow that shows their credentials and equipment inline", async () => {
    window.localStorage.setItem(K("people"), JSON.stringify([person()]));
    window.localStorage.setItem(K("licenses"), JSON.stringify([lic()]));
    window.localStorage.setItem(K("equipment"), JSON.stringify([truck()]));
    render(<PeoplePage />);
    const row = await screen.findByTestId("person-row");
    const toggle = within(row).getByRole("button", { name: "Show details for Sam Rivera" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveAttribute("aria-controls");
    expect(within(row).queryByText("Journeyman card")).toBeNull(); // nothing rendered until it is opened

    toggle.focus();
    await userEvent.keyboard("{Enter}");
    const hide = within(row).getByRole("button", { name: "Hide details for Sam Rivera" });
    expect(hide).toHaveAttribute("aria-expanded", "true");
    expect(document.getElementById(hide.getAttribute("aria-controls")!)).toContainElement(within(row).getByText("Journeyman card"));
    expect(within(row).getByText("Truck 2")).toBeInTheDocument();

    await userEvent.keyboard(" ");
    expect(within(row).getByRole("button", { name: "Show details for Sam Rivera" })).toHaveAttribute("aria-expanded", "false");
    expect(within(row).queryByText("Journeyman card")).toBeNull();
  });

  it("marking someone former keeps the record and warns about equipment they still have", async () => {
    window.localStorage.setItem(K("people"), JSON.stringify([person()]));
    window.localStorage.setItem(K("equipment"), JSON.stringify([truck()]));
    render(<PeoplePage />);
    await userEvent.click(await screen.findByRole("button", { name: "Mark Sam Rivera as former" }));
    expect(people()[0]).toMatchObject({ status: "former", endedOn: today });
    expect(await screen.findByText(/still have 1 piece of equipment/)).toBeInTheDocument();
    expect(screen.queryByTestId("person-row")).toBeNull(); // the default view shows active people
  });
});

describe("credential form", () => {
  it("offers the roster and fills the holder from the chosen person", async () => {
    const onSubmit = vi.fn();
    render(<LicenseFormDialog open today={today} people={[person(), person({ id: "p2", name: "Pat", status: "former" })]} onOpenChange={() => {}} onSubmit={onSubmit} />);
    await userEvent.click(await screen.findByLabelText("Team member"));
    expect(screen.queryByRole("option", { name: /Pat/ })).toBeNull(); // former people are not offered
    await userEvent.click(await screen.findByRole("option", { name: /Sam Rivera/ }));
    expect(screen.getByLabelText("Holder")).toHaveValue("Sam Rivera");
  });
  it("hides the picker when there is no roster", () => {
    render(<LicenseFormDialog open today={today} onOpenChange={() => {}} onSubmit={() => {}} />);
    expect(screen.queryByLabelText("Team member")).toBeNull();
  });
});
