/** The screenshots a post can go out with. They are the real, sample-data screens already on the website; nothing is mocked up or drawn. */
export const SHOTS: Record<string, string> = {
  "dashboard": "/screenshots/dashboard.png",
  "licenses": "/screenshots/licenses.png",
  "equipment": "/screenshots/equipment.png",
  "invoices": "/screenshots/invoices.png",
  "search": "/screenshots/search.png",
  "routines": "/screenshots/routines.png",
  "reporting": "/screenshots/hero-reporting.png",
  "addy": "/screenshots/hero-addy.png",
  "pm-dashboard": "/screenshots/pm-dashboard.png",
  "pm-licenses": "/screenshots/pm-licenses.png",
  "pm-equipment": "/screenshots/pm-equipment.png",
  "pm-invoices": "/screenshots/pm-invoices.png",
  "pm-routines": "/screenshots/pm-routines.png",
  "pm-search": "/screenshots/pm-search.png",
  "pm-reporting": "/screenshots/hero-pm-reporting.png",
  "pm-addy": "/screenshots/hero-pm-addy.png",
};

/** What is stored with a post to say which picture it goes out with. */
export interface CardSpec { shot: string }

/** A screenshot is not used again until this many posts later. */
export const SHOT_WINDOW = 8;

/** Checks the screenshot the model chose. A string says what is wrong; otherwise the choice. */
export function parseShot(raw: unknown): CardSpec | string {
  const shot = (raw as { shot?: unknown } | null)?.shot;
  return typeof shot === "string" && shot in SHOTS ? { shot } : `needs a screenshot picked from: ${Object.keys(SHOTS).join(", ")}`;
}

/**
 * The screenshot a post will use: the one asked for, unless it was used in the last SHOT_WINDOW posts, in which case the screenshot of the same
 * edition (property manager or not) that was used longest ago, or never. `recent` is the shots of earlier posts, oldest first.
 */
export function chooseShot(wanted: string, recent: readonly string[]): string {
  const window = recent.slice(-SHOT_WINDOW);
  if (!window.includes(wanted)) return wanted;
  const pm = wanted.startsWith("pm-");
  const pool = Object.keys(SHOTS).filter((k) => k.startsWith("pm-") === pm && !window.includes(k));
  const last = new Map<string, number>();
  recent.forEach((k, i) => last.set(k, i));
  const free = (pool.length ? pool : Object.keys(SHOTS).filter((k) => !window.includes(k)));
  return [...free].sort((a, b) => (last.get(a) ?? -1) - (last.get(b) ?? -1))[0] ?? wanted;
}
