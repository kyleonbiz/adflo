// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import { UI_SIZE_KEY, useUiSize } from "@/lib/ui-size";

const screen = (phone: boolean) => vi.stubGlobal("matchMedia", (media: string) => ({ media, matches: phone, addEventListener() {}, removeEventListener() {} }));
afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); });

describe("display size", () => {
  it("starts at full size on a phone and at the smaller size elsewhere", () => {
    screen(true);
    expect(renderHook(() => useUiSize()).result.current).toBe("100");
    screen(false);
    expect(renderHook(() => useUiSize()).result.current).toBe("77");
  });
  it("starts at full size on a large monitor, and keeps a smaller pick there", () => {
    vi.stubGlobal("matchMedia", (media: string) => ({ media, matches: media.includes("min-width: 1600px"), addEventListener() {}, removeEventListener() {} }));
    expect(renderHook(() => useUiSize()).result.current).toBe("100");
    localStorage.setItem(UI_SIZE_KEY, "77");
    expect(renderHook(() => useUiSize()).result.current).toBe("77");
  });
  it("keeps a size someone picked, on a phone too", () => {
    localStorage.setItem(UI_SIZE_KEY, "88");
    screen(true);
    expect(renderHook(() => useUiSize()).result.current).toBe("88");
  });
  it("uses the same large-monitor rule in the picker and the stylesheet", () => {
    const rule = /const WIDE = "(.+)";/.exec(readFileSync("src/lib/ui-size.ts", "utf8"))![1];
    expect(readFileSync("src/app/globals.css", "utf8")).toContain(`@media ${rule} {`);
  });
  it("uses the same phone rule in the picker and the stylesheet", () => {
    const rule = /const PHONE = "(.+)";/.exec(readFileSync("src/lib/ui-size.ts", "utf8"))![1];
    expect(readFileSync("src/app/globals.css", "utf8")).toContain(`@media ${rule} {`);
  });
});
