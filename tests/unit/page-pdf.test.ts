import { describe, expect, it } from "vitest";
import { extractText, getDocumentProxy } from "unpdf";
import { blankFormPdf, formPdf, pageToPdf } from "@/lib/forms/page-pdf";
import type { FormTemplate } from "@/lib/forms/types";

// A 1x1 JPEG: enough for the PDF to embed a real image without shipping a fixture.
const TINY_JPEG = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=";

const form: FormTemplate = {
  id: "f1", name: "Vendor intake", description: "", sentCount: 0, documentTemplate: "",
  page: { src: TINY_JPEG, width: 1000, height: 1300 },
  fields: [
    { id: "a", label: "Company", type: "text", required: false, options: [], box: { x: 0.1, y: 0.2, w: 0.5, h: 0.04 } },
    { id: "b", label: "Insured", type: "checkbox", required: false, options: [], box: { x: 0.1, y: 0.3, w: 0.03, h: 0.02 } },
    { id: "c", label: "Notes", type: "longtext", required: false, options: [] },
  ],
};
const values = { a: "Acme Roofing", b: "true", c: "Call before 9" };

describe("pageToPdf", () => {
  it("is null for a form that was not copied from a photo", () => {
    expect(pageToPdf({ ...form, page: undefined }, values, "Dana")).toBeNull();
  });

  it("draws the photo and the answers on one page, with unplaced answers listed under it", async () => {
    const bytes = pageToPdf(form, values, "Dana", { name: "Acme Co" })!;
    const raw = new TextDecoder("latin1").decode(bytes);
    expect(raw).toContain("/Subtype /Image");
    expect(raw).toContain("/DCTDecode");
    const pdf = await getDocumentProxy(bytes);
    expect(pdf.numPages).toBe(1);
    const { text } = await extractText(pdf, { mergePages: true });
    expect(text).toContain("Vendor intake");
    expect(text).toContain("Acme Roofing");
    expect(text).toContain("Notes: Call before 9");
    expect(text).toContain("Submitted by Dana");
    expect(text).toContain("Acme Co");
  });

  it("leaves the boxes empty on the blank form", async () => {
    const blank = blankFormPdf(form);
    const { text } = await extractText(await getDocumentProxy(blank), { mergePages: true });
    expect(text).not.toContain("Acme Roofing");
    expect(text).toContain("Vendor intake");
  });
});

describe("formPdf", () => {
  it("uses the original page for a photo form and the text layout for any other", async () => {
    const onPage = formPdf(form, values, "Dana");
    expect(new TextDecoder("latin1").decode(onPage)).toContain("/DCTDecode");
    const plain = formPdf({ ...form, page: undefined }, values, "Dana");
    expect(new TextDecoder("latin1").decode(plain)).not.toContain("/DCTDecode");
  });
});
