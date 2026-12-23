"use client";

/* eslint-disable @next/next/no-img-element -- local images drawn in the browser */
import { useRef, useState } from "react";
import { RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { brighten, flatSize, flatten, type Point } from "@/lib/paperwork/geometry";

/** A photo waiting to be cleaned up: the corners of the paper (0 to 1) and how to adjust it. */
export interface Photo { canvas: HTMLCanvasElement; url: string; corners: Point[]; brighten: boolean }

const MAX_EDGE = 1800;
const FULL: Point[] = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];
const CORNERS = ["Top left", "Top right", "Bottom right", "Bottom left"];

function canvasOf(width: number, height: number) {
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  return c;
}

const photoFrom = (canvas: HTMLCanvasElement): Photo => ({ canvas, url: canvas.toDataURL("image/jpeg", 0.85), corners: FULL, brighten: false });

/** Reads a photo, turned the right way up as the camera recorded it. */
export async function readPhoto(file: File): Promise<Photo> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const k = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = canvasOf(Math.round(bitmap.width * k), Math.round(bitmap.height * k));
  const g = canvas.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return photoFrom(canvas);
}

function turned(p: Photo): Photo {
  const c = canvasOf(p.canvas.height, p.canvas.width);
  const g = c.getContext("2d")!;
  g.translate(c.width, 0);
  g.rotate(Math.PI / 2);
  g.drawImage(p.canvas, 0, 0);
  return { ...photoFrom(c), brighten: p.brighten };
}

/** The flat, cleaned page as a JPEG. */
export async function cleanPhoto(p: Photo): Promise<{ jpeg: Uint8Array; width: number; height: number }> {
  const { width, height } = p.canvas;
  const corners = p.corners.map((c) => ({ x: c.x * width, y: c.y * height }));
  let img: { data: Uint8ClampedArray; width: number; height: number } = p.canvas.getContext("2d")!.getImageData(0, 0, width, height);
  const full = p.corners.every((c, i) => c.x === FULL[i]!.x && c.y === FULL[i]!.y);
  if (!full) {
    const flat = flatten(img, corners, flatSize(corners, MAX_EDGE));
    if (!flat) throw new Error("Those corners do not make a page. Move them to the four corners of the paper.");
    img = flat;
  }
  if (p.brighten) img = brighten(img);
  const out = canvasOf(img.width, img.height);
  out.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(img.data), img.width, img.height), 0, 0);
  const blob = await new Promise<Blob>((resolve, reject) => out.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not save the image."))), "image/jpeg", 0.88));
  return { jpeg: new Uint8Array(await blob.arrayBuffer()), width: img.width, height: img.height };
}

export function PhotoPrep({ photo, index, onChange }: { photo: Photo; index: number; onChange: (p: Photo) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const move = (i: number, x: number, y: number) => {
    const clamp = (v: number) => Math.min(1, Math.max(0, v));
    onChange({ ...photo, corners: photo.corners.map((c, n) => (n === i ? { x: clamp(x), y: clamp(y) } : c)) });
  };

  return (
    <div className="space-y-2">
      <div ref={box} className="relative mx-auto w-full max-w-sm touch-none select-none">
        <img src={photo.url} alt={`Photo ${index + 1}`} className="block w-full rounded-lg border" draggable={false} />
        <svg className="pointer-events-none absolute inset-0 size-full" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden>
          <polygon points={photo.corners.map((c) => `${c.x},${c.y}`).join(" ")} fill="none" stroke="#2563eb" strokeWidth={2} vectorEffect="non-scaling-stroke" />
        </svg>
        {photo.corners.map((c, i) => (
          <button
            key={i}
            type="button"
            aria-label={`${CORNERS[i]} corner of page ${index + 1}. Use the arrow keys to move it.`}
            className="absolute size-7 -translate-x-1/2 -translate-y-1/2 cursor-move rounded-full border-2 border-blue-600 bg-white/70"
            style={{ left: `${c.x * 100}%`, top: `${c.y * 100}%` }}
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setDrag(i); }}
            onPointerUp={() => setDrag(null)}
            onPointerMove={(e) => {
              if (drag !== i || !box.current) return;
              const r = box.current.getBoundingClientRect();
              move(i, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
            }}
            onKeyDown={(e) => {
              const d = { ArrowLeft: [-0.01, 0], ArrowRight: [0.01, 0], ArrowUp: [0, -0.01], ArrowDown: [0, 0.01] }[e.key];
              if (!d) return;
              e.preventDefault();
              move(i, c.x + d[0]!, c.y + d[1]!);
            }}
          />
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-center gap-3 text-sm">
        <Button type="button" variant="outline" size="sm" onClick={() => onChange(turned(photo))}><RotateCw /> Rotate</Button>
        <label className="flex items-center gap-2">
          <input type="checkbox" className="size-4 accent-primary" checked={photo.brighten} onChange={(e) => onChange({ ...photo, brighten: e.target.checked })} />
          Brighten a dim photo
        </label>
      </div>
    </div>
  );
}
