import { PDFDocument, StandardFonts, degrees, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { latin1 } from "@/lib/forms/doc-fonts";
import { formatDayLong } from "@/lib/dates";
import { toPdfPoint } from "./geometry";
import { cellKey } from "./logic";
import type { PaperworkDoc, ScanField } from "./types";

/**
 * Writes the answers onto a copy of the background PDF. The page underneath is not redrawn, moved or restyled:
 * text, ticks and signatures are only added where the fields are.
 */

const INK = rgb(0.05, 0.07, 0.25);

/** Breaks text into lines that fit a width, cutting a word only when it is longer than the line. */
export function fitLines(text: string, font: { widthOfTextAtSize(s: string, size: number): number }, size: number, width: number): string[] {
  const lines: string[] = [];
  for (const para of text.split(/\r?\n/)) {
    let line = "";
    for (const word of latin1(para).split(/\s+/).filter(Boolean)) {
      let rest = word;
      const joined = line ? `${line} ${rest}` : rest;
      if (font.widthOfTextAtSize(joined, size) <= width) { line = joined; continue; }
      if (line) lines.push(line);
      while (rest.length > 1 && font.widthOfTextAtSize(rest, size) > width) {
        let n = rest.length - 1;
        while (n > 1 && font.widthOfTextAtSize(rest.slice(0, n), size) > width) n--;
        lines.push(rest.slice(0, n));
        rest = rest.slice(n);
      }
      line = rest;
    }
    lines.push(line);
  }
  return lines;
}

interface View { page: PDFPage; font: PDFFont; width: number; height: number; rotation: number; crop: { x: number; y: number; width: number; height: number } }

/** Text in a box given in displayed points from the top left; shrinks to fit, never spills far outside. */
function write(v: View, text: string, x: number, y: number, w: number, h: number, multiline: boolean) {
  if (!text.trim()) return;
  let size = multiline ? 10 : Math.min(11, Math.max(6, h * 0.72));
  let lines = multiline ? fitLines(text, v.font, size, w - 4) : [latin1(text.replace(/\s+/g, " "))];
  const tooBig = () => (multiline ? lines.length * size * 1.2 > h : v.font.widthOfTextAtSize(lines[0]!, size) > w - 4);
  while (size > 5 && tooBig()) { size -= 0.5; if (multiline) lines = fitLines(text, v.font, size, w - 4); }
  if (multiline) lines = lines.slice(0, Math.max(1, Math.floor(h / (size * 1.2))));
  lines.forEach((line, i) => {
    const baseline = multiline ? y + size + i * size * 1.2 : y + h - Math.max(1.5, (h - size) / 2);
    const p = toPdfPoint((x + 2) / v.width, baseline / v.height, v.crop, v.rotation);
    v.page.drawText(line, { x: p.x, y: p.y, size, font: v.font, color: INK, rotate: degrees(v.rotation) });
  });
}

const dataUrlBytes = (url: string) => Uint8Array.from(atob(url.slice(url.indexOf(",") + 1)), (c) => c.charCodeAt(0));

async function stampField(pdf: PDFDocument, v: View, f: ScanField, doc: PaperworkDoc) {
  const x = f.x * v.width, y = f.y * v.height, w = f.w * v.width, h = f.h * v.height;
  const value = doc.values[f.id] ?? "";
  if (f.type === "checkbox") {
    if (value !== "true") return;
    const at = (u: number, t: number) => toPdfPoint((x + u * w) / v.width, (y + t * h) / v.height, v.crop, v.rotation);
    const thickness = Math.max(1.2, Math.min(w, h) * 0.14);
    v.page.drawLine({ start: at(0.18, 0.52), end: at(0.42, 0.78), thickness, color: INK });
    v.page.drawLine({ start: at(0.42, 0.78), end: at(0.84, 0.2), thickness, color: INK });
    return;
  }
  if (f.type === "signature" || f.type === "initials") {
    if (!value.startsWith("data:image/png")) return;
    const image = await pdf.embedPng(dataUrlBytes(value));
    const k = Math.min(w / image.width, h / image.height);
    const p = toPdfPoint(x / v.width, (y + h) / v.height, v.crop, v.rotation);
    v.page.drawImage(image, { x: p.x, y: p.y, width: image.width * k, height: image.height * k, rotate: degrees(v.rotation) });
    const signed = doc.signed[f.id];
    if (signed && f.type === "signature") {
      const note = latin1(`Signed by ${signed.name}, ${formatDayLong(signed.at.slice(0, 10))} ${signed.at.slice(11, 16)} UTC`);
      const q = toPdfPoint((x + 2) / v.width, (y + h + 7) / v.height, v.crop, v.rotation);
      v.page.drawText(note, { x: q.x, y: q.y, size: 6, font: v.font, color: INK, rotate: degrees(v.rotation) });
    }
    return;
  }
  if (f.type === "table") {
    const cw = w / f.columns.length, rh = h / f.rows;
    for (let r = 0; r < f.rows; r++) for (let c = 0; c < f.columns.length; c++) write(v, doc.values[cellKey(f.id, r, c)] ?? "", x + c * cw, y + r * rh, cw, rh, false);
    return;
  }
  write(v, f.type === "date" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value.replace(/^(\d{4})-(\d{2})-(\d{2})$/, "$2/$3/$1") : value, x, y, w, h, f.type === "multiline");
}

export async function stampPdf(background: Uint8Array, doc: PaperworkDoc): Promise<Uint8Array> {
  const pdf = await PDFDocument.load(background);
  // A PDF that already had form boxes: fix them in place first, so they cannot cover what is written here.
  try { if (pdf.getForm().getFields().length) pdf.getForm().flatten(); } catch { /* left as they are */ }
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const pages = pdf.getPages();
  for (const f of doc.fields) {
    const page = pages[f.page];
    if (!page) continue;
    const crop = page.getCropBox(), rotation = ((page.getRotation().angle % 360) + 360) % 360;
    const turned = rotation === 90 || rotation === 270;
    await stampField(pdf, { page, font, crop, rotation, width: turned ? crop.height : crop.width, height: turned ? crop.width : crop.height }, f, doc);
  }
  return pdf.save();
}

/** The cleaned scan of one or more photos, as a PDF whose pages have the photos' shape. */
export async function scanToPdf(pages: { jpeg: Uint8Array; width: number; height: number }[]): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  for (const p of pages) {
    const w = p.width > p.height ? 792 : 612, h = (w * p.height) / p.width;
    const image = await pdf.embedJpg(p.jpeg);
    pdf.addPage([w, h]).drawImage(image, { x: 0, y: 0, width: w, height: h });
  }
  return pdf.save();
}
