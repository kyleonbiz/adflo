/** A small stable hash, for choosing among options by date. */

/** A small stable hash of a text (FNV-1a), for choosing among looks. */
export function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
