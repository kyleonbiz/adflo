// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { autoLoadSample, clearAllRecords, loadedSampleId } from "@/lib/samples/storage";

const TODAY = "2026-12-14";

describe("autoLoadSample (the preview's first visit)", () => {
  beforeEach(() => window.localStorage.clear());

  it("loads the contractor sample for a browser that has never saved anything", () => {
    autoLoadSample(TODAY);
    expect(loadedSampleId()).toBe("contractor");
    expect(JSON.parse(window.localStorage.getItem("adflo.records.invoices.v1") ?? "[]").length).toBeGreaterThan(0);
  });

  it("does nothing once the visitor has cleared the sample, and the clearing sticks across visits", () => {
    autoLoadSample(TODAY);
    clearAllRecords();
    expect(loadedSampleId()).toBeNull();
    autoLoadSample(TODAY);
    expect(loadedSampleId()).toBeNull();
  });

  it("never replaces records the visitor already saved, even an emptied list", () => {
    window.localStorage.setItem("adflo.records.invoices.v1", "[]");
    autoLoadSample(TODAY);
    expect(loadedSampleId()).toBeNull();
    expect(window.localStorage.getItem("adflo.records.invoices.v1")).toBe("[]");
  });

  it("is harmless to call twice", () => {
    autoLoadSample(TODAY);
    const first = window.localStorage.getItem("adflo.records.licenses.v1");
    autoLoadSample(TODAY);
    expect(window.localStorage.getItem("adflo.records.licenses.v1")).toBe(first);
  });
});
