import "server-only";
import { ImageResponse } from "next/og";
import { CANONICAL_ORIGIN } from "@/lib/site-url";
import { type CardSpec, SHOTS } from "./card-spec";
import { LAYOUT_COUNT, PALETTE_COUNT } from "./variety";

/** The first line of a post is its hook. It is also the headline of the image that goes with the post. */
export const hookOf = (body: string): string => body.trim().split(/\r?\n/)[0].trim();

/** Facebook's feed shows a 1200 x 630 landscape card without cropping it. */
const SIZE = { width: 1200, height: 630 };

/** The headline's size shrinks for longer hooks, so it always fits in the card. */
export const hookFontSize = (hook: string): number => (hook.length <= 40 ? 84 : hook.length <= 65 ? 72 : 60);

interface Palette { bg: string; text: string; muted: string; accent: string; soft: string; strong: string; onAccent: string }

/** Six warm, plain combinations: charcoal, cream, forest green, safety yellow, concrete grey and off-white with brick red. No gradients, no blue or purple. */
const PALETTES: Palette[] = [
  { bg: "#1d2125", text: "#ffffff", muted: "#b9bfc6", accent: "#ff7a1a", soft: "rgba(255,255,255,0.07)", strong: "rgba(255,122,26,0.16)", onAccent: "#1d2125" },
  { bg: "#f6efe2", text: "#1d2125", muted: "#6b6458", accent: "#e8590c", soft: "rgba(29,33,37,0.06)", strong: "#ffffff", onAccent: "#ffffff" },
  { bg: "#123228", text: "#f6efe2", muted: "#a9c4b8", accent: "#f2b134", soft: "rgba(255,255,255,0.08)", strong: "rgba(242,177,52,0.18)", onAccent: "#123228" },
  { bg: "#ffc83d", text: "#16181b", muted: "#4a4128", accent: "#16181b", soft: "rgba(0,0,0,0.08)", strong: "rgba(255,255,255,0.55)", onAccent: "#ffc83d" },
  { bg: "#e6e7e9", text: "#1d2125", muted: "#5b6168", accent: "#2f7d4f", soft: "rgba(29,33,37,0.06)", strong: "#ffffff", onAccent: "#ffffff" },
  { bg: "#fbfaf7", text: "#1d2125", muted: "#6a655c", accent: "#c8452c", soft: "rgba(29,33,37,0.05)", strong: "#ffffff", onAccent: "#ffffff" },
];

const shotCache = new Map<string, string>();
/** A real AdFlo screenshot as a data address, fetched once from the website's own public files. A failure throws, so the post fails rather than going out wrong. */
async function shotData(key: string): Promise<string> {
  const hit = shotCache.get(key);
  if (hit) return hit;
  const res = await fetch(`${CANONICAL_ORIGIN}${SHOTS[key]}`, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`screenshot ${key}: ${res.status}`);
  const uri = `data:image/png;base64,${Buffer.from(await res.arrayBuffer()).toString("base64")}`;
  shotCache.set(key, uri);
  return uri;
}

/**
 * A branded image card for one post. `spec` says what it carries: a headline alone (H), a numbered list (L), two panels (S) or a real
 * screenshot (P). `variant` (0 to 23) picks one of 6 palettes x 4 layouts, so consecutive posts do not look alike. Returns PNG bytes.
 */
export async function renderCard(hook: string, variant = 0, spec: CardSpec = { kind: "H" }): Promise<Uint8Array> {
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

  const mark = (
    <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
      <div style={{ display: "flex", width: 12, height: 40, background: pal.accent, borderRadius: 6 }} />
      <div style={{ display: "flex", fontSize: 36, fontWeight: 700, letterSpacing: -1 }}>AdFlo</div>
    </div>
  );
  const small = (fontSize: number) => ({ display: "flex", fontSize, fontWeight: 700, lineHeight: 1.14, letterSpacing: -1.5 }) as const;

  let tree;
  if (spec.kind === "L") {
    tree = (
      <div style={{ ...base, flexDirection: "row", padding: "60px 70px", gap: 60 }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: 430 }}>
          {mark}
          <div style={small(hook.length <= 44 ? 58 : 48)}>{hook}</div>
          <div style={{ display: "flex", fontSize: 26, color: pal.muted }}>adflo.pro</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", gap: 18, flex: 1 }}>
          {spec.items.map((item, i) => (
            <div key={i} style={{ display: "flex", alignItems: "center", gap: 22, padding: "16px 24px", borderRadius: 18, background: pal.soft }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 52, height: 52, borderRadius: 26, background: pal.accent, color: pal.onAccent, fontSize: 30, fontWeight: 700 }}>{i + 1}</div>
              <div style={{ display: "flex", fontSize: 32, lineHeight: 1.15, flex: 1 }}>{item}</div>
            </div>
          ))}
        </div>
      </div>
    );
  } else if (spec.kind === "S") {
    const col = (p: { title: string; lines: string[] }, strong: boolean) => (
      <div style={{ display: "flex", flexDirection: "column", flex: 1, gap: 16, padding: "30px 34px", borderRadius: 22, background: strong ? pal.strong : pal.soft, border: strong ? `4px solid ${pal.accent}` : "4px solid transparent" }}>
        <div style={{ display: "flex", fontSize: 38, fontWeight: 700, letterSpacing: -1 }}>{p.title}</div>
        {p.lines.map((l, i) => (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 29, lineHeight: 1.15, color: strong ? pal.text : pal.muted }}>
            <div style={{ display: "flex", width: 14, height: 14, borderRadius: 7, background: strong ? pal.accent : pal.muted }} />
            <div style={{ display: "flex", flex: 1 }}>{l}</div>
          </div>
        ))}
      </div>
    );
    tree = (
      <div style={{ ...base, flexDirection: "column", justifyContent: "space-between", padding: "52px 70px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ ...small(hook.length <= 50 ? 52 : 44), maxWidth: 800 }}>{hook}</div>
          {mark}
        </div>
        <div style={{ display: "flex", gap: 30 }}>{col(spec.left, false)}{col(spec.right, true)}</div>
      </div>
    );
  } else if (spec.kind === "P") {
    const src = await shotData(spec.shot);
    tree = (
      <div style={{ ...base, flexDirection: "row", alignItems: "center", padding: "0 70px", gap: 44 }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: 380, height: 480 }}>
          {mark}
          <div style={small(hook.length <= 44 ? 56 : 46)}>{hook}</div>
          <div style={{ display: "flex", fontSize: 26, color: pal.muted }}>adflo.pro</div>
        </div>
        <div style={{ display: "flex", width: 640, height: 400, borderRadius: 22, overflow: "hidden", boxShadow: "0 24px 60px rgba(0,0,0,0.35)", border: `4px solid ${pal.accent}` }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} width={640} height={400} alt="" style={{ objectFit: "cover", objectPosition: "left top" }} />
        </div>
      </div>
    );
  } else if (layout === 1) {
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
        <div style={{ display: "flex", position: "absolute", right: -140, top: -170, width: 640, height: 640, borderRadius: 320, background: `${pal.accent}26` }} />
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
