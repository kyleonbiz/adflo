import { describe, expect, it } from "vitest";
import { classifyByName, classifyByContent } from "@/lib/dms/autosort";
import { CATEGORIES, CATEGORY_LABELS } from "@/lib/dms/types";
import { categoryForFolderName } from "@/lib/dms/validation";
import { createWorkspaceStore } from "@/lib/dms/memory/workspace";

describe("the Licenses folder", () => {
  it("is a document category with its own label, before Other", () => {
    expect(CATEGORIES).toContain("license");
    expect(CATEGORY_LABELS.license).toBe("License");
    expect(CATEGORIES.indexOf("license")).toBeLessThan(CATEGORIES.indexOf("other"));
  });
  it("is one of a new workspace's standard folders, and its documents default to the license category", () => {
    const licenses = [...createWorkspaceStore().folders.values()].find((f) => f.name === "Licenses");
    expect(licenses).toMatchObject({ isSystem: true, defaultCategory: "license", color: "orange" });
  });
  it("is what a folder named for licenses or permits holds", () => {
    expect(categoryForFolderName("Licenses")).toBe("license");
    expect(categoryForFolderName("Permits and licensing")).toBe("license");
    expect(categoryForFolderName("Insurance")).toBe("insurance");
  });
  it("files an upload by its name when the name says license, and not when it is unclear", () => {
    expect(classifyByName("Contractor License 2026.pdf")).toBe("license");
    expect(classifyByName("building-permit.pdf")).toBe("license");
    expect(classifyByName("License agreement.pdf")).toBeNull(); // a license and a contract: unclear, so it stays where it was put
  });
  it("files an upload by what it says inside", () => {
    expect(classifyByContent("State of Florida Department of Business and Professional Regulation. Contractor's License. License number CCC1330123 expires August 31, 2027.")).toBe("license");
  });
});
