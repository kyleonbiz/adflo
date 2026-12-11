import { useMemo, useSyncExternalStore } from "react";
import { remoteActive } from "@/lib/records/remote";
import { clearRecords, readRaw, writeRecords } from "@/lib/records/storage";
import { SAMPLE_SETS, type SampleRecords, type SampleSetId } from "./data";

const KEY = "adflo.sample-set.v1";
const EVENT = "adflo-sample-change";
/** Set when someone clears the sample data, so the preview stays blank for them from then on. */
const OPT_OUT = "adflo.sample-opt-out.v1";
/** The services a sample set fills (the others, like to-dos and settings, are never sample data). */
const KINDS: (keyof SampleRecords)[] = ["invoices", "licenses", "vendors", "contacts", "projects", "equipment", "people"];

const read = () => { try { return window.localStorage.getItem(KEY) ?? ""; } catch { return ""; } };
function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => { window.removeEventListener(EVENT, onChange); window.removeEventListener("storage", onChange); };
}

/** Which sample set is loaded, or null. Sample data is only ever loaded by pressing a button, never mixed into real records silently. */
export function useLoadedSample(): SampleSetId | null {
  const raw = useSyncExternalStore(subscribe, read, () => "");
  return useMemo(() => (SAMPLE_SETS.some((s) => s.id === raw) ? (raw as SampleSetId) : null), [raw]);
}

/** The loaded sample set's id without a React hook, for code outside components. */
export function loadedSampleId(): SampleSetId | null {
  const raw = read();
  return SAMPLE_SETS.some((s) => s.id === raw) ? (raw as SampleSetId) : null;
}

/** Replaces every service's records with the chosen sample set. */
export function loadSample(id: SampleSetId, today: string): void {
  const set = SAMPLE_SETS.find((s) => s.id === id);
  if (!set || remoteActive()) return; // never put sample records into a real workspace
  const data: SampleRecords = set.build(today);
  for (const kind of KINDS) writeRecords<unknown>(kind, data[kind]);
  try { window.localStorage.setItem(KEY, id); } catch { /* the marker is a convenience */ }
  window.dispatchEvent(new Event(EVENT));
}

/**
 * The browser-only preview opens with the contractor sample so a first-time visitor sees a working business, not empty screens.
 * Only a browser that has never saved anything and never cleared the sample gets it, so a visitor's own records are never replaced
 * and clearing the sample sticks. Safe to call as often as you like.
 */
export function autoLoadSample(today: string): void {
  if (typeof window === "undefined" || remoteActive()) return;
  try { if (window.localStorage.getItem(KEY) || window.localStorage.getItem(OPT_OUT)) return; } catch { return; }
  if (KINDS.some((k) => readRaw(k))) return; // something is already saved, even a list emptied on purpose
  loadSample("contractor", today);
}

/** Empties every service and forgets the sample marker: back to the blank start. */
export function clearAllRecords(): void {
  if (remoteActive()) return;
  for (const kind of KINDS) clearRecords(kind);
  try { window.localStorage.removeItem(KEY); window.localStorage.setItem(OPT_OUT, "1"); } catch { /* nothing to forget */ }
  window.dispatchEvent(new Event(EVENT));
}
