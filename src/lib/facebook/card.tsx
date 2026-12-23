import "server-only";
import { ImageResponse } from "next/og";

/** The first line of a post is its hook. It is also the headline of the image that goes with the post. */
export const hookOf = (body: string): string => body.trim().split(/\r?\n/)[0].trim();

/** Facebook's feed shows a 1200 x 630 landscape card without cropping it. */
const SIZE = { width: 1200, height: 630 };

/** The headline's size shrinks for longer hooks, so it always fits in the card. */
export const hookFontSize = (hook: string): number => (hook.length <= 40 ? 84 : hook.length <= 65 ? 72 : 60);

/** A branded image card for one post: AdFlo's navy and blue with the hook as the headline. Returns PNG bytes. */
export async function renderCard(hook: string): Promise<Uint8Array> {
  const res = new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "70px 80px", color: "white", background: "linear-gradient(135deg, #080d20 0%, #134aa6 130%)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div style={{ display: "flex", width: 14, height: 56, background: "#31a8ff", borderRadius: 7 }} />
          <div style={{ display: "flex", fontSize: 44, fontWeight: 700, letterSpacing: -1 }}>AdFlo</div>
        </div>
        <div style={{ display: "flex", fontSize: hookFontSize(hook), fontWeight: 700, lineHeight: 1.12, letterSpacing: -2, maxWidth: 1000 }}>{hook}</div>
        <div style={{ display: "flex", fontSize: 30, color: "#9fd4ff" }}>The Administrative Operations Platform · adflo.pro</div>
      </div>
    ),
    SIZE,
  );
  return new Uint8Array(await res.arrayBuffer());
}
