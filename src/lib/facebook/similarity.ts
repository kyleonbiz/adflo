/** Words of a post, lower-case, without the link and punctuation, for comparing two posts. */
const words = (text: string): string[] => text.toLowerCase().replace(/https?:\/\/\S+/g, " ").replace(/[^a-z0-9\s']/g, " ").split(/\s+/).filter(Boolean);

const shingles = (text: string, n = 3): Set<string> => {
  const w = words(text);
  const out = new Set<string>();
  for (let i = 0; i + n <= w.length; i++) out.add(w.slice(i, i + n).join(" "));
  return out;
};

/** 0 (nothing in common) to 1 (the same): the share of three-word runs that two texts have in common. */
export function similarity(a: string, b: string): number {
  const x = shingles(a), y = shingles(b);
  if (!x.size || !y.size) return 0;
  let both = 0;
  for (const s of x) if (y.has(s)) both++;
  return both / (x.size + y.size - both);
}

const firstLine = (t: string) => t.trim().split(/\r?\n/)[0];

/** Words in the first line of each, as a share of the shorter one: catches a reworded opening. */
function hookOverlap(a: string, b: string): number {
  const x = new Set(words(firstLine(a))), y = new Set(words(firstLine(b)));
  if (!x.size || !y.size) return 0;
  let both = 0;
  for (const w of x) if (y.has(w)) both++;
  return both / Math.min(x.size, y.size);
}

/** Why a new post is too close to one already used, or null when it is fresh. */
export function duplicateOf(body: string, past: readonly string[]): string | null {
  for (const old of past) {
    if (similarity(body, old) >= 0.2) return "repeats wording from an earlier post";
    if (hookOverlap(body, old) >= 0.7 && words(firstLine(body)).length >= 4) return "has almost the same opening line as an earlier post";
  }
  return null;
}
