import { describe, expect, it } from "vitest";
import { MAX_PAPER_FIELDS, normalizePaperDraft } from "@/lib/forms/from-paper";

describe("normalizePaperDraft", () => {
  it("keeps the fields in order, with their types and choices", () => {
    const d = normalizePaperDraft({
      name: "New hire form", description: "Onboarding",
      fields: [
        { label: "Full name", type: "text", required: true, options: [] },
        { label: "Start date", type: "date", required: false, options: [] },
        { label: "Shirt size", type: "select", required: false, options: ["S", "M", "L", "S"] },
      ],
      documentTemplate: "Name: {{Full name}}\nStart: {{Start date}}",
    });
    expect(d?.name).toBe("New hire form");
    expect(d?.fields.map((f) => f.label)).toEqual(["Full name", "Start date", "Shirt size"]);
    expect(d?.fields[2]).toMatchObject({ type: "select", options: ["S", "M", "L"] });
  });

  it("turns unknown types into text, and a dropdown with no choices into text", () => {
    const d = normalizePaperDraft({ fields: [{ label: "Notes", type: "essay" }, { label: "Colour", type: "select", options: [] }] });
    expect(d?.fields).toEqual([
      { label: "Notes", type: "text", required: false, options: [] },
      { label: "Colour", type: "text", required: false, options: [] },
    ]);
  });

  it("drops duplicate labels (any case) and blank ones", () => {
    const d = normalizePaperDraft({ fields: [{ label: "Phone" }, { label: "phone" }, { label: "   " }, { label: "Email" }] });
    expect(d?.fields.map((f) => f.label)).toEqual(["Phone", "Email"]);
  });

  it("removes placeholders that do not match a field, so the layout never shows a broken blank", () => {
    const d = normalizePaperDraft({ fields: [{ label: "Name" }], documentTemplate: "Hello {{Name}} and {{Unknown}}" });
    expect(d?.documentTemplate).toBe("Hello {{Name}} and ");
  });

  it("cleans control characters and caps long text", () => {
    const d = normalizePaperDraft({ name: "A\u0007B   C", fields: [{ label: "x".repeat(300) }] });
    expect(d?.name).toBe("A B C");
    expect(d?.fields[0].label).toHaveLength(80);
  });

  it("caps the number of fields", () => {
    const many = Array.from({ length: MAX_PAPER_FIELDS + 20 }, (_, i) => ({ label: `Field ${i}` }));
    expect(normalizePaperDraft({ fields: many })?.fields).toHaveLength(MAX_PAPER_FIELDS);
  });

  it("returns nothing for an answer without usable fields", () => {
    expect(normalizePaperDraft(null)).toBeNull();
    expect(normalizePaperDraft("not an object")).toBeNull();
    expect(normalizePaperDraft({ fields: [] })).toBeNull();
    expect(normalizePaperDraft({ fields: [{ label: "" }] })).toBeNull();
  });
});
