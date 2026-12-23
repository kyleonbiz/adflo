import "server-only";
import { ImageResponse } from "next/og";
import { LAYOUT_COUNT, PALETTE_COUNT } from "./variety";

/** The first line of a post is its hook. It is also the headline of the image that goes with the post. */
export const hookOf = (body: string): string => body.trim().split(/\r?\n/)[0].trim();

/** Facebook's feed shows a 1200 x 630 landscape card without cropping it. */
const SIZE = { width: 1200, height: 630 };

/** The headline's size shrinks for longer hooks, so it always fits in the card. */
export const hookFontSize = (hook: string): number => (hook.length <= 40 ? 84 : hook.length <= 65 ? 72 : 60);

interface Palette { bg: string; text: string; muted: string; accent: string; soft: string }

/** AdFlo's own colors, in six combinations: dark and light, blue and violet. */
const PALETTES: Palette[] = [
  { bg: "linear-gradient(135deg, #080d20 0%, #134aa6 130%)", text: "#ffffff", muted: "#9fd4ff", accent: "#31a8ff", soft: "rgba(49,168,255,0.14)" },
  { bg: "linear-gradient(160deg, #f4f8ff 0%, #dbe9ff 100%)", text: "#080d20", muted: "#33508a", accent: "#287cff", soft: "rgba(40,124,255,0.12)" },
  { bg: "linear-gradient(135deg, #1b1147 0%, #5a2fb5 120%)", text: "#ffffff", muted: "#d7c4ff", accent: "#9654f4", soft: "rgba(150,84,244,0.22)" },
  { bg: "#287cff", text: "#ffffff", muted: "#dcebff", accent: "#080d20", soft: "rgba(255,255,255,0.12)" },
  { bg: "linear-gradient(135deg, #05091a 0%, #080d20 60%, #1b66e0 160%)", text: "#ffffff", muted: "#7fb8ff", accent: "#31a8ff", soft: "rgba(40,124,255,0.18)" },
  { bg: "linear-gradient(135deg, #ffffff 0%, #eef2fb 100%)", text: "#134aa6", muted: "#4a5e8c", accent: "#9654f4", soft: "rgba(19,74,166,0.08)" },
];

/** A branded image card for one post. `variant` (0 to 23) picks one of 6 palettes x 4 layouts, so consecutive posts do not look alike. Returns PNG bytes. */
export async function renderCard(hook: string, variant = 0): Promise<Uint8Array> {
  const pal = PALETTES[variant % PALETTE_COUNT];
  const layout = Math.floor(variant / PALETTE_COUNT) % LAYOUT_COUNT;
  const size = hookFontSize(hook);
  const brand = (
    <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
      <div style={{ display: "flex", width: 14, height: 52, background: pal.accent, borderRadius: 7 }} />
      <div style={{ display: "flex", fontSize: 44, fontWeight: 700, letterSpacing: -1 }}>AdFlo</div>
    </div>
  );
  const foot = <div style={{ display: "flex", fontSize: 30, color: pal.muted }}>The Administrative Operations Platform · adflo.pro</div>;
  const base = { width: "100%", height: "100%", display: "flex", color: pal.text, background: pal.bg } as const;
  const headline = (extra: object = {}) => <div style={{ display: "flex", fontSize: size, fontWeight: 700, lineHeight: 1.12, letterSpacing: -2, ...extra }}>{hook}</div>;

  let tree;
  if (layout === 1) {
    // Centered, with a short bar under the brand.
    tree = (
      <div style={{ ...base, flexDirection: "column", alignItems: "center", justifyContent: "space-between", padding: "64px 90px", textAlign: "center" }}>
        {brand}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 36 }}>
          <div style={{ display: "flex", width: 120, height: 8, background: pal.accent, borderRadius: 4 }} />
          {headline({ justifyContent: "center", maxWidth: 960 })}
        </div>
        {foot}
      </div>
    );
  } else if (layout === 2) {
    // A large soft circle behind the corner, headline low and to the left.
    tree = (
      <div style={{ ...base, position: "relative", flexDirection: "column", justifyContent: "space-between", padding: "70px 80px" }}>
        <div style={{ display: "flex", position: "absolute", right: -140, top: -170, width: 640, height: 640, borderRadius: 320, background: pal.soft }} />
        <div style={{ display: "flex", position: "absolute", right: 110, top: 150, width: 180, height: 180, borderRadius: 90, background: pal.accent, opacity: 0.9 }} />
        {brand}
        {headline({ maxWidth: 860 })}
        {foot}
      </div>
    );
  } else if (layout === 3) {
    // A wide band down the left edge.
    tree = (
      <div style={{ ...base, flexDirection: "row" }}>
        <div style={{ display: "flex", width: 56, height: "100%", background: pal.accent }} />
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "70px 80px", flex: 1 }}>
          <div style={{ display: "flex", fontSize: 40, fontWeight: 700, color: pal.muted }}>AdFlo</div>
          {headline({ maxWidth: 940 })}
          {foot}
        </div>
      </div>
    );
  } else {
    tree = (
      <div style={{ ...base, flexDirection: "column", justifyContent: "space-between", padding: "70px 80px" }}>
        {brand}
        {headline({ maxWidth: 1000 })}
        {foot}
      </div>
    );
  }
  const res = new ImageResponse(tree, SIZE);
  return new Uint8Array(await res.arrayBuffer());
}
