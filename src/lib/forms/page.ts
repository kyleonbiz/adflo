import type { CSSProperties } from "react";
import type { FieldBox, FormField, FormTemplate } from "./types";

/** A page photo is stored inside a record, which holds at most 200 KB, so the JPEG data URL is capped a little under that. */
export const MAX_PAGE_CHARS = 180_000;
/** Smallest box the builder or the reader will keep, as a fraction of the page: about 1% of its width or height. */
const MIN_SIDE = 0.01;

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/**
 * Keeps a box inside the page. Anything missing, not a number, or too small becomes no box at all, so the field is listed
 * under the page instead of being placed somewhere wrong.
 */
export function cleanBox(raw: unknown): FieldBox | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const o = raw as Record<string, unknown>;
  const x = num(o.x), y = num(o.y), w = num(o.w), h = num(o.h);
  if (x === null || y === null || w === null || h === null) return undefined;
  const x0 = Math.min(Math.max(x, 0), 1);
  const y0 = Math.min(Math.max(y, 0), 1);
  const w0 = Math.min(w, 1 - x0);
  const h0 = Math.min(h, 1 - y0);
  if (w0 < MIN_SIDE || h0 < MIN_SIDE) return undefined;
  return { x: x0, y: y0, w: w0, h: h0 };
}

/** Where a box sits on the page, as percentages for absolute positioning. */
export function boxStyle(box: FieldBox): CSSProperties {
  return {
    left: `${box.x * 100}%`,
    top: `${box.y * 100}%`,
    width: `${box.w * 100}%`,
    height: `${box.h * 100}%`,
  };
}

/** Fields that have a place on the page, and the rest, which are listed below it. */
export function splitFields(fields: FormField[]): { placed: (FormField & { box: FieldBox })[]; unplaced: FormField[] } {
  const placed: (FormField & { box: FieldBox })[] = [];
  const unplaced: FormField[] = [];
  for (const f of fields) {
    if (f.box) placed.push({ ...f, box: f.box });
    else unplaced.push(f);
  }
  return { placed, unplaced };
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * The filled-in form as a printable page: the photo of the paper, with each answer written into its box. Fields without a
 * box are listed at the bottom, so no answer is lost. Returns null when the form has no page.
 */
export function pageHtml(form: FormTemplate, values: Record<string, string>, submittedBy: string): string | null {
  if (!form.page) return null;
  const { placed, unplaced } = splitFields(form.fields);
  const answer = (f: FormField) => (f.type === "checkbox" ? (values[f.id] === "true" ? "&#10003;" : "") : esc(values[f.id] ?? ""));
  const boxes = placed.map((f) => {
    const s = boxStyle(f.box);
    return `<span style="left:${s.left};top:${s.top};width:${s.width};height:${s.height}">${answer(f)}</span>`;
  }).join("");
  const rest = unplaced.length
    ? `<ol class="rest">${unplaced.map((f) => `<li><b>${esc(f.label)}:</b> ${f.type === "checkbox" ? (values[f.id] === "true" ? "Yes" : "No") : esc(values[f.id] ?? "")}</li>`).join("")}</ol>`
    : "";
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>${esc(form.name)}</title><style>
@page{size:letter;margin:.4in}
*{box-sizing:border-box}
body{margin:0;font:10pt/1.2 Helvetica,Arial,sans-serif;color:#111}
.page{position:relative;width:100%}
.page img{display:block;width:100%;height:auto}
.page span{position:absolute;display:flex;align-items:center;overflow:hidden;padding:0 2pt;white-space:pre-wrap;font-size:10pt}
.rest{margin:12pt 0 0;padding-left:18pt} .rest li{margin:3pt 0}
.by{font-size:8pt;color:#555;margin-top:8pt}
</style><body><div class="page"><img src="${form.page.src}" alt="">${boxes}</div>${rest}<p class="by">Submitted by ${esc(submittedBy)}</p></body></html>`;
}
