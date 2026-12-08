import { describe, expect, it } from "vitest";
import {
  cleanValues, createSubmission, generateDocument, markDone, submissionsToCsv, summarize, validateSubmission,
} from "@/lib/forms/logic";
import { sampleForms, sampleSubmissions } from "../support/forms-sample-data";
import type { FormTemplate } from "@/lib/forms/types";
import { formBuilderSchema } from "@/lib/forms/validation";
import { docToText } from "@/lib/forms/doc-text";

const TODAY = "2026-10-25";
const forms = sampleForms();
const vendor = forms.find((f) => f.id === "form-vendor")!;
const feedback = forms.find((f) => f.id === "form-feedback")!;

const goodVendor = { "v-name": "Acme", "v-contact": "a@b.co", "v-service": "Software", "v-spend": "", "v-w9": "false", "v-notes": "" };

describe("validateSubmission", () => {
  it("accepts a valid submission with optional fields blank", () => {
    expect(validateSubmission(vendor, goodVendor)).toEqual({});
  });
  it("flags required, email, number and dropdown problems per field", () => {
    const errors = validateSubmission(vendor, { ...goodVendor, "v-name": " ", "v-contact": "nope", "v-service": "Tools", "v-spend": "12k" });
    expect(errors).toEqual({
      "v-name": "This field is required", "v-contact": "Enter a valid email address",
      "v-service": "Choose one of the options", "v-spend": "Enter a number",
    });
  });
  it("checks dates, lengths and required checkboxes", () => {
    const visitor = forms.find((x) => x.id === "form-visitor")!;
    expect(validateSubmission(visitor, { "vs-name": "A", "vs-date": "2026-02-30", "vs-host": "B", "vs-purpose": "Meeting" })["vs-date"]).toBe("Enter a valid date");
    expect(validateSubmission(vendor, { ...goodVendor, "v-notes": "x".repeat(2001) })["v-notes"]).toMatch(/under 2000/);
    const consent: FormTemplate = { ...feedback, fields: [{ id: "c", label: "I agree", type: "checkbox", required: true, options: [] }] };
    expect(validateSubmission(consent, { c: "false" })).toEqual({ c: "This must be checked" });
    expect(validateSubmission(consent, { c: "true" })).toEqual({});
  });
  it("treats negative and decimal numbers as numbers but rejects junk", () => {
    const n: FormTemplate = { ...feedback, fields: [{ id: "n", label: "N", type: "number", required: true, options: [] }] };
    for (const ok of ["-3", "2.5", "0"]) expect(validateSubmission(n, { n: ok })).toEqual({});
    for (const bad of ["1e3", "NaN", "1,000", "--1", ".5"]) expect(validateSubmission(n, { n: bad })).toEqual({ n: "Enter a number" });
  });
});

describe("responses", () => {
  it("starts every new response as new, with a name or Anonymous", () => {
    expect(createSubmission(vendor, goodVendor, "Dana", TODAY, "s")).toMatchObject({ status: "new", submittedBy: "Dana" });
    expect(createSubmission(feedback, { "c-score": "8" }, "", TODAY, "s")).toMatchObject({ status: "new", submittedBy: "Anonymous" });
  });
  it("keeps only the form's own fields and fills checkboxes", () => {
    expect(cleanValues(vendor, { ...goodVendor, "v-w9": undefined as unknown as string, extra: "x", "v-name": "  Acme  " })).toMatchObject({ "v-name": "Acme", "v-w9": "false" });
    expect(cleanValues(vendor, { ...goodVendor, extra: "x" })).not.toHaveProperty("extra");
  });
  it("can be marked done and reopened, with no approval step", () => {
    const s = createSubmission(vendor, goodVendor, "Dana", TODAY, "s");
    expect(markDone(s, true).status).toBe("done");
    expect(markDone(markDone(s, true), false).status).toBe("new");
    expect(Object.keys(s)).not.toContain("decidedBy");
  });
});

describe("generateDocument", () => {
  const sub = sampleSubmissions(TODAY).find((s) => s.id === "s-2")!;
  // Hand-written wording with {{placeholders}}, the way a client can write their own document template.
  const worded = { ...vendor, documentTemplate: "Vendor: {{Company name}}\nContact: {{Contact email}}\nW-9 on file: {{W-9 on file}}\n\nNotes:\n{{Notes}}" };
  it("lays the answers out as a professional document", () => {
    const doc = generateDocument(worded, sub);
    expect(doc).toContain("NEW VENDOR INTAKE");
    expect(doc).toContain("Submitted by Dana Whitfield on Oct 16, 2026");
    expect(doc).toContain("Company name: Globex Software");
    expect(doc).toContain("[X] W-9 on file");
    expect(doc).toContain("1. CONFIRMATIONS");
    expect(doc).toContain("SIGNATURES");
    expect(doc).not.toMatch(/Status:|Decision/);
  });
  it("keeps every line within the 78-column page", () => {
    const widest = Math.max(...generateDocument(worded, sub).split("\n").map((l) => l.length));
    expect(widest).toBeLessThanOrEqual(78);
  });
  it("keeps long labels and values on one line when they do not fit side by side", () => {
    const text = docToText({ title: "T", blocks: [{ t: "cells", cells: [
      { label: "Address, city, state and zip", value: "123 Main Street, Springfield, CA", weight: 1 },
      { label: "This proposal is valid for (days)", value: "30", weight: 1 },
    ] }] });
    expect(text).toContain("Address, city, state and zip: 123 Main Street, Springfield, CA");
    expect(text).toContain("This proposal is valid for (days): 30");
  });
  it("uses a default layout without a template, with formatted dates", () => {
    const visitor = forms.find((x) => x.id === "form-visitor")!;
    const doc = generateDocument(visitor, sampleSubmissions(TODAY).find((s) => s.id === "s-3")!);
    expect(doc).toContain("Visit date: Oct 24, 2026");
  });
  it("expands placeholders once, so submitted text cannot inject more", () => {
    const sneaky = { ...sub, values: { ...sub.values, "v-notes": "{{Contact email}}", "v-name": "{{Notes}}" } };
    const doc = generateDocument(worded, sneaky);
    expect(doc).toContain("Company name: {{Notes}}");
    expect(doc).toContain("{{Contact email}}");
    expect(doc).not.toContain("Company name: Globex");
  });
  it("blanks unknown placeholders and matches labels case-insensitively", () => {
    const t = { ...vendor, documentTemplate: "[{{ nothing here }}] {{company NAME}}" };
    expect(generateDocument(t, sub)).toContain("[] Globex Software");
  });
});

describe("csv and summary", () => {
  it("exports one column per field and neutralises formulas", () => {
    const sub = { ...sampleSubmissions(TODAY)[0], values: { ...sampleSubmissions(TODAY)[0].values, "v-name": "=CMD()" } };
    const [header, row] = submissionsToCsv(vendor, [sub]).trimEnd().split("\r\n");
    expect(header).toBe("Submitted on,Submitted by,Status,Company name,Contact email,Service category,Expected annual spend,W-9 on file,Notes");
    expect(row).toContain("'=CMD()");
  });
  it("summarizes forms, times sent, responses and new responses", () => {
    expect(summarize(forms, sampleSubmissions(TODAY))).toEqual({ forms: 3, sent: 0, responses: 5, unread: 3 });
    expect(summarize([{ ...vendor, sentCount: 4 }], sampleSubmissions(TODAY))).toEqual({ forms: 1, sent: 4, responses: 2, unread: 1 });
  });
});

describe("formBuilderSchema", () => {
  const field = (label: string, over = {}) => ({ id: label, label, type: "text", required: false, options: [], ...over });
  const ok = { name: "Intake", description: "", fields: [field("Name")], documentTemplate: "" };
  it("accepts a minimal form", () => expect(formBuilderSchema.safeParse(ok).success).toBe(true));
  it.each([
    [{ fields: [] }, "at least one field"],
    [{ fields: [field("Name"), field("name")] }, "must be unique"],
    [{ fields: [field("Pick", { type: "select", options: ["Only"] })] }, "at least two options"],
    [{ fields: [field("  ")] }, "needs a label"],
    [{ name: "x" }, "form name"],
  ])("rejects %j", (patch, text) => {
    const r = formBuilderSchema.safeParse({ ...ok, ...patch });
    expect(r.success).toBe(false);
    if (!r.success) expect(JSON.stringify(r.error.issues)).toContain(text);
  });
});
