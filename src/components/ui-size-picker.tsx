"use client";

import { UI_SIZES, saveUiSize, useUiSize } from "@/lib/ui-size";
import { cn } from "@/lib/utils";

/** Display size choice for the account menu. Saved in this browser and applied at once. */
export function UiSizePicker() {
  const size = useUiSize();
  return (
    <div className="px-2 py-1.5" role="group" aria-label="Display size">
      <p className="mb-1.5 text-xs text-muted-foreground">Display size</p>
      <div className="grid grid-cols-5 gap-1">
        {UI_SIZES.map((s, i) => (
          <button
            key={s.value}
            type="button"
            onClick={() => saveUiSize(s.value)}
            aria-pressed={size === s.value}
            title={s.label}
            aria-label={s.label}
            className={cn(
              "grid h-8 place-items-center rounded-md border font-medium leading-none outline-none focus-visible:ring-2 focus-visible:ring-ring",
              size === s.value ? "border-primary bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted",
            )}
            style={{ fontSize: `${0.7 + i * 0.12}rem` }}
          >
            A
          </button>
        ))}
      </div>
    </div>
  );
}
