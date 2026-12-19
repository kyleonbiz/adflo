import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Only the statuses that mean something get a dot next to the label: amber for waiting, red for late, green for good.
 * Totals and info stay plain, so the colour is there when it tells you something.
 */
const DOT: Record<string, string> = {
  "text-amber-600": "bg-amber-500",
  "text-red-600": "bg-red-500",
  "text-emerald-600": "bg-emerald-500",
};

/** A headline number in the dashboard's card style. Give it an `href` to link to where the detail lives, or an `onClick` to act on the page (e.g. set a filter). */
export function SummaryTile({ label, value, tone, href, onClick, pressed }: { icon?: LucideIcon; label: string; value: string | number; tone: string; href?: string; onClick?: () => void; pressed?: boolean }) {
  const dot = DOT[tone];
  const body = (
    <div className="flex h-full min-h-20 min-w-0 flex-col-reverse justify-end gap-1">
      {/* The label comes first in the markup (so it leads the accessible name) and is shown under the number. */}
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        {dot && <span className={cn("size-2 shrink-0 rounded-full", dot)} aria-hidden />}
        {label}
      </p>
      <p className="break-words text-2xl font-semibold tabular-nums sm:text-3xl">{value}</p>
    </div>
  );
  const box = "block rounded-2xl border bg-card p-5 shadow-panel";
  const interactive = cn(box, "w-full text-left outline-none transition-colors hover:border-primary/40 focus-visible:ring-2 focus-visible:ring-ring", pressed && "ring-2 ring-primary");
  if (onClick) return <button type="button" onClick={onClick} aria-pressed={pressed} className={interactive}>{body}</button>;
  if (!href) return <div className={box}>{body}</div>;
  return <Link href={href} className={cn(box, "outline-none transition-colors hover:border-primary/40 focus-visible:ring-2 focus-visible:ring-ring")}>{body}</Link>;
}
