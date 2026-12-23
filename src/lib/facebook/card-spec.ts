/** The screenshots a post can go out with. They are the real, sample-data screens of the real app, captured at 1080x1350 (phone layout) so the text stays readable in the feed (scripts/capture-screenshots.js, SOCIAL=1); nothing is mocked up or drawn. */
export const SHOTS: Record<string, string> = {
  "dashboard": "/screenshots/social/dashboard.png",
  "licenses": "/screenshots/social/licenses.png",
  "equipment": "/screenshots/social/equipment.png",
  "invoices": "/screenshots/social/invoices.png",
  "search": "/screenshots/social/search.png",
  "routines": "/screenshots/social/routines.png",
  "reporting": "/screenshots/social/hero-reporting.png",
  "addy": "/screenshots/social/hero-addy.png",
  "pm-dashboard": "/screenshots/social/pm-dashboard.png",
  "pm-licenses": "/screenshots/social/pm-licenses.png",
  "pm-equipment": "/screenshots/social/pm-equipment.png",
  "pm-invoices": "/screenshots/social/pm-invoices.png",
  "pm-routines": "/screenshots/social/pm-routines.png",
  "pm-search": "/screenshots/social/pm-search.png",
  "pm-reporting": "/screenshots/social/hero-pm-reporting.png",
  "pm-addy": "/screenshots/social/hero-pm-addy.png",
};

/** Pictures made for one post by hand (the introduction and the January 15 launch). They are shown and published like any other, but the drafter never picks them for a calendar post. */
export const HAND_MADE: Record<string, string> = { intro: "/screenshots/social/intro.png", launch: "/screenshots/social/launch.png" };

/** Where a post's picture file is, whether it is a screenshot or a hand-made picture. */
export const pictureUrl = (key: string | undefined): string | null => (key ? SHOTS[key] ?? HAND_MADE[key] ?? null : null);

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
