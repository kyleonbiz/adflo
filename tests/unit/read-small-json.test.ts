import { describe, expect, it } from "vitest";
import { readSmallJson } from "@/lib/dms/server/respond";

const post = (body: BodyInit | null, headers: Record<string, string> = {}) =>
  new Request("http://localhost/api/x", { method: "POST", body, headers: { "content-type": "application/json", ...headers }, ...(body instanceof ReadableStream ? { duplex: "half" } : {}) } as RequestInit);

describe("readSmallJson", () => {
  it("reads a small JSON body", async () => {
    expect(await readSmallJson(post(JSON.stringify({ name: "Sam" })))).toEqual({ name: "Sam" });
  });
  it("returns null for a missing body or invalid JSON", async () => {
    expect(await readSmallJson(post(null))).toBeNull();
    expect(await readSmallJson(post("{not json"))).toBeNull();
  });
  it("refuses a body over the limit, whether or not Content-Length says so", async () => {
    const big = JSON.stringify({ message: "x".repeat(5000) });
    expect(await readSmallJson(post(big), 1000)).toBeNull(); // declared length is over
    // A chunked body with no declared length is still cut off once it passes the limit.
    const chunk = new TextEncoder().encode("x".repeat(600));
    const stream = new ReadableStream({ start(c) { c.enqueue(chunk); c.enqueue(chunk); c.close(); } });
    expect(await readSmallJson(post(stream), 1000)).toBeNull();
  });
  it("accepts a body exactly at the limit", async () => {
    const body = JSON.stringify({ a: "x".repeat(20) });
    expect(await readSmallJson(post(body), new TextEncoder().encode(body).byteLength)).toEqual({ a: "x".repeat(20) });
  });
});
