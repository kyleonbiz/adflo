import type { TextRun } from "./detect";
import { MAX_PAGES, sanitizeFields } from "./logic";
import type { PageSize, ScanField } from "./types";

/** Draws PDF pages in the browser (PDF.js, with scripts, XFA and remote fonts switched off). */
export interface Rendered extends PageSize { url: string; pixelWidth: number; pixelHeight: number; text: TextRun[]; boxes: ScanField[]; image: ImageData }

/** Long edge of a rendered page, in pixels: sharp on screen and within what the field reader accepts without shrinking. */
const EDGE = 1540;

export async function renderPdf(bytes: Uint8Array): Promise<Rendered[]> {
  const { getDocumentProxy } = await import("unpdf");
  // PDF.js takes ownership of the buffer, so hand it a copy.
  const pdf = await getDocumentProxy(new Uint8Array(bytes), { enableXfa: false, useSystemFonts: true, verbosity: 0 });
  try {
    if (pdf.numPages > MAX_PAGES) throw new Error(`Use a document of ${MAX_PAGES} pages or fewer.`);
    const out: Rendered[] = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: EDGE / Math.max(base.width, base.height) });
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const context = canvas.getContext("2d", { willReadFrequently: true })!;
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas, canvasContext: context, viewport }).promise;

      // Boxes are turned into page-relative ones through the viewport, so a rotated page lines up too.
      const rel = (r: number[]) => {
        const [x1, y1] = viewport.convertToViewportPoint(r[0]!, r[1]!), [x2, y2] = viewport.convertToViewportPoint(r[2]!, r[3]!);
        return { x: Math.min(x1!, x2!) / canvas.width, y: Math.min(y1!, y2!) / canvas.height, w: Math.abs(x2! - x1!) / canvas.width, h: Math.abs(y2! - y1!) / canvas.height };
      };
      const content = await page.getTextContent();
      const text: TextRun[] = content.items.flatMap((i) => {
        if (!("str" in i) || !i.str.trim()) return [];
        const [x, y] = [i.transform[4] as number, i.transform[5] as number];
        return [{ text: i.str, ...rel([x, y, x + i.width, y + (i.height || 10)]) }];
      });
      // A PDF that already has form boxes says exactly where they are.
      const widgets = (await page.getAnnotations()).filter((a) => a.subtype === "Widget" && a.rect);
      const boxes = sanitizeFields(widgets.map((a) => {
        const b = rel(a.rect as number[]);
        const type = a.fieldType === "Btn" ? "checkbox" : a.fieldType === "Ch" ? "choice" : a.fieldType === "Sig" ? "signature" : a.multiLine ? "multiline" : "text";
        return { ...b, type, label: String(a.alternativeText || a.fieldName || ""), options: (a.options as { displayValue?: string }[] | undefined)?.map((o) => o.displayValue ?? "") };
      }), n - 1, { width: 1, height: 1 }, `p${n - 1}`);

      out.push({
        width: base.width, height: base.height, pixelWidth: canvas.width, pixelHeight: canvas.height,
        url: canvas.toDataURL("image/jpeg", 0.85), image: context.getImageData(0, 0, canvas.width, canvas.height), text, boxes,
      });
      page.cleanup();
    }
    return out;
  } finally {
    await pdf.loadingTask.destroy().catch(() => undefined);
  }
}
