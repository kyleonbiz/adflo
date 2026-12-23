import type { CardKind } from "./calendar";

/** The screenshots a demo post can show. They are the real, sample-data screens already on the website; nothing is mocked up. */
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

export interface Panel { title: string; lines: string[] }
/** What goes on a post's picture besides its headline. The headline is always the first line of the post, so it is not stored. */
export type CardSpec =
  | { kind: "H" }
  | { kind: "L"; items: string[] }
  | { kind: "S"; left: Panel; right: Panel }
  | { kind: "P"; shot: string };

const short = (v: unknown, max: number): v is string => typeof v === "string" && v.trim().length > 0 && v.trim().length <= max;
const panel = (p: unknown): Panel | null => {
  const x = p as Partial<Panel> | null;
  if (!x || !short(x.title, 26) || !Array.isArray(x.lines) || x.lines.length < 2 || x.lines.length > 4 || !x.lines.every((l) => short(l, 36))) return null;
  return { title: x.title.trim(), lines: x.lines.map((l) => (l as string).trim()) };
};

/** Checks what the model returned for a picture. A string says what is wrong; otherwise the cleaned spec. */
export function parseCard(kind: CardKind, raw: unknown): CardSpec | string {
  const r = (raw ?? {}) as Record<string, unknown>;
  if (kind === "H") return { kind };
  if (kind === "L") {
    const items = r.items;
    if (!Array.isArray(items) || items.length < 3 || items.length > 5 || !items.every((i) => short(i, 40))) return "needs 3 to 5 list items of at most 40 characters for the picture";
    return { kind, items: items.map((i) => (i as string).trim()) };
  }
  if (kind === "S") {
    const left = panel(r.left), right = panel(r.right);
    return left && right ? { kind, left, right } : "needs two panels for the picture, each with a title of at most 26 characters and 2 to 4 lines of at most 36";
  }
  return typeof r.shot === "string" && r.shot in SHOTS ? { kind, shot: r.shot } : `needs a screenshot picked from: ${Object.keys(SHOTS).join(", ")}`;
}
