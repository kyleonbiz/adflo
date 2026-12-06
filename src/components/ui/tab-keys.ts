import type { KeyboardEvent } from "react";

/**
 * Keyboard support for a row of `role="tab"` buttons (WAI-ARIA tabs pattern): Left and Right move between tabs
 * (wrapping), Home and End jump to the first and last. `select` receives the index of the tab to activate; focus
 * follows the selection. Pair it with `tabIndex={selected ? 0 : -1}` so Tab leaves the row after the selected tab.
 */
export function onTabKeyDown(e: KeyboardEvent<HTMLElement>, select: (index: number) => void) {
  const tabs = Array.from(e.currentTarget.parentElement?.querySelectorAll<HTMLElement>('[role="tab"]') ?? []);
  const count = tabs.length;
  const current = tabs.indexOf(e.currentTarget);
  if (count === 0 || current < 0) return;
  let next: number | null = null;
  if (e.key === "ArrowRight") next = (current + 1) % count;
  else if (e.key === "ArrowLeft") next = (current - 1 + count) % count;
  else if (e.key === "Home") next = 0;
  else if (e.key === "End") next = count - 1;
  if (next === null) return;
  e.preventDefault();
  select(next);
  tabs[next]?.focus();
}
