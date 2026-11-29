import { describe, expect, it } from "vitest";
import { classifyByName, classifyByContent } from "@/lib/dms/autosort";
import { CATEGORIES, CATEGORY_LABELS } from "@/lib/dms/types";
import { categoryForFolderName } from "@/lib/dms/validation";
import { createWorkspaceStore } from "@/lib/dms/memory/workspace";

describe("the Warranties folder", () => {
  it("is a document category with its own label, before Other", () => {
    expect(CATEGORIES).toContain("warranty");
    expect(CATEGORY_LABELS.warranty).toBe("Warranty");
    expect(CATEGORIES.indexOf("warranty")).toBeLessThan(CATEGORIES.indexOf("other"));
  });
  it("is one of a new workspace's standard folders, and its documents default to the warranty category", () => {
    const folder = [...createWorkspaceStore().folders.values()].find((f) => f.name === "Warranties");
    expect(folder).toMatchObject({ isSystem: true, defaultCategory: "warranty" });
  });
  it("is what a folder named for warranties holds", () => {
    expect(categoryForFolderName("Warranties")).toBe("warranty");
    expect(categoryForFolderName("Equipment warranty")).toBe("warranty");
  });
  it("files an upload by its name when the name says warranty", () => {
    expect(classifyByName("HVAC unit warranty.pdf")).toBe("warranty");
    expect(classifyByName("Water-Heater-Warranty-Card.pdf")).toBe("warranty");
  });
  it("files an upload by what it says inside", () => {
    expect(classifyByContent("Limited Warranty. Warranty period: 10 years from the date of purchase. Covers defects in materials. Serial number 12345. Keep your proof of purchase.")).toBe("warranty");
  });
});
