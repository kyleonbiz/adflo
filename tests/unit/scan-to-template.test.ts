import { PDFDocument, degrees } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { autofillValues, groupsUsed } from "@/lib/paperwork/autofill";
import { detectFromPixels } from "@/lib/paperwork/detect";
import { flatten, homography, project, toPdfPoint, type Pixels } from "@/lib/paperwork/geometry";
import { cellKey, clampBox, makeField, missingRequired, newPaperwork, reviseTemplate, sanitizeFields, setValue, statusFor, templateProblem } from "@/lib/paperwork/logic";
import { fitLines, scanToPdf, stampPdf } from "@/lib/paperwork/stamp";
import type { PaperworkDoc, ScanTemplate } from "@/lib/paperwork/types";

const file = { id: "f", name: "a.pdf", mime: "application/pdf", size: 1, sha256: "0", store: "browser" as const };
const template = (over: Partial<ScanTemplate> = {}): ScanTemplate => ({
  id: "t", name: "Work order", category: "Field", description: "", sources: [file], background: file, cleanedScan: false, pages: [{ width: 612, height: 792 }],
  fields: [makeField("name", 0, "text", { label: "Name", required: true }), makeField("sig", 0, "signature", { label: "Signature", required: true })],
  version: 1, createdOn: "2026-12-01", updatedOn: "2026-12-01", approvedAt: "2026-12-01T00:00:00Z", ...over,
});

describe("fields", () => {
  it("keeps boxes on the page", () => {
    expect(clampBox({ x: 2, y: -1, w: 0.5, h: 3 })).toEqual({ x: 0.5, y: 0, w: 0.5, h: 1 });
  });

  it("turns a detector's pixel answer into safe relative fields", () => {
    const fields = sanitizeFields([
      { type: "date", label: "Date", x: 100, y: 200, width: 300, height: 40 },
      { type: "script", label: "<b>\u0000", x: 990, y: 990, width: 500, height: 500 },
      { type: "text", x: "a", y: 1, width: 1, height: 1 },
      null,
    ], 1, { width: 1000, height: 1000 }, "p1");
    expect(fields).toHaveLength(2);
    expect(fields[0]).toMatchObject({ id: "p1-1", page: 1, type: "date", x: 0.1, y: 0.2, w: 0.3, h: 0.04 });
    expect(fields[1]).toMatchObject({ type: "text" });
    expect(fields[1]!.x + fields[1]!.w).toBeLessThanOrEqual(1);
  });

  it("asks a grouped Yes / No once, and lets only one be ticked", () => {
    const fields = ["yes", "no"].map((id) => makeField(id, 0, "checkbox", { label: id, group: "ok", required: true }));
    expect(missingRequired(fields, {}).fields.map((f) => f.id)).toEqual(["yes"]);
    const values = setValue(fields, setValue(fields, {}, "yes", "true"), "no", "true");
    expect(values).toEqual({ yes: "", no: "true" });
    expect(missingRequired(fields, values).fields).toEqual([]);
  });

  it("waits for a signature once the rest is filled", () => {
    const { fields } = template();
    expect(statusFor(fields, {})).toBe("draft");
    expect(statusFor(fields, { name: "Jo" })).toBe("awaiting_signature");
    expect(statusFor(fields, { name: "Jo", sig: "data:image/png;base64,x" })).toBe("completed");
  });

  it("needs a name and a field before a template can be saved", () => {
    expect(templateProblem(" ", template().fields)).toMatch(/name/i);
    expect(templateProblem("A", [])).toMatch(/field/i);
    expect(templateProblem("A", template().fields)).toBeNull();
  });
});

describe("versions", () => {
  it("makes a new version only when the fields change, and leaves existing paperwork alone", () => {
    const t = template();
    const doc = newPaperwork(t, "d", "2026-12-02T00:00:00Z");
    expect(reviseTemplate(t, { ...t, name: "Renamed" }, "2026-12-03T00:00:00Z").version).toBe(1);
    const moved = reviseTemplate(t, { ...t, fields: [{ ...t.fields[0]!, x: 0.1 }] }, "2026-12-03T00:00:00Z");
    expect(moved.version).toBe(2);
    expect(doc.templateVersion).toBe(1);
    expect(doc.fields).toEqual(t.fields);
    expect(doc.fields[0]).not.toBe(t.fields[0]);
  });
});

describe("autofill", () => {
  const fields = [makeField("a", 0, "text", { autofill: "contact.name" }), makeField("b", 0, "text", { autofill: "business.phone" })];
  it("fills only the fields that ask for that record, and never with nothing", () => {
    expect(groupsUsed(fields)).toEqual(["contact"]);
    expect(autofillValues(fields, "contact", { name: "Dana", phone: "5" })).toEqual({ a: "Dana" });
    expect(autofillValues(fields, "business", { phone: "" })).toEqual({});
  });
});

describe("geometry", () => {
  const crop = { x: 0, y: 0, width: 600, height: 800 };
  it("places the page's top left correctly at every rotation", () => {
    expect(toPdfPoint(0, 0, crop, 0)).toEqual({ x: 0, y: 800 });
    expect(toPdfPoint(0, 0, crop, 90)).toEqual({ x: 0, y: 0 });
    expect(toPdfPoint(0, 0, crop, 180)).toEqual({ x: 600, y: 0 });
    expect(toPdfPoint(0, 0, crop, 270)).toEqual({ x: 600, y: 800 });
  });

  it("maps the four corners of a skewed page onto a flat one", () => {
    const from = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }];
    const to = [{ x: 1, y: 2 }, { x: 9, y: 1 }, { x: 11, y: 12 }, { x: 0, y: 9 }];
    const h = homography(from, to)!;
    from.forEach((p, i) => { expect(project(h, p).x).toBeCloseTo(to[i]!.x); expect(project(h, p).y).toBeCloseTo(to[i]!.y); });
  });

  it("copies the picture unchanged when the corners are the whole image", () => {
    const src: Pixels = { width: 2, height: 2, data: new Uint8ClampedArray([10, 0, 0, 255, 20, 0, 0, 255, 30, 0, 0, 255, 40, 0, 0, 255]) };
    const out = flatten(src, [{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 2 }, { x: 0, y: 2 }], { width: 2, height: 2 })!;
    expect([...out.data]).toEqual([...src.data]);
  });
});

describe("built-in reader", () => {
  const W = 1000, H = 1300;
  const page = (): Pixels => ({ width: W, height: H, data: new Uint8ClampedArray(W * H * 4).fill(255) });
  const ink = (img: Pixels, x: number, y: number, w: number, h: number) => {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) img.data.set([0, 0, 0, 255], (j * W + i) * 4);
  };

  it("finds a line to write on and a box to tick, and names them from the words beside", () => {
    const img = page();
    ink(img, 200, 300, 400, 2);
    ink(img, 100, 500, 20, 2); ink(img, 100, 518, 20, 2); ink(img, 100, 500, 2, 20); ink(img, 118, 500, 2, 20);
    const fields = detectFromPixels(img, 0, [
      { text: "Date:", x: 0.1, y: 0.215, w: 0.06, h: 0.016 },
      { text: "Permit required", x: 0.135, y: 0.385, w: 0.12, h: 0.014 },
    ]);
    expect(fields.map((f) => [f.type, f.label])).toEqual([["date", "Date"], ["checkbox", "Permit required"]]);
    expect(fields[0]!.x).toBeCloseTo(0.2);
    expect(fields[0]!.y + fields[0]!.h).toBeCloseTo(300 / H, 2);
  });

  it("finds nothing on a blank page", () => {
    expect(detectFromPixels(page(), 0)).toEqual([]);
  });
});

describe("finished PDF", () => {
  const blank = async (rotation = 0) => {
    const pdf = await PDFDocument.create();
    pdf.addPage([612, 792]).setRotation(degrees(rotation));
    return pdf.save();
  };
  const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

  it("writes every kind of answer onto the original pages, rotated or not", async () => {
    for (const rotation of [0, 90]) {
      const doc: PaperworkDoc = {
        ...newPaperwork(template({ fields: [
          makeField("t", 0, "text"), makeField("m", 0, "multiline"), makeField("c", 0, "checkbox"), makeField("s", 0, "signature"), makeField("tb", 0, "table", { rows: 2, columns: ["A"] }),
          makeField("gone", 7, "text"),
        ] }), "d", "2026-12-02T00:00:00Z"),
        values: { t: "Jo 😀 (x)", m: "word ".repeat(200), c: "true", s: PNG, [cellKey("tb", 1, 0)]: "4", gone: "x" },
        signed: { s: { name: "Jo", at: "2026-12-02T10:00:00Z" } },
      };
      const out = await stampPdf(await blank(rotation), doc);
      const read = await PDFDocument.load(out);
      expect(read.getPageCount()).toBe(1);
      expect(read.getPage(0).getSize()).toEqual({ width: 612, height: 792 });
    }
  });

  it("wraps long text to the width, cutting only a word that cannot fit", () => {
    const font = { widthOfTextAtSize: (s: string) => s.length };
    expect(fitLines("aaa bbb cccccccccc", font, 1, 7)).toEqual(["aaa bbb", "ccccccc", "ccc"]);
  });

  it("makes a cleaned-scan PDF with a page shaped like each photo", async () => {
    const jpeg = Uint8Array.from(Buffer.from("/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=", "base64"));
    const pdf = await PDFDocument.load(await scanToPdf([{ jpeg, width: 1000, height: 2000 }]));
    expect(pdf.getPage(0).getSize()).toEqual({ width: 612, height: 1224 });
  });
});
