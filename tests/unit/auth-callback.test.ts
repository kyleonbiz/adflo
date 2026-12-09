import { describe, expect, it, vi } from "vitest";

let exchangeError: unknown = null;
vi.mock("@/lib/supabase/server", () => ({
  createServerSupabase: async () => ({ auth: { exchangeCodeForSession: async () => ({ error: exchangeError }) } }),
}));

import { GET } from "@/app/auth/callback/route";

const call = (query: string) => GET(new Request(`https://www.adflo.pro/auth/callback${query}`));

describe("auth callback", () => {
  it("sends a confirmed sign-up to set-up when no next is given", async () => {
    exchangeError = null;
    const res = await call("?code=abc");
    expect(new URL(res.headers.get("location")!).pathname).toBe("/start");
  });
  it("sends a confirmed sign-up to set-up when the next it was given is unsafe", async () => {
    exchangeError = null;
    const res = await call("?code=abc&next=%2F%2Fevil.example");
    expect(new URL(res.headers.get("location")!).pathname).toBe("/start");
  });
  it("honours a safe next", async () => {
    exchangeError = null;
    const res = await call("?code=abc&next=%2Fapp%2Fclients");
    expect(new URL(res.headers.get("location")!).pathname).toBe("/app/clients");
  });
  it("sends a failed or missing code to log-in with an error", async () => {
    exchangeError = { message: "expired" };
    const res = await call("?code=abc");
    const loc = new URL(res.headers.get("location")!);
    expect(loc.pathname).toBe("/login");
    expect(loc.searchParams.get("error")).toBe("callback");
    const none = await call("");
    expect(new URL(none.headers.get("location")!).searchParams.get("error")).toBe("callback");
  });
});
