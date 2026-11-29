import { describe, expect, it } from "vitest";
import { todayLine } from "@/lib/assistant/llm";

describe("todayLine", () => {
  it("tells the model the weekday and the date, so 'due Friday' can be worked out", () => {
    expect(todayLine("2026-06-15")).toContain("Monday, 2026-06-15");
    expect(todayLine("2026-06-19")).toContain("Friday, 2026-06-19");
  });
});
