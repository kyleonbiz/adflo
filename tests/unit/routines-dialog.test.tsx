// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }), usePathname: () => "/app/projects", useSearchParams: () => new URLSearchParams() }));
import { ProjectsPage } from "@/components/projects/projects-page";
import type { Project } from "@/lib/projects/types";

const KEY = "adflo.records.projects.v1";
const saved = () => JSON.parse(window.localStorage.getItem(KEY) ?? "[]") as Project[];

beforeEach(() => { window.localStorage.clear(); window.localStorage.setItem(KEY, JSON.stringify([])); });
afterEach(() => window.localStorage.clear());

describe("recurring routines on the Tasks page", () => {
  it("lists the routines, adds one to the task list with an undo, and then shows it as added", async () => {
    render(<ProjectsPage />);
    await userEvent.click(await screen.findByRole("button", { name: /Recurring routines/ }));
    const routines = await screen.findAllByTestId("routine");
    expect(routines).toHaveLength(5);
    expect(routines[0]).toHaveTextContent("Monthly document review");
    await userEvent.click(within(routines[0]).getByRole("button", { name: "Add Monthly document review" }));
    const general = saved().find((p) => p.id === "general")!;
    expect(general.tasks.map((t) => t.repeat)).toEqual(["monthly", "monthly", "monthly"]);
    expect(await screen.findByRole("status")).toHaveTextContent("Monthly document review added: 3 repeating tasks");

    await userEvent.click(screen.getByRole("button", { name: /Recurring routines/ }));
    const again = (await screen.findAllByTestId("routine"))[0];
    expect(within(again).getByRole("button", { name: /already on your list/ })).toBeDisabled();
  });
});
