import { describe, expect, it } from "vitest";
import { exampleFor } from "@/lib/forms/examples";

const t = (label: string, type: "text" | "longtext" | "email" | "date" | "checkbox" = "text") => exampleFor({ label, type });
describe("exampleFor", () => {
  it("gives examples for common text fields", () => {
    expect(t("Full name")).toBe("e.g. Jane Smith");
    expect(t("Phone")).toBe("e.g. 555-123-4567");
    expect(t("Property address")).toBe("e.g. 123 Main St, Austin, TX");
    expect(t("Inspected by")).toBe("e.g. Jane Smith");
    expect(t("Anything", "email")).toBe("e.g. jane@email.com");
    expect(t("What happened", "longtext")).toBe("Describe it in a few sentences");
  });
  it("leaves dates, checkboxes and unknown fields without a hint", () => {
    expect(t("Date", "date")).toBe("");
    expect(t("Full name", "checkbox")).toBe("");
    expect(t("Water heater checked")).toBe("");
  });
});
