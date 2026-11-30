// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AdminFlow } from "@/components/marketing/admin-flow";

describe("the admin diagram on the landing page", () => {
  it("opens on the work tree, with the three steps as tabs", () => {
    render(<AdminFlow />);
    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((t) => t.textContent?.replace(/^\d/, ""))).toEqual(["The work tree", "The bottleneck", "With AdFlo"]);
    expect(tabs[0]).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Admin grows like a tree.");
    expect(screen.getByRole("tabpanel")).toHaveTextContent("licenses and insurance to vendors, invoices, equipment and forms");
  });

  it("shows the bottleneck: everything lands on you, and the other systems are not built for paperwork", async () => {
    render(<AdminFlow />);
    await userEvent.click(screen.getByRole("tab", { name: /The bottleneck/ }));
    const panel = screen.getByRole("tabpanel");
    expect(panel).toHaveTextContent("Then it all lands on one desk.");
    const diagram = within(panel).getByTestId("admin-flow-diagram");
    for (const text of ["You", "the bottleneck", "Not built for paperwork", "Missed renewals", "Lost files", "Waiting on you"]) expect(diagram).toHaveTextContent(text);
  });

  it("shows how AdFlo moves the work: alongside the other systems, remind, collect, file, approve, report", async () => {
    render(<AdminFlow />);
    await userEvent.click(screen.getByRole("tab", { name: /With AdFlo/ }));
    const panel = screen.getByRole("tabpanel");
    expect(panel).toHaveTextContent("AdFlo is the administrative layer.");
    const diagram = within(panel).getByTestId("admin-flow-diagram");
    for (const text of ["Works alongside", "Accounting", "Payroll", "Construction software", "Remind", "Collect", "File", "Approve", "Report", "Renewals on time", "Records in one place", "Less chasing"]) expect(diagram).toHaveTextContent(text);
  });

  it("describes each step in words for screen readers, and the arrow keys move between the tabs", async () => {
    render(<AdminFlow />);
    expect(screen.getByTestId("admin-flow-diagram")).toHaveAccessibleName(/Admin branches from licenses/);
    screen.getAllByRole("tab")[0]!.focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: /The bottleneck/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByTestId("admin-flow-diagram")).toHaveAccessibleName(/lands on one person/);
    await userEvent.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(screen.getByRole("tab", { name: /With AdFlo/ })).toHaveAttribute("aria-selected", "true");
  });

  it("has a top-to-bottom version of the same story for phones", () => {
    render(<AdminFlow />);
    const stacked = screen.getByTestId("admin-flow-stacked");
    expect(stacked).toHaveTextContent("Where the admin comes from");
    expect(stacked).toHaveTextContent("Your business");
  });
});
