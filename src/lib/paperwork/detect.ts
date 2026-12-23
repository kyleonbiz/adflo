import { makeField, MAX_FIELDS } from "./logic";
import { overlap, type Pixels } from "./geometry";
import type { ScanField } from "./types";

/**
 * Finding blanks without a model: ruled lines to write on and small squares to tick, read straight from the page image.
 * It is deliberately modest; a person reviews every field before the template is saved.
 */

/** A piece of printed text with its position (0 to 1), from a digital PDF. Used to name the field beside it. */
export interface TextRun { text: string; x: number; y: number; w: number; h: number }

interface Run { x: number; y: number; len: number; thick: number }

function darkMap(img: Pixels): Uint8Array {
  const out = new Uint8Array(img.width * img.height);
  for (let i = 0; i < out.length; i++) out[i] = img.data[i * 4]! * 0.3 + img.data[i * 4 + 1]! * 0.59 + img.data[i * 4 + 2]! * 0.11 < 150 ? 1 : 0;
  return out;
}

/** Horizontal strokes at least `min` pixels long, with neighbouring rows of the same stroke merged. */
function horizontalRuns(dark: Uint8Array, w: number, h: number, min: number): Run[] {
  const done: Run[] = [];
  let open: Run[] = [];
  for (let y = 0; y < h; y++) {
    const next: Run[] = [];
    for (let x = 0; x < w; x++) {
      if (!dark[y * w + x]) continue;
      let end = x;
      while (end + 1 < w && dark[y * w + end + 1]) end++;
      const len = end - x + 1;
      if (len >= min) {
        const i = open.findIndex((r) => Math.abs(r.x - x) <= 4 && Math.abs(r.len - len) <= 8);
        if (i >= 0) { const [r] = open.splice(i, 1); r!.thick++; next.push(r!); } else next.push({ x, y, len, thick: 1 });
      }
      x = end;
    }
    done.push(...open);
    open = next;
  }
  done.push(...open);
  return done;
}

const share = (dark: Uint8Array, w: number, x0: number, y0: number, x1: number, y1: number): number => {
  let n = 0, total = 0;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { total++; n += dark[y * w + x] ?? 0; }
  return total ? n / total : 0;
};

/** The words just left of a box on the same line, else just above it. */
export function nearbyLabel(box: { x: number; y: number; w: number; h: number }, text: TextRun[], rightSide = false): string {
  const clean = (s: string) => s.replace(/[_.]{3,}/g, " ").replace(/[:\s]+$/g, "").replace(/\s+/g, " ").trim().slice(0, 80);
  const mid = box.y + box.h / 2;
  const sameLine = text.filter((t) => clean(t.text) && Math.abs(t.y + t.h / 2 - mid) < Math.max(box.h, t.h));
  const beside = rightSide
    ? sameLine.filter((t) => t.x >= box.x + box.w - 0.005 && t.x - (box.x + box.w) < 0.05).sort((a, b) => a.x - b.x)[0]
    : sameLine.filter((t) => t.x < box.x + 0.02 && box.x - (t.x + t.w) < 0.2).sort((a, b) => b.x + b.w - (a.x + a.w))[0];
  if (beside) return clean(beside.text);
  const above = text.filter((t) => clean(t.text) && t.y + t.h <= box.y + 0.01 && box.y - (t.y + t.h) < 0.03 && t.x < box.x + box.w && t.x + t.w > box.x).sort((a, b) => b.y - a.y)[0];
  return above ? clean(above.text) : "";
}

const typeFor = (label: string) => (/signature|sign here|signed by/i.test(label) ? "signature" : /initials/i.test(label) ? "initials" : /\bdate\b|\bd\.?o\.?b\b/i.test(label) ? "date" : "text") as ScanField["type"];

export function detectFromPixels(img: Pixels, page: number, text: TextRun[] = [], idPrefix = `p${page}`): ScanField[] {
  const { width: w, height: h } = img;
  const dark = darkMap(img);
  const out: ScanField[] = [];
  const add = (field: ScanField) => { if (out.length < MAX_FIELDS && !out.some((f) => overlap(f, field) > 0.5)) out.push(field); };

  // Squares: a short top edge with a matching bottom edge one side-length below, both sides drawn, inside mostly empty.
  const minBox = Math.max(8, Math.round(w * 0.012)), maxBox = Math.round(w * 0.032);
  const short = horizontalRuns(dark, w, h, minBox).filter((r) => r.len <= maxBox);
  for (const top of short) {
    const bottom = short.find((r) => Math.abs(r.x - top.x) <= 2 && Math.abs(r.len - top.len) <= 3 && Math.abs(r.y - top.y - top.len) <= 4 && r.y > top.y);
    if (!bottom) continue;
    const x1 = top.x + top.len - 1, y1 = bottom.y + bottom.thick - 1;
    const side = (x: number) => Math.max(share(dark, w, x, top.y, x, y1), share(dark, w, x + 1, top.y, x + 1, y1), share(dark, w, x - 1, top.y, x - 1, y1));
    if (side(top.x) < 0.8 || side(x1) < 0.8) continue;
    const pad = Math.max(2, top.thick + 1);
    if (share(dark, w, top.x + pad, top.y + pad, x1 - pad, y1 - pad) > 0.2) continue;
    const box = { x: top.x / w, y: top.y / h, w: top.len / w, h: (y1 - top.y + 1) / h };
    add(makeField(`${idPrefix}-${out.length + 1}`, page, "checkbox", { ...box, label: nearbyLabel(box, text, true) || `Checkbox ${out.length + 1}` }));
  }

  // Lines to write on: long, thin, with clear space just above.
  const height = Math.round(h * 0.022);
  for (const line of horizontalRuns(dark, w, h, Math.round(w * 0.07))) {
    if (line.thick > Math.max(5, h * 0.004) || line.y < height) continue;
    if (share(dark, w, line.x + 2, line.y - height, line.x + line.len - 3, line.y - 3) > 0.04) continue;
    const box = { x: line.x / w, y: (line.y - height) / h, w: line.len / w, h: height / h };
    const label = nearbyLabel(box, text);
    // A full-width line with no words near it is usually a divider, not a blank.
    if (!label && box.w > 0.8) continue;
    add(makeField(`${idPrefix}-${out.length + 1}`, page, typeFor(label), { ...box, label: label || `Field ${out.length + 1}` }));
  }
  return out.sort((a, b) => a.y - b.y || a.x - b.x);
}
