import { describe, expect, it } from "vitest";
import { boxStyle, cleanBox, pageHtml, splitFields, MAX_PAGE_CHARS } from "@/lib/forms/page";
import { formBuilderSchema } from "@/lib/forms/validation";
import { encodeForm, decodeForm } from "@/lib/forms/share";
import { normalizePaperDraft } from "@/lib/forms/from-paper";
import type { FormTemplate } from "@/lib/forms/types";

const src = "data:image/jpeg;base64,AAAA";
const form: FormTemplate = {
  id: "f1", name: "Vendor <intake>", description: "", sentCount: 0, documentTemplate: "",
  page: { src, width: 1000, height: 1300 },
  fields: [
    { id: "a", label: "Company", type: "text", required: true, options: [], box: { x: 0.1, y: 0.2, w: 0.4, h: 0.05 } },
    { id: "b", label: "Insured", type: "checkbox", required: false, options: [], box: { x: 0.1, y: 0.3, w: 0.03, h: 0.02 } },
    { id: "c", label: "Notes", type: "longtext", required: false, options: [] },
  ],
};

describe("cleanBox", () => {
  it("keeps a box that is on the page", () => {
    expect(cleanBox({ x: 0.1, y: 0.2, w: 0.3, h: 0.05 })).toEqual({ x: 0.1, y: 0.2, w: 0.3, h: 0.05 });
  });
  it("pulls a box back onto the page", () => {
    const b = cleanBox({ x: 0.9, y: -0.5, w: 0.4, h: 0.2 });
    expect(b?.x).toBeCloseTo(0.9);
    expect(b?.y).toBe(0);
    expect(b?.w).toBeCloseTo(0.1);
    expect(b?.h).toBeCloseTo(0.2);
  });
  it("drops a missing, non-numeric or tiny box", () => {
    expect(cleanBox(undefined)).toBeUndefined();
    expect(cleanBox({ x: "a", y: 0, w: 0.2, h: 0.2 })).toBeUndefined();
    expect(cleanBox({ x: 0.1, y: 0.1, w: 0.002, h: 0.2 })).toBeUndefined();
  });
});

describe("page placement", () => {
  it("turns a box into percentages", () => {
    expect(boxStyle({ x: 0.1, y: 0.25, w: 0.5, h: 0.1 })).toEqual({ left: "10%", top: "25%", width: "50%", height: "10%" });
  });
  it("splits fields into placed and unplaced", () => {
    const { placed, unplaced } = splitFields(form.fields);
    expect(placed.map((f) => f.id)).toEqual(["a", "b"]);
    expect(unplaced.map((f) => f.id)).toEqual(["c"]);
  });
});

describe("pageHtml", () => {
  it("writes each answer into its box and escapes what the person typed", () => {
    const html = pageHtml(form, { a: "<script>Acme</script>", b: "true", c: "Call first" }, "Dana & Co");
    expect(html).toContain(`<img src="${src}"`);
    expect(html).toContain("&lt;script&gt;Acme&lt;/script&gt;");
    expect(html).toContain("&#10003;");
    expect(html).toContain("left:10%;top:20%");
    expect(html).toContain("<b>Notes:</b> Call first");
    expect(html).toContain("Dana &amp; Co");
    expect(html).not.toContain("<script>");
  });
  it("is null for a form that was not copied from a photo", () => {
    expect(pageHtml({ ...form, page: undefined }, {}, "Dana")).toBeNull();
  });
});

describe("the page is kept out of links and checked on save", () => {
  it("does not put the page or field boxes into a shared link", () => {
    const token = encodeForm(form, "owner@example.com");
    const decoded = decodeForm(token);
    expect(JSON.stringify(decoded)).not.toContain("base64");
    expect(decoded?.fields[0]).not.toHaveProperty("box");
  });
  it("accepts a page and boxes from the builder", () => {
    const ok = formBuilderSchema.safeParse({
      name: "Vendor intake", description: "", documentTemplate: "",
      fields: [{ id: "a", label: "Company", type: "text", required: true, options: [], box: { x: 0.1, y: 0.1, w: 0.2, h: 0.05 } }],
      page: { src, width: 1000, height: 1300 },
    });
    expect(ok.success).toBe(true);
  });
  it("refuses a page that is too large for a record, or a box off the page", () => {
    const big = formBuilderSchema.safeParse({
      name: "Vendor intake", description: "", documentTemplate: "", fields: [{ id: "a", label: "Company", type: "text", required: true, options: [] }],
      page: { src: "data:image/jpeg;base64," + "A".repeat(MAX_PAGE_CHARS), width: 1000, height: 1300 },
    });
    expect(big.success).toBe(false);
    const off = formBuilderSchema.safeParse({
      name: "Vendor intake", description: "", documentTemplate: "", fields: [{ id: "a", label: "Company", type: "text", required: true, options: [], box: { x: 0.9, y: 0.1, w: 0.3, h: 0.05 } }],
    });
    expect(off.success).toBe(false);
  });
});

describe("paper reader boxes", () => {
  it("keeps a clean box from the model and drops a bad one", () => {
    const draft = normalizePaperDraft({
      name: "Vendor", fields: [
        { label: "Company", type: "text", box: { x: 0.1, y: 0.2, w: 0.4, h: 0.05 } },
        { label: "Phone", type: "text", box: { x: "left" } },
      ],
    });
    expect(draft?.fields[0]?.box).toEqual({ x: 0.1, y: 0.2, w: 0.4, h: 0.05 });
    expect(draft?.fields[1]).not.toHaveProperty("box");
  });
});
