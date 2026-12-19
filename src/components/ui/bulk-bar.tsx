"use client";
import { useCallback, useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

/** A set of selected record ids, for the bulk-action bar. */
export function useSelection() {
  const [ids, setIds] = useState<ReadonlySet<string>>(new Set());
  const toggle = useCallback((id: string) => setIds((cur) => { const n = new Set(cur); if (n.has(id)) n.delete(id); else n.add(id); return n; }), []);
  const set = useCallback((all: string[]) => setIds(new Set(all)), []);
  const clear = useCallback(() => setIds(new Set()), []);
  return { ids, toggle, set, clear, has: (id: string) => ids.has(id), size: ids.size };
}

/** The checkbox on a row. */
export function SelectBox({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
  return (
    <input
      type="checkbox" checked={checked} onChange={onChange} aria-label={label}
      className="size-3.5 shrink-0 rounded-[3px] border-input accent-primary focus-visible:ring-2 focus-visible:ring-ring"
    />
  );
}

/**
 * The bar above a list: a select-all box, a "Bulk actions" menu for the actions that apply to the selected rows, and how many
 * are selected. It is always there when the list has rows, so it is clear that rows can be selected together.
 */
export function BulkBar({ count, total, onSelectAll, onClear, children, noun = "selected", hidden = false, flush = false }: {
  count: number; total: number; onSelectAll: () => void; onClear: () => void; children: React.ReactNode; noun?: string;
  /** Pages with their own selection mode keep the bar away until it is on. */
  hidden?: boolean;
  /** Sits edge to edge inside a list panel instead of floating as its own rounded block. */
  flush?: boolean;
}) {
  const [open, setOpen] = useState(false);
  if (total < 1 || hidden) return null;
  const all = count === total;
  return (
    <div role="region" aria-label="Bulk actions" data-testid="bulk-bar" className={cn("relative flex flex-wrap items-center gap-3 bg-muted/70 px-4 py-2.5 text-sm", flush ? "border-b" : "rounded-lg")}>
      <input
        type="checkbox" checked={all} aria-label={all ? `Clear selection of ${total}` : `Select all ${total} ${noun}`}
        ref={(el) => { if (el) el.indeterminate = count > 0 && !all; }}
        onChange={() => (all ? onClear() : onSelectAll())}
        className="size-3.5 shrink-0 rounded-[3px] border-input accent-primary focus-visible:ring-2 focus-visible:ring-ring"
      />
      <div className="relative">
        <button
          type="button" aria-expanded={open} disabled={count === 0}
          onClick={() => setOpen((o) => !o)}
          onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }}
          className="inline-flex h-8 items-center gap-2 rounded-md border border-foreground/70 bg-card px-3 font-medium outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:border-border disabled:text-muted-foreground"
        >
          Bulk actions <ChevronDown className="size-4" aria-hidden />
        </button>
        {open && count > 0 && (
          <div
            role="group" aria-label="Bulk actions for the selected rows"
            // A form's submit button must not close the menu, or the form is removed before it submits.
            onClick={(e) => { if ((e.target as HTMLElement).closest('button:not([type="submit"])')) setOpen(false); }}
            className="absolute left-0 top-full z-20 mt-1.5 flex min-w-56 flex-col gap-2 rounded-xl border bg-card p-2 shadow-float"
          >
            {children}
          </div>
        )}
      </div>
      <span className="text-muted-foreground" aria-live="polite">{count} {noun === "selected" ? "Selected" : noun}</span>
    </div>
  );
}
