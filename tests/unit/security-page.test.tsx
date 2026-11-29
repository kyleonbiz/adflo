// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import SecurityPage from "@/app/security/page";
import sitemap from "@/app/sitemap";
import { SIGNED_URL_TTL_SECONDS, SHARE_LINK_MAX_MINUTES } from "@/lib/dms/config";

describe("Security page", () => {
  it("covers connections, separation, roles, files, history, staff access, deletion and hosting", () => {
    render(<SecurityPage />);
    for (const h of ["Encrypted connections", "Your workspace is separate from everyone else’s", "Roles: who can do what", "Your files", "A record of what changed", "What AdFlo staff can see", "Deleting and exporting your data", "Hosting and backups", "Reporting a problem"]) {
      expect(screen.getByRole("heading", { name: h })).toBeInTheDocument();
    }
  });

  it("uses the same role names as the product", () => {
    render(<SecurityPage />);
    for (const name of ["Read-only", "Employee", "Administrator", "Owner"]) expect(screen.getAllByText(new RegExp(name)).length).toBeGreaterThan(0);
  });

  it("states the numbers the product really uses, and makes no promise about the hosting providers' own controls", () => {
    expect(SIGNED_URL_TTL_SECONDS).toBe(60); // "stops working after a minute"
    expect(SHARE_LINK_MAX_MINUTES).toBe(60 * 24 * 7); // "within seven days at most"
    const { container } = render(<SecurityPage />);
    const text = container.textContent ?? "";
    expect(text).toMatch(/after a minute/);
    expect(text).toMatch(/seven days at most/);
    expect(text).not.toMatch(/AES|SOC ?2|ISO ?27001|99\.\d+%|military|bank-grade/i);
  });

  it("is listed in the sitemap, and says customer two-factor is not available yet", () => {
    expect(sitemap().map((s) => s.url)).toContain("https://www.adflo.pro/security");
    render(<SecurityPage />);
    expect(screen.getByText(/not yet available for customer accounts/)).toBeInTheDocument();
  });
});
