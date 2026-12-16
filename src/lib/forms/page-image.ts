import { MAX_PAGE_CHARS } from "./page";
import type { FormPage } from "./types";

/** Sizes tried in order, longest side first, until the JPEG fits in a record. */
const ATTEMPTS: { edge: number; quality: number }[] = [
  { edge: 1200, quality: 0.72 },
  { edge: 1000, quality: 0.65 },
  { edge: 850, quality: 0.6 },
];

/**
 * Makes the page image for an exact copy: the photo scaled down and saved as a JPEG, small enough to keep with the form.
 * The same image is sent to the reader, so the boxes it returns line up with what is stored.
 * Returns null for a file the browser cannot draw (for example a PDF), so the caller can fall back to the text layout.
 */
export async function pageFromImage(file: File): Promise<{ page: FormPage; blob: Blob } | null> {
  if (file.type === "application/pdf") return null;
  const bitmap = await loadBitmap(file);
  if (!bitmap) return null;
  for (const { edge, quality } of ATTEMPTS) {
    const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(bitmap.source, 0, 0, width, height);
    const src = canvas.toDataURL("image/jpeg", quality);
    if (src.length <= MAX_PAGE_CHARS) {
      const blob = await (await fetch(src)).blob();
      return { page: { src, width, height }, blob };
    }
  }
  return null;
}

async function loadBitmap(file: File): Promise<{ source: CanvasImageSource; width: number; height: number } | null> {
  try {
    const bitmap = await createImageBitmap(file);
    return { source: bitmap, width: bitmap.width, height: bitmap.height };
  } catch {
    return null;
  }
}

/**
 * The first page of a PDF, drawn as an image and then treated exactly like a photo. Only page 1 is used: a form that runs
 * over several pages keeps its first page as the copy. Returns null when the PDF cannot be drawn.
 */
export async function pageFromPdf(file: File): Promise<{ page: FormPage; blob: Blob } | null> {
  try {
    const { renderPageAsImage } = await import("unpdf");
    const png = await renderPageAsImage(new Uint8Array(await file.arrayBuffer()), 1, { scale: 2 });
    return await pageFromImage(new File([png], "page-1.png", { type: "image/png" }));
  } catch {
    return null;
  }
}
