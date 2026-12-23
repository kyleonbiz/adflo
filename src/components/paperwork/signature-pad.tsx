"use client";

/* eslint-disable @next/next/no-img-element -- a data URL made in the browser */
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const W = 400, H = 100;

/** A typed name drawn as an image, for people who cannot or do not want to draw. */
export function typedSignature(name: string): string {
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  g.fillStyle = "#0d1240";
  g.font = "italic 44px 'Segoe Script', 'Brush Script MT', cursive";
  g.textBaseline = "middle";
  g.fillText(name, 8, H / 2, W - 16);
  return c.toDataURL("image/png");
}

/** Draw or type a signature. It counts only when the person named presses Sign, having agreed. */
export function SignaturePad({ label, value, signedBy, onSign, onClear }: {
  label: string;
  value: string;
  signedBy: string;
  onSign: (image: string, name: string) => void;
  onClear: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [drawn, setDrawn] = useState(false);
  const [name, setName] = useState("");
  const [agreed, setAgreed] = useState(false);

  if (value) {
    return (
      <div className="space-y-1">
        <img src={value} alt={`${label}, signed by ${signedBy}`} className="h-12 rounded border bg-white" />
        <p className="text-xs text-muted-foreground">Signed by {signedBy}</p>
        <Button type="button" variant="outline" size="sm" onClick={() => { setDrawn(false); setAgreed(false); onClear(); }}>Sign again</Button>
      </div>
    );
  }

  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H] as const;
  };

  return (
    <div className="space-y-2 rounded-lg border p-2">
      <canvas
        ref={canvas}
        width={W}
        height={H}
        role="img"
        aria-label={`${label}: draw your signature here, or leave it empty to sign with your typed name`}
        className="w-full touch-none rounded border bg-white"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drawing.current = true;
          const g = e.currentTarget.getContext("2d")!;
          g.lineWidth = 2.5;
          g.lineCap = "round";
          g.strokeStyle = "#0d1240";
          g.beginPath();
          g.moveTo(...point(e));
        }}
        onPointerMove={(e) => {
          if (!drawing.current) return;
          const g = e.currentTarget.getContext("2d")!;
          g.lineTo(...point(e));
          g.stroke();
          setDrawn(true);
        }}
        onPointerUp={() => { drawing.current = false; }}
      />
      <Input aria-label={`Full name of the person signing ${label}`} placeholder="Full name of the person signing" value={name} onChange={(e) => setName(e.target.value.slice(0, 80))} autoComplete="off" />
      <label className="flex items-start gap-2 text-xs">
        <input type="checkbox" className="size-4 accent-primary" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
        I am this person and I agree to sign this document.
      </label>
      <div className="flex gap-2">
        <Button type="button" size="sm" disabled={!name.trim() || !agreed} onClick={() => onSign(drawn ? canvas.current!.toDataURL("image/png") : typedSignature(name.trim()), name.trim())}>Sign</Button>
        {drawn && <Button type="button" size="sm" variant="ghost" onClick={() => { canvas.current?.getContext("2d")?.clearRect(0, 0, W, H); setDrawn(false); }}>Clear drawing</Button>}
      </div>
    </div>
  );
}
