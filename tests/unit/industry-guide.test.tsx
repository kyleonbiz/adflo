// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { IndustryGuide } from "@/components/help/industry-guide";

const config = { current: null as null | { business: { industry: string } } };

vi.mock("@/components/modules/use-today", () => ({ useToday: () => "2026-12-14" }));
vi.mock("@/lib/setup/storage", () => ({ useSetupConfig: () => config.current }));

describe("IndustryGuide", () => {
  it("asks for an industry when none is chosen", () => {
    config.current = { business: { industry: "" } };
    render(<IndustryGuide />);
    expect(screen.getByText("How AdFlo works for your business")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Business profile" })).toHaveAttribute("href", "/app/setup?tab=profile");
  });

  it("describes what AdFlo sets up for the chosen industry", () => {
    config.current = { business: { industry: "Construction & trades" } };
    render(<IndustryGuide />);
    expect(screen.getByText("How AdFlo works for construction & trades businesses")).toBeInTheDocument();
    expect(screen.getByText("Workers' compensation certificate, Certificate of liability insurance")).toBeInTheDocument();
    expect(screen.getByText("30 days before each due date")).toBeInTheDocument();
    expect(screen.getByText("Project manager, then Owner")).toBeInTheDocument();
  });

  it("uses the business wording for Other", () => {
    config.current = { business: { industry: "Other" } };
    render(<IndustryGuide />);
    expect(screen.getByText("How AdFlo works for your business")).toBeInTheDocument();
  });
});
