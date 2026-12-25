import { useSyncExternalStore } from "react";

/**
 * Display size for the signed-in app, chosen per browser (Windows display scaling and zoom differ from screen to screen, so the
 * choice belongs to the device, not the account). The root layout's init script copies the saved value onto <html data-ui-size>
 * before first paint, and globals.css maps each value to a root font size, so every rem size scales together.
 */
export const UI_SIZE_KEY = "adflo.ui-size";
export const UI_SIZE_EVENT = "adflo-ui-size-change";
export const DEFAULT_UI_SIZE = "77";
/** Phones start larger. The same condition is in globals.css, which applies it before first paint. */
export const PHONE_UI_SIZE = "100";
const PHONE = "(max-width: 639px), (pointer: coarse) and (max-height: 500px)";
/** Large monitors also start at the full size. The same condition is in globals.css. */
const WIDE = "(min-width: 1600px)";
export const UI_SIZES = [
  { value: "66", label: "Smallest" },
  { value: "77", label: "Small" },
  { value: "88", label: "Medium" },
  { value: "100", label: "Large" },
  { value: "115", label: "Largest" },
] as const;

const valid = (v: string | null): v is string => !!v && UI_SIZES.some((s) => s.value === v);
const startSize = () => (window.matchMedia?.(PHONE).matches || window.matchMedia?.(WIDE).matches ? PHONE_UI_SIZE : DEFAULT_UI_SIZE);
const read = () => { try { const v = window.localStorage.getItem(UI_SIZE_KEY); return valid(v) ? v : startSize(); } catch { return startSize(); } };

export function saveUiSize(value: string): void {
  if (!valid(value)) return;
  document.documentElement.setAttribute("data-ui-size", value);
  try {
    window.localStorage.setItem(UI_SIZE_KEY, value);
    window.dispatchEvent(new Event(UI_SIZE_EVENT));
  } catch { /* storage unavailable: the size lasts until the page is closed */ }
}

function subscribe(onChange: () => void) {
  window.addEventListener(UI_SIZE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  const phone = window.matchMedia?.(PHONE);
  const wide = window.matchMedia?.(WIDE);
  phone?.addEventListener("change", onChange);
  wide?.addEventListener("change", onChange);
  return () => { window.removeEventListener(UI_SIZE_EVENT, onChange); window.removeEventListener("storage", onChange); phone?.removeEventListener("change", onChange); wide?.removeEventListener("change", onChange); };
}

/** The display size in use: the saved one, or this screen's starting size. The desktop default on the server, so the first paint matches. */
export function useUiSize(): string {
  return useSyncExternalStore(subscribe, read, () => DEFAULT_UI_SIZE);
}
