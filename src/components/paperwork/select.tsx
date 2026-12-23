import type { SelectHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

/** The browser's own picker: these screens have many of them, and on a phone it is the easiest to use. */
export function NativeSelect({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cn("h-9 w-full rounded-lg border border-input bg-card px-2 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30", className)} {...props} />;
}

export const textareaClass = "flex w-full rounded-lg border border-input bg-card px-3 py-2 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30";
