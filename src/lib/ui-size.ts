import { useSyncExternalStore } from "react";

/**
 * Display size for the signed-in app, chosen per browser (Windows display scaling and zoom differ from screen to screen, so the
 * choice belongs to the device, not the account). The root layout's init script copies the saved value onto <html data-ui-size>
 * before first paint, and globals.css maps each value to a root font size, so every rem size scales together.
 */
export const UI_SIZE_KEY = "adflo.ui-size";
export const UI_SIZE_EVENT = "adflo-ui-size-change";
export const DEFAULT_UI_SIZE = "77";
export const UI_SIZES = [
  { value: "66", label: "Smallest" },
  { value: "77", label: "Default" },
  { value: "88", label: "Large" },
  { value: "100", label: "Larger" },
  { value: "115", label: "Largest" },
] as const;

const valid = (v: string | null): v is string => !!v && UI_SIZES.some((s) => s.value === v);
const read = () => { try { const v = window.localStorage.getItem(UI_SIZE_KEY); return valid(v) ? v : DEFAULT_UI_SIZE; } catch { return DEFAULT_UI_SIZE; } };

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
  return () => { window.removeEventListener(UI_SIZE_EVENT, onChange); window.removeEventListener("storage", onChange); };
}

/** The saved display size. The default on the server, so the first paint matches. */
export function useUiSize(): string {
  return useSyncExternalStore(subscribe, read, () => DEFAULT_UI_SIZE);
}
