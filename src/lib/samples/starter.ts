import { SAMPLE_SETS, type SampleSetId } from "./data";

/** What kind of business a new trial belongs to. It only decides which example records the workspace starts with. */
export const TRIAL_KINDS = [
  { value: "contractor", label: "Contractor or trades business" },
  { value: "property", label: "Property manager" },
] as const;
export type TrialKind = (typeof TRIAL_KINDS)[number]["value"];

/** An unknown or missing answer is a contractor, the audience AdFlo opens with. */
export const parseTrialKind = (raw: unknown): TrialKind => (TRIAL_KINDS.some((k) => k.value === raw) ? (raw as TrialKind) : "contractor");

/**
 * The few example records a new trial opens with: three licenses and two vendors from the matching sample set. Kept at five records
 * on purpose: the mid-trial email treats exactly five records as "nothing of your own added yet" (`summarizeTrial`).
 */
export function starterRecords(kind: TrialKind, today: string): { licenses: { id: string }[]; vendors: { id: string }[] } | null {
  const sample = SAMPLE_SETS.find((s) => s.id === (kind satisfies SampleSetId))?.build(today);
  return sample ? { licenses: sample.licenses.slice(0, 3), vendors: sample.vendors.slice(0, 2) } : null;
}
