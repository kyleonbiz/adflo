import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import guide from "@/lib/help/guide.json";

const ROOT = process.cwd();
const guides = guide.guides;
const sectionIds = new Set(guide.sections.map((s) => s.id));

describe("setup guide content", () => {
  it("every guide has a unique id, a section and a link inside the app or the sign-up page", () => {
    const ids = guides.map((g) => g.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const g of guides) {
      expect(sectionIds.has(g.section), g.id).toBe(true);
      expect(g.href.startsWith("/"), g.id).toBe(true);
    }
  });

  it("every guide has a short numbered list of steps and at least two video scenes", () => {
    for (const g of guides) {
      expect(g.steps.length, `${g.id} steps`).toBeGreaterThanOrEqual(3);
      expect(g.steps.length, `${g.id} steps`).toBeLessThanOrEqual(5);
      expect(g.scenes.length, `${g.id} scenes`).toBeGreaterThanOrEqual(2);
    }
  });

  it("every guide says what it is, why it helps and gives one tip", () => {
    for (const g of guides) {
      expect(g.summary.length, `${g.id} summary`).toBeGreaterThan(0);
      expect(g.why.length, `${g.id} why`).toBeGreaterThan(0);
      expect(g.tip.length, `${g.id} tip`).toBeGreaterThan(0);
    }
  });

  it("is written simply: short sentences and steps a beginner can follow", () => {
    const words = (t: string) => t.replace(/\*\*/g, "").split(/\s+/).filter(Boolean).length;
    for (const g of guides) {
      for (const text of [g.summary, g.why, g.tip, ...g.steps]) {
        expect(words(text), `${g.id}: ${text}`).toBeLessThanOrEqual(24);
        for (const sentence of text.replace(/\*\*/g, "").split(/(?<=[.!?])\s+/)) {
          expect(words(sentence), `${g.id}: ${sentence}`).toBeLessThanOrEqual(18);
        }
      }
      // Button names are marked in bold with a matching pair of **.
      for (const text of [g.tip, ...g.steps]) expect((text.match(/\*\*/g) ?? []).length % 2, `${g.id}: ${text}`).toBe(0);
    }
  });

  it("captions stay short enough to read on screen", () => {
    for (const g of guides) {
      for (const s of g.scenes) {
        expect(s.caption.length, `${g.id}: ${s.caption}`).toBeLessThanOrEqual(140);
        expect(s.seconds).toBeGreaterThan(0);
      }
    }
  });

  it("uses the product wording, not the retired names", () => {
    const text = JSON.stringify(guide).toLowerCase();
    expect(text).not.toContain("administrative management platform");
    expect(text).not.toContain("business administrative services");
  });
});

describe("setup guide videos", () => {
  it.each(guides.map((g) => [g.id]))("%s has a video, a poster and captions that match its scenes", (id) => {
    const g = guides.find((x) => x.id === id)!;
    for (const ext of ["mp4", "jpg", "vtt"]) {
      expect(existsSync(join(ROOT, "public", "guide", `${id}.${ext}`)), `${id}.${ext}`).toBe(true);
    }
    const vtt = readFileSync(join(ROOT, "public", "guide", `${id}.vtt`), "utf8");
    expect(vtt.startsWith("WEBVTT")).toBe(true);
    for (const s of g.scenes) {
      expect(vtt).toContain(s.caption);
    }
  });
});
