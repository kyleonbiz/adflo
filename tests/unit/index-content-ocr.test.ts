import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { computeContent } from "@/lib/dms/index-content";
import type { ObjectStorage } from "@/lib/dms/ports";

const scan = new Uint8Array(readFileSync("tests/support/license-scan.png"));
const storageWith = (bytes: Uint8Array): ObjectStorage => ({ read: async () => ({ bytes }) } as unknown as ObjectStorage);

describe("indexing uploads", () => {
  it("reads the text of a scanned image, so it can be found by search", async () => {
    const r = await computeContent(storageWith(scan), { storageKey: "k", fileName: "certificate.png" });
    expect(r.status).toBe("indexed");
    expect(r.text).toContain("BL-20931");
  });

  it("still skips file types with no reader, without downloading them", async () => {
    let read = false;
    const storage = { read: async () => { read = true; return null; } } as unknown as ObjectStorage;
    const r = await computeContent(storage, { storageKey: "k", fileName: "movie.mp4" });
    expect(r.status).toBe("unsupported");
    expect(read).toBe(false);
  });
});
