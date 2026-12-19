import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * The mailbox layout the record pages share: a quiet rail on the left for views and filters, and the list on the right.
 * Pages put their own search, sort and rows in the main column; the rail replaces the old row of summary cards.
 */
export function ListShell({ label, rail, children }: { label: string; rail: React.ReactNode; children: React.ReactNode }) {
  return (
    <section aria-label={label} className="flex flex-col overflow-hidden rounded-xl border bg-card md:flex-row">
      <aside className="shrink-0 space-y-4 border-b p-3 md:w-60 md:border-b-0 md:border-r">{rail}</aside>
      <div className="min-w-0 flex-1">{children}</div>
    </section>
  );
}

/** A view or filter in the rail. The count is plain text on the right; `strong` makes it bold when it asks for attention. */
export function RailItem({ label, count, icon: Icon, active, onClick, strong, href, showZero, tab }: { label: string; count?: string | number; icon?: LucideIcon; active?: boolean; onClick?: () => void; strong?: boolean; href?: string; showZero?: boolean; tab?: boolean }) {
  const cls = cn("flex w-full items-center gap-3 rounded-md px-3 text-left text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring", Icon ? "h-9" : "h-8", active ? "bg-accent font-medium text-foreground" : "text-muted-foreground hover:bg-muted");
  const body = (
    <>
      {Icon && <Icon className="size-4 shrink-0" aria-hidden />}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {count !== undefined && (showZero || count !== 0) && count !== "" && <span className={cn("text-xs tabular-nums", strong && "font-semibold text-foreground")}>{count}</span>}
    </>
  );
  if (href) return <a href={href} className={cls}>{body}</a>;
  return tab
    ? <button type="button" role="tab" aria-selected={!!active} tabIndex={active ? 0 : -1} onClick={onClick} className={cls}>{body}</button>
    : <button type="button" aria-pressed={active} onClick={onClick} className={cls}>{body}</button>;
}

/** A titled group of rail items, separated from the one above by a hairline. */
export function RailGroup({ title, children, first }: { title?: string; children: React.ReactNode; first?: boolean }) {
  return (
    <div className={cn("space-y-0.5", !first && "border-t pt-3")}>
      {title && <p className="px-3 pb-1 text-xs text-muted-foreground">{title}</p>}
      {children}
    </div>
  );
}

/** The bar above a list: search, sort and counts go in it. */
export function ListToolbar({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("flex min-h-12 flex-wrap items-center gap-2 border-b px-4 py-2", className)}>{children}</div>;
}
