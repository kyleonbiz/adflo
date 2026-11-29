import { describe, expect, it } from "vitest";
import { EARLY_ACCESS_TYPES, parseEarlyAccess } from "@/lib/marketing/early-access";

describe("parseEarlyAccess", () => {
  const ok = { name: "A B", email: "a@b.co", company: "", type: EARLY_ACCESS_TYPES[0] };
  it("accepts a request without a company", () => expect(parseEarlyAccess(ok).ok).toBe(true));
  it("rejects a bad email, missing name and unknown type", () => {
    const r = parseEarlyAccess({ name: "", email: "x", type: "nope" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["email", "name", "type"]);
  });
  it("strips line breaks", () => {
    const r = parseEarlyAccess({ ...ok, name: "A\r\nBcc: x@y.z" });
    expect(r.ok && r.value.name).toBe("A Bcc: x@y.z");
  });
});
