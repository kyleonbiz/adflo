/** What keeps the Page from looking automated: cards that differ in look. Pure, so it is tested. */

/** A small stable hash of a text (FNV-1a), for choosing among looks. */
export function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export const PALETTE_COUNT = 6;
export const LAYOUT_COUNT = 4;
export const VARIANT_COUNT = PALETTE_COUNT * LAYOUT_COUNT;
/** A look is not reused until this many posts later. */
export const VARIANT_WINDOW = 10;

/**
 * The look (palette and layout) of each post, given the hooks of all posts in the order they were published, oldest first.
 * Each hook picks a start from its own text, then moves on until it finds a look not used in the last VARIANT_WINDOW posts.
 */
export function assignVariants(hooks: readonly string[]): number[] {
  const out: number[] = [];
  for (const hook of hooks) {
    const recent = new Set(out.slice(-VARIANT_WINDOW));
    let v = hash(hook) % VARIANT_COUNT;
    while (recent.has(v)) v = (v + 1) % VARIANT_COUNT;
    out.push(v);
  }
  return out;
}
