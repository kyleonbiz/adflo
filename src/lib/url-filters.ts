"use client";
import { useEffect } from "react";

/** One value from the address bar, or the fallback when it is missing or not one of `allowed`. Safe to call on the server (returns the fallback). */
export function readParam<T extends string>(key: string, fallback: T, allowed?: readonly string[]): T {
  if (typeof window === "undefined") return fallback;
  const v = new URLSearchParams(window.location.search).get(key);
  if (v === null || v === "") return fallback;
  if (allowed && !allowed.includes(v)) return fallback;
  return v as T;
}

const normalSearch = (search: string) => new URLSearchParams(search).toString();

/** The query string the open page already shows: what it opened with, or what its own filters last wrote. */
let shown = "";
/**
 * Addresses the page wrote a moment ago. While someone types, the router can briefly put back the address from a keystroke or two
 * earlier before it catches up; that is an echo of our own writing, not a link.
 */
let written: { qs: string; at: number }[] = [];
const ECHO_MS = 1500;
/** Filters are written once typing pauses, not on every key. */
const SETTLE_MS = 150;

/**
 * Rewrites the query string without a navigation. The router is told about it (state is null, see the Next docs on
 * `window.history.replaceState`), so a later link back to the plain address counts as a change instead of doing nothing.
 */
export function replaceSearch(search: string): void {
  const qs = normalSearch(search);
  if (qs === normalSearch(window.location.search)) return;
  shown = qs;
  written = [...written.filter((w) => Date.now() - w.at < ECHO_MS), { qs, at: Date.now() }];
  window.history.replaceState(null, "", `${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash}`);
}

/**
 * `replaceSearch` once the filters have stopped changing. `search` is worked out at that moment. Returns the effect clean-up.
 * Following a link drops the write: the router gives up a navigation in progress when the address is rewritten under it.
 */
export function replaceSearchSoon(search: () => string): () => void {
  const stop = () => {
    clearTimeout(timer);
    document.removeEventListener("click", onClick, true);
  };
  const onClick = (e: MouseEvent) => { if (e.target instanceof Element && e.target.closest("a[href]")) stop(); };
  const timer = setTimeout(() => { stop(); replaceSearch(search()); }, SETTLE_MS);
  document.addEventListener("click", onClick, true);
  return stop;
}

/** Records that the page now shows the address bar as it is, and says whether that is news (a link changed it, not the page). */
export function catchUpWithAddress(): boolean {
  const now = normalSearch(window.location.search);
  if (now === shown) return false;
  if (written.some((w) => w.qs === now && Date.now() - w.at < ECHO_MS)) {
    // Usually the router catches up by itself. If it settles on the old address instead, write the right one again.
    const want = shown;
    setTimeout(() => { if (shown === want && normalSearch(window.location.search) === now) replaceSearch(want); }, SETTLE_MS * 2);
    return false;
  }
  shown = now;
  written = [];
  return true;
}

/** Keeps filter values in the address bar (replacing the history entry), leaving out any that match their default, so a filtered list can be bookmarked or shared. Other parameters are kept. */
export function useUrlFilters(values: Record<string, string>, defaults: Record<string, string>): void {
  const signature = JSON.stringify(values);
  useEffect(() => replaceSearchSoon(() => {
    const p = new URLSearchParams(window.location.search);
    for (const [k, v] of Object.entries(values)) {
      if (v === (defaults[k] ?? "") || v.trim() === "") p.delete(k);
      else p.set(k, v.trim());
    }
    return p.toString();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [signature]);
}
