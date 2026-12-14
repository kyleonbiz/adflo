import { latin1, textWidth } from "./doc-fonts";
import { docToPdf } from "./doc-pdf";
import { blankFormDocument, formDocument, type DocBusiness } from "./doc-model";
import { splitFields } from "./page";
import { wrapLine } from "./pdf";
import type { FieldBox, FormField, FormTemplate } from "./types";

/**
 * A filled-in form drawn on its original page: the photo is embedded as a JPEG, each answer is written into its box, and
 * any field without a box is listed under the page. Letter size, one page, base-14 Helvetica, so no fonts are embedded.
 */
const W = 612, H = 792, M = 36;
const HEADER = 30, FOOTER = 22, LINE = 12;

const enc = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0) & 0xff);
const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");

/** Writes one text run at (x, y) in the given font and size, in PDF points. */
function run(text: string, x: number, y: number, font: "F1" | "F2", size: number): string {
  return `BT /${font} ${size} Tf 0 0 0 rg ${x.toFixed(2)} ${y.toFixed(2)} Td (${esc(latin1(text))}) Tj ET\n`;
}

/** The largest size, at most `max`, at which the text fits `width`. */
function fitSize(text: string, width: number, max: number): number {
  let size = max;
  while (size > 5 && textWidth(latin1(text), "sans", size) > width) size -= 0.5;
  return size;
}

function answer(f: FormField, values: Record<string, string>): string {
  if (f.type === "checkbox") return values[f.id] === "true" ? "Yes" : "No";
  return values[f.id] ?? "";
}

/** Writes an answer into its box: a tick for a checkbox, otherwise the text, shrunk to fit and wrapped for long answers. */
function placeAnswer(f: FormField & { box: FieldBox }, values: Record<string, string>, bx: number, by: number, bw: number, bh: number): string {
  if (f.type === "checkbox") {
    if (values[f.id] !== "true") return "";
    const size = Math.min(bh * 0.8, 12);
    return run("X", bx + bw / 2 - size * 0.3, by + bh / 2 - size * 0.35, "F2", size);
  }
  const text = values[f.id] ?? "";
  if (!text) return "";
  if (f.type === "longtext") {
    const size = Math.min(10, bh / 3);
    const perLine = Math.max(8, Math.floor(bw / (size * 0.5)));
    const lines = wrapLine(text, perLine);
    const fit = Math.max(1, Math.floor(bh / (size * 1.15)));
    return lines.slice(0, fit).map((l, i) => run(l, bx + 2, by + bh - size - i * size * 1.15, "F1", size)).join("");
  }
  const size = fitSize(text, bw - 4, Math.min(11, bh * 0.75));
  return run(text, bx + 2, by + (bh - size) / 2 + size * 0.22, "F1", size);
}

/** The page with its answers, as a PDF. Returns null for a form that was not copied from a photo. */
export function pageToPdf(form: FormTemplate, values: Record<string, string>, submittedBy: string, business?: DocBusiness): Uint8Array | null {
  if (!form.page) return null;
  const { placed, unplaced } = splitFields(form.fields);
  const listLines = unplaced.flatMap((f) => wrapLine(`${f.label}: ${answer(f, values)}`, 95));
  const listH = listLines.length ? listLines.length * LINE + 12 : 0;
  const footerH = submittedBy ? FOOTER : 0;
  const maxW = W - 2 * M;
  const maxH = H - 2 * M - HEADER - listH - footerH;
  const scale = Math.min(maxW / form.page.width, maxH / form.page.height);
  const dw = form.page.width * scale, dh = form.page.height * scale;
  const x0 = (W - dw) / 2;
  const y0 = H - M - HEADER - dh;

  let content = "";
  content += run(form.name, M, H - M - 12, "F2", 13);
  if (business?.name) content += run(business.name, W - M - textWidth(latin1(business.name), "sans", 8), H - M - 12, "F1", 8);
  content += `q ${dw.toFixed(2)} 0 0 ${dh.toFixed(2)} ${x0.toFixed(2)} ${y0.toFixed(2)} cm /Im1 Do Q\n`;
  for (const f of placed) {
    const bx = x0 + f.box.x * dw, bw = f.box.w * dw;
    const bh = f.box.h * dh;
    const by = y0 + (1 - f.box.y - f.box.h) * dh;
    content += placeAnswer(f, values, bx, by, bw, bh);
  }
  listLines.forEach((line, i) => { content += run(line, M, y0 - 16 - i * LINE, "F1", 10); });
  if (submittedBy) content += run(`Submitted by ${submittedBy}`, M, M + 4, "F1", 8);

  const jpeg = Uint8Array.from(atob(form.page.src.slice(form.page.src.indexOf(",") + 1)), (c) => c.charCodeAt(0));
  return serialize([
    { dict: "/Type /Catalog /Pages 2 0 R" },
    { dict: "/Type /Pages /Kids [5 0 R] /Count 1" },
    { dict: "/Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding" },
    { dict: "/Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding" },
    { dict: `/Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> /XObject << /Im1 6 0 R >> >> /Contents 7 0 R` },
    { dict: `/Type /XObject /Subtype /Image /Width ${form.page.width} /Height ${form.page.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`, stream: jpeg },
    { dict: "", stream: enc(content) },
  ]);
}

/** A PDF for a response (or the blank form): on the original page when there is one, otherwise the text layout. */
export function formPdf(form: FormTemplate, values: Record<string, string>, submittedBy: string, business?: DocBusiness): Uint8Array {
  return pageToPdf(form, values, submittedBy, business) ?? docToPdf(formDocument(form, { values, submittedBy }, business));
}

/** The blank form as a PDF: the page with no answers, or the text layout for a form made from scratch. */
export function blankFormPdf(form: FormTemplate, business?: DocBusiness): Uint8Array {
  return pageToPdf(form, {}, "", business) ?? docToPdf(blankFormDocument(form, business));
}

interface Obj { dict: string; stream?: Uint8Array }

/** Writes the objects as a PDF file. Object n is at position n + 1 in the list. */
function serialize(objs: Obj[]): Uint8Array {
  const parts: Uint8Array[] = [enc("%PDF-1.4\n")];
  let len = parts[0]!.length;
  const offsets: number[] = [];
  const push = (p: Uint8Array) => { parts.push(p); len += p.length; };
  objs.forEach((o, i) => {
    offsets.push(len);
    push(enc(`${i + 1} 0 obj\n`));
    if (o.stream) {
      push(enc(`<< ${o.dict} /Length ${o.stream.length} >>\nstream\n`));
      push(o.stream);
      push(enc("\nendstream\n"));
    } else {
      push(enc(`<< ${o.dict} >>\n`));
    }
    push(enc("endobj\n"));
  });
  const xref = len;
  let table = `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) table += `${String(off).padStart(10, "0")} 00000 n \n`;
  table += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  push(enc(table));
  const out = new Uint8Array(len);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
