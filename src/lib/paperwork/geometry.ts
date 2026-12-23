import type { Box } from "./types";

export interface Point { x: number; y: number }
export interface Pixels { data: Uint8ClampedArray; width: number; height: number }

/**
 * Where a point of the page as displayed (0 to 1, from the top left) lands in PDF coordinates (points, from the bottom
 * left), for a page with a crop box and a rotation of 0, 90, 180 or 270 degrees.
 */
export function toPdfPoint(u: number, v: number, crop: { x: number; y: number; width: number; height: number }, rotation: number): Point {
  const r = ((rotation % 360) + 360) % 360;
  const { x, y, width: w, height: h } = crop;
  if (r === 90) return { x: x + v * w, y: y + u * h };
  if (r === 180) return { x: x + (1 - u) * w, y: y + v * h };
  if (r === 270) return { x: x + (1 - v) * w, y: y + (1 - u) * h };
  return { x: x + u * w, y: y + (1 - v) * h };
}

/** Solves a small linear system by Gaussian elimination with pivoting; null when it has no single answer. */
function solve(a: number[][], b: number[]): number[] | null {
  const n = b.length;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(a[r]![c]!) > Math.abs(a[p]![c]!)) p = r;
    if (Math.abs(a[p]![c]!) < 1e-9) return null;
    [a[c], a[p]] = [a[p]!, a[c]!];
    [b[c], b[p]] = [b[p]!, b[c]!];
    for (let r = c + 1; r < n; r++) {
      const k = a[r]![c]! / a[c]![c]!;
      for (let j = c; j < n; j++) a[r]![j]! -= k * a[c]![j]!;
      b[r]! -= k * b[c]!;
    }
  }
  const out = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = b[r]!;
    for (let j = r + 1; j < n; j++) s -= a[r]![j]! * out[j]!;
    out[r] = s / a[r]![r]!;
  }
  return out;
}

/** The perspective transform taking each `from` point to its `to` point (four of each). */
export function homography(from: Point[], to: Point[]): number[] | null {
  const a: number[][] = [], b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = from[i]!, { x: u, y: v } = to[i]!;
    a.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
    a.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
  }
  const h = solve(a, b);
  return h ? [...h, 1] : null;
}

export function project(h: number[], p: Point): Point {
  const d = h[6]! * p.x + h[7]! * p.y + h[8]!;
  return { x: (h[0]! * p.x + h[1]! * p.y + h[2]!) / d, y: (h[3]! * p.x + h[4]! * p.y + h[5]!) / d };
}

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** The size of the flat page inside four corners (top left, top right, bottom right, bottom left), capped on its long side. */
export function flatSize(c: Point[], maxEdge: number): { width: number; height: number } {
  const w = Math.max(dist(c[0]!, c[1]!), dist(c[3]!, c[2]!)), h = Math.max(dist(c[0]!, c[3]!), dist(c[1]!, c[2]!));
  const k = Math.min(1, maxEdge / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) };
}

/** Straightens a photographed page: the area inside the four corners becomes a flat rectangle. Nothing on the page is altered. */
export function flatten(src: Pixels, corners: Point[], out: { width: number; height: number }): Pixels | null {
  const rect = [{ x: 0, y: 0 }, { x: out.width, y: 0 }, { x: out.width, y: out.height }, { x: 0, y: out.height }];
  const h = homography(rect, corners);
  if (!h) return null;
  const data = new Uint8ClampedArray(out.width * out.height * 4);
  const s = src.data, sw = src.width, sh = src.height;
  for (let y = 0; y < out.height; y++) {
    for (let x = 0; x < out.width; x++) {
      const p = project(h, { x: x + 0.5, y: y + 0.5 });
      const px = Math.min(sw - 1, Math.max(0, p.x - 0.5)), py = Math.min(sh - 1, Math.max(0, p.y - 0.5));
      const x0 = Math.floor(px), y0 = Math.floor(py), x1 = Math.min(sw - 1, x0 + 1), y1 = Math.min(sh - 1, y0 + 1);
      const fx = px - x0, fy = py - y0, o = (y * out.width + x) * 4;
      for (let c = 0; c < 3; c++) {
        const top = s[(y0 * sw + x0) * 4 + c]! * (1 - fx) + s[(y0 * sw + x1) * 4 + c]! * fx;
        const bottom = s[(y1 * sw + x0) * 4 + c]! * (1 - fx) + s[(y1 * sw + x1) * 4 + c]! * fx;
        data[o + c] = top * (1 - fy) + bottom * fy;
      }
      data[o + 3] = 255;
    }
  }
  return { data, width: out.width, height: out.height };
}

/** Evens out a dim photo: stretches the levels between the darkest and lightest few percent, the same for every colour. */
export function brighten(img: Pixels): Pixels {
  const hist = new Array<number>(256).fill(0);
  for (let i = 0; i < img.data.length; i += 4) hist[Math.round((img.data[i]! + img.data[i + 1]! + img.data[i + 2]!) / 3)]!++;
  const total = img.width * img.height;
  const level = (share: number) => { let n = 0; for (let i = 0; i < 256; i++) { n += hist[i]!; if (n >= total * share) return i; } return 255; };
  const lo = level(0.01), hi = level(0.85);
  if (hi - lo < 40) return img;
  const data = new Uint8ClampedArray(img.data);
  for (let i = 0; i < data.length; i += 4) for (let c = 0; c < 3; c++) data[i + c] = ((img.data[i + c]! - lo) * 255) / (hi - lo);
  return { data, width: img.width, height: img.height };
}

/** Is this box inside that one (mostly)? Used to drop a detected line that another field already covers. */
export function overlap(a: Box, b: Box): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? (w * h) / Math.min(a.w * a.h, b.w * b.h) : 0;
}
