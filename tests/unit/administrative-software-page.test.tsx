// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import Page, { metadata } from "@/app/administrative-software-for-contractors/page";

describe("administrative software for contractors page", () => {
  it("targets the keyword in the title, description and heading", () => {
    render(<Page />);
    expect(screen.getByRole("heading", { level: 1, name: "Administrative software for contractors." })).toBeInTheDocument();
    expect(metadata.title).toBe("Administrative software for contractors");
    expect(String(metadata.description).length).toBeLessThanOrEqual(155);
    expect(metadata.alternates?.canonical).toBe("/administrative-software-for-contractors");
  });

  it("answers the boundary question about accounting software", () => {
    render(<Page />);
    expect(screen.getByText("Is AdFlo accounting software?")).toBeInTheDocument();
    expect(screen.getByText(/does not replace them/i)).toBeInTheDocument();
  });

  it("uses the current positioning wording only", () => {
    const { container } = render(<Page />);
    const text = container.textContent ?? "";
    expect(text).toContain("Administrative Operations Platform");
    expect(text).not.toMatch(/administrative management platform|Business Administrative Services/i);
  });
});
