import { describe, expect, it } from "vitest";
import { cleanWorkspaceId, pickMembership } from "@/lib/dms/memberships";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const rows = [
  { workspaceId: A, role: "owner", displayName: "Ann" },
  { workspaceId: B, role: "editor", displayName: "Ann" },
];

describe("pickMembership", () => {
  it("uses the oldest workspace when nothing was picked", () => {
    expect(pickMembership(rows, undefined)?.workspaceId).toBe(A);
  });
  it("uses the picked workspace when the person still belongs to it", () => {
    expect(pickMembership(rows, B)?.workspaceId).toBe(B);
  });
  it("falls back to the oldest when the picked one is no longer theirs", () => {
    expect(pickMembership(rows, "33333333-3333-4333-8333-333333333333")?.workspaceId).toBe(A);
  });
  it("returns nothing for someone with no workspace", () => {
    expect(pickMembership([], B)).toBeNull();
  });
});

describe("cleanWorkspaceId", () => {
  it("accepts a workspace id and ignores anything else", () => {
    expect(cleanWorkspaceId(A)).toBe(A);
    expect(cleanWorkspaceId("not-an-id")).toBeNull();
    expect(cleanWorkspaceId(null)).toBeNull();
  });
});
