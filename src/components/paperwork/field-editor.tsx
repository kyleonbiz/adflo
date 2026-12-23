"use client";

/* eslint-disable @next/next/no-img-element -- page images drawn in the browser */
import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { AUTOFILL_OPTIONS } from "@/lib/paperwork/autofill";
import { MAX_COLUMNS, MAX_TABLE_ROWS, clampBox, makeField } from "@/lib/paperwork/logic";
import { SCAN_FIELD_TYPES, type ScanField, type ScanFieldType } from "@/lib/paperwork/types";
import type { Rendered } from "@/lib/paperwork/render";
import { NativeSelect } from "./select";

type Drag = { id: string; mode: "move" | "size"; x: number; y: number; from: ScanField };

/** The original page stays as the fixed background; fields are see-through boxes on top that can be moved, sized and changed. */
export function FieldEditor({ pages, fields, onChange }: { pages: Rendered[]; fields: ScanField[]; onChange: (f: ScanField[]) => void }) {
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [adding, setAdding] = useState<ScanFieldType>("text");
  const [original, setOriginal] = useState(false);
  const surface = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const current = pages[Math.min(page, pages.length - 1)]!;
  const field = fields.find((f) => f.id === selected) ?? null;
  const onPage = fields.filter((f) => f.page === page);

  const patch = (id: string, change: Partial<ScanField>) => onChange(fields.map((f) => (f.id === id ? { ...f, ...change } : f)));
  const place = (f: ScanField, dx: number, dy: number, mode: Drag["mode"]) =>
    patch(f.id, clampBox(mode === "move" ? { x: f.x + dx, y: f.y + dy, w: f.w, h: f.h } : { x: f.x, y: f.y, w: Math.min(f.w + dx, 1 - f.x), h: Math.min(f.h + dy, 1 - f.y) }));

  const add = () => {
    const f = makeField(`f-${crypto.randomUUID().slice(0, 8)}`, page, adding);
    onChange([...fields, f]);
    setSelected(f.id);
    setOriginal(false);
  };
  const remove = (id: string) => { onChange(fields.filter((f) => f.id !== id)); setSelected(null); };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <NativeSelect aria-label="Type of field to add" className="w-40" value={adding} onChange={(e) => setAdding(e.target.value as ScanFieldType)}>
            {SCAN_FIELD_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </NativeSelect>
          <Button type="button" size="sm" onClick={add}><Plus /> Add field</Button>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="size-4 accent-primary" checked={original} onChange={(e) => setOriginal(e.target.checked)} />
            Show the original only
          </label>
          {pages.length > 1 && (
            <span className="ml-auto flex items-center gap-1 text-sm">
              <Button type="button" variant="ghost" size="icon-sm" aria-label="Previous page" disabled={page === 0} onClick={() => setPage(page - 1)}><ChevronLeft /></Button>
              Page {page + 1} of {pages.length}
              <Button type="button" variant="ghost" size="icon-sm" aria-label="Next page" disabled={page === pages.length - 1} onClick={() => setPage(page + 1)}><ChevronRight /></Button>
            </span>
          )}
        </div>
        <div ref={surface} className="relative select-none overflow-hidden rounded-lg border bg-white" data-testid="scan-page">
          <img src={current.url} alt={`Page ${page + 1} of your document`} className="block w-full" draggable={false} />
          {!original && onPage.map((f) => (
            <div key={f.id} className="absolute" style={{ left: `${f.x * 100}%`, top: `${f.y * 100}%`, width: `${f.w * 100}%`, height: `${f.h * 100}%` }}>
              <button
                type="button"
                data-testid="scan-field"
                aria-label={`${f.label} field. Arrow keys move it, Shift with arrows resizes it, Delete removes it.`}
                aria-pressed={f.id === selected}
                className={cn("size-full cursor-move touch-none rounded-sm border bg-blue-500/10", f.id === selected ? "border-2 border-blue-700 bg-blue-500/25" : "border-blue-500")}
                onClick={() => setSelected(f.id)}
                onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setSelected(f.id); drag.current = { id: f.id, mode: "move", x: e.clientX, y: e.clientY, from: f }; }}
                onPointerMove={(e) => {
                  const d = drag.current, r = surface.current?.getBoundingClientRect();
                  if (d?.id === f.id && r) place(d.from, (e.clientX - d.x) / r.width, (e.clientY - d.y) / r.height, d.mode);
                }}
                onPointerUp={() => { drag.current = null; }}
                onKeyDown={(e) => {
                  if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); remove(f.id); return; }
                  const d = { ArrowLeft: [-0.004, 0], ArrowRight: [0.004, 0], ArrowUp: [0, -0.003], ArrowDown: [0, 0.003] }[e.key];
                  if (!d) return;
                  e.preventDefault();
                  place(f, d[0]!, d[1]!, e.shiftKey ? "size" : "move");
                }}
              />
              {f.id === selected && (
                <span
                  aria-hidden
                  className="absolute -bottom-2 -right-2 size-4 cursor-nwse-resize touch-none rounded-full border-2 border-blue-700 bg-white"
                  onPointerDown={(e) => { e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); drag.current = { id: f.id, mode: "size", x: e.clientX, y: e.clientY, from: f }; }}
                  onPointerMove={(e) => {
                    const d = drag.current, r = surface.current?.getBoundingClientRect();
                    if (d?.id === f.id && d.mode === "size" && r) place(d.from, (e.clientX - d.x) / r.width, (e.clientY - d.y) / r.height, "size");
                  }}
                  onPointerUp={() => { drag.current = null; }}
                />
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        <div className="space-y-1">
          <Label htmlFor="field-pick">Fields on this page ({onPage.length})</Label>
          <NativeSelect id="field-pick" value={field?.page === page ? field.id : ""} onChange={(e) => setSelected(e.target.value || null)}>
            <option value="">Choose a field</option>
            {onPage.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
          </NativeSelect>
        </div>
        {field && field.page === page && (
          <div className="space-y-3 rounded-xl border bg-card p-3" data-testid="field-settings">
            <div className="space-y-1">
              <Label htmlFor="field-label">Label</Label>
              <Input id="field-label" value={field.label} onChange={(e) => patch(field.id, { label: e.target.value.slice(0, 80) })} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="field-type">Type</Label>
              <NativeSelect id="field-type" value={field.type} onChange={(e) => {
                const next = makeField(field.id, field.page, e.target.value as ScanFieldType, { ...field, options: field.options, columns: field.columns, rows: field.rows || undefined });
                onChange(fields.map((f) => (f.id === field.id ? next : f)));
              }}>
                {SCAN_FIELD_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </NativeSelect>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-primary" checked={field.required} onChange={(e) => patch(field.id, { required: e.target.checked })} />
              Required
            </label>
            {field.type === "choice" && (
              <div className="space-y-1">
                <Label htmlFor="field-options">Choices, separated by commas</Label>
                <Input id="field-options" value={field.options.join(",")} onChange={(e) => patch(field.id, { options: e.target.value.split(",").slice(0, 20) })} />
              </div>
            )}
            {field.type === "checkbox" && (
              <div className="space-y-1">
                <Label htmlFor="field-group">Only one of a set (give them the same name)</Label>
                <Input id="field-group" value={field.group} onChange={(e) => patch(field.id, { group: e.target.value.slice(0, 40) })} />
              </div>
            )}
            {field.type === "table" && (
              <>
                <div className="space-y-1">
                  <Label htmlFor="field-columns">Columns, separated by commas</Label>
                  <Input id="field-columns" value={field.columns.join(",")} onChange={(e) => patch(field.id, { columns: e.target.value.split(",").slice(0, MAX_COLUMNS) })} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="field-rows">Rows</Label>
                  <Input id="field-rows" type="number" min={1} max={MAX_TABLE_ROWS} value={field.rows} onChange={(e) => patch(field.id, { rows: Math.min(MAX_TABLE_ROWS, Math.max(1, Math.round(Number(e.target.value) || 1))) })} />
                </div>
              </>
            )}
            {!["checkbox", "signature", "initials", "table"].includes(field.type) && (
              <>
                <div className="space-y-1">
                  <Label htmlFor="field-default">Starts filled with</Label>
                  <Input id="field-default" value={field.defaultValue} onChange={(e) => patch(field.id, { defaultValue: e.target.value.slice(0, 500) })} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="field-autofill">Fill from AdFlo</Label>
                  <NativeSelect id="field-autofill" value={field.autofill} onChange={(e) => patch(field.id, { autofill: e.target.value })}>
                    <option value="">No</option>
                    {AUTOFILL_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </NativeSelect>
                </div>
              </>
            )}
            <Button type="button" variant="outline" size="sm" onClick={() => remove(field.id)}><Trash2 /> Remove field</Button>
          </div>
        )}
      </div>
    </div>
  );
}
