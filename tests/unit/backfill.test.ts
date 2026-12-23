import { describe, expect, it, vi } from "vitest";
import { backfillIntoEFiles, backfillMessage, type BackfillItem } from "@/lib/dms/backfill";
import type { DmsApi } from "@/lib/dms/client/api";

/** A stand-in for E-Files that holds the named documents and records what is uploaded. */
function fakeApi(existing: string[], failOn?: string) {
  const uploaded: string[] = [];
  const api = {
    listDocuments: vi.fn(async () => ({ items: existing.map((displayName) => ({ displayName })) })),
    uploadFile: vi.fn(async ({ file }: { file: File }) => { if (file.name === failOn) throw new Error("no"); uploaded.push(file.name); }),
  } as unknown as DmsApi;
  return { api, uploaded };
}
const item = (name: string, file: File | null = new File(["x"], `${name}.pdf`)): BackfillItem => ({ name, category: "license", file: async () => file });

describe("backfillIntoEFiles", () => {
  it("files what is missing and leaves what is already there, ignoring case and extension", async () => {
    const { api, uploaded } = fakeApi(["state business license.PDF"]);
    const r = await backfillIntoEFiles([item("State Business License"), item("City Permit")], api);
    expect(r).toEqual({ filed: 1, alreadyThere: 1, noFile: 0, failed: 0 });
    expect(uploaded).toEqual(["City Permit.pdf"]);
  });

  it("counts items that have no file left, and carries on after a failure", async () => {
    const { api, uploaded } = fakeApi([], "Bad.pdf");
    const r = await backfillIntoEFiles([item("Gone", null), item("Bad"), item("Good")], api);
    expect(r).toEqual({ filed: 1, alreadyThere: 0, noFile: 1, failed: 1 });
    expect(uploaded).toEqual(["Good.pdf"]);
  });

  it("is safe to run twice: the second run files nothing", async () => {
    const held: string[] = [];
    const api = {
      listDocuments: async () => ({ items: held.map((displayName) => ({ displayName })) }),
      uploadFile: async ({ file }: { file: File }) => { held.push(file.name); },
    } as unknown as DmsApi;
    const items = [item("A"), item("B")];
    expect((await backfillIntoEFiles(items, api)).filed).toBe(2);
    expect(await backfillIntoEFiles(items, api)).toEqual({ filed: 0, alreadyThere: 2, noFile: 0, failed: 0 });
  });
});

describe("backfillMessage", () => {
  it("says what happened in plain words", () => {
    expect(backfillMessage({ filed: 2, alreadyThere: 1, noFile: 0, failed: 0 }, "licenses")).toBe("Filed 2 licenses in E-Files. 1 were already there.");
    expect(backfillMessage({ filed: 0, alreadyThere: 3, noFile: 0, failed: 0 }, "licenses")).toBe("Nothing new to file: all licenses are already in E-Files.");
    expect(backfillMessage({ filed: 0, alreadyThere: 0, noFile: 2, failed: 0 }, "vendor documents")).toContain("2 have no file left to send");
  });
});
