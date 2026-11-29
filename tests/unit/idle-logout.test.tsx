// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { IdleLogout } from "@/components/auth/idle-logout";
import { IDLE_POLICY } from "@/lib/auth/idle";

const MIN = 60_000;
const submitted: { action: string; fields: Record<string, string> }[] = [];

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-29T12:00:00Z"));
  window.localStorage.clear();
  submitted.length = 0;
  // jsdom cannot navigate; record what the sign-out form would send.
  vi.spyOn(HTMLFormElement.prototype, "submit").mockImplementation(function (this: HTMLFormElement) {
    submitted.push({ action: this.getAttribute("action") ?? "", fields: Object.fromEntries(new FormData(this) as unknown as Iterable<[string, string]>) });
  });
  window.history.pushState({}, "", "/app/invoices");
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

const advance = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

describe("IdleLogout", () => {
  it("does nothing while the person is around", () => {
    render(<IdleLogout surface="app" />);
    advance(25 * MIN);
    expect(screen.queryByTestId("idle-warning")).toBeNull();
    expect(submitted).toHaveLength(0);
  });

  it("warns a minute before, then signs out and remembers the page", () => {
    render(<IdleLogout surface="app" />);
    advance(29 * MIN + 1000);
    expect(screen.getByTestId("idle-warning")).toBeInTheDocument();
    expect(screen.getByRole("timer")).toHaveTextContent(/^(59|60)$/);
    expect(submitted).toHaveLength(0);
    advance(IDLE_POLICY.app.warnMs);
    expect(submitted).toEqual([{ action: "/auth/signout", fields: { reason: "idle", to: "app", from: "/app/invoices" } }]);
  });

  it("Stay signed in clears the warning and starts the time again", () => {
    render(<IdleLogout surface="app" />);
    advance(29 * MIN + 5000);
    fireEvent.click(screen.getByRole("button", { name: "Stay signed in" }));
    expect(screen.queryByTestId("idle-warning")).toBeNull();
    advance(28 * MIN);
    expect(screen.queryByTestId("idle-warning")).toBeNull();
    expect(submitted).toHaveLength(0);
    advance(2 * MIN);
    expect(screen.getByTestId("idle-warning")).toBeInTheDocument();
  });

  it("any activity keeps the session alive", () => {
    render(<IdleLogout surface="app" />);
    for (let i = 0; i < 6; i++) { advance(20 * MIN); fireEvent.keyDown(window, { key: "a" }); }
    expect(screen.queryByTestId("idle-warning")).toBeNull();
    expect(submitted).toHaveLength(0);
  });

  it("a bump of the mouse does not hide the warning; only the button does", () => {
    render(<IdleLogout surface="app" />);
    advance(29 * MIN + 5000);
    fireEvent.pointerMove(window);
    fireEvent.keyDown(window, { key: "Shift" });
    expect(screen.getByTestId("idle-warning")).toBeInTheDocument();
  });

  it("Sign out now signs out straight away", () => {
    render(<IdleLogout surface="app" />);
    advance(29 * MIN + 5000);
    fireEvent.click(screen.getByRole("button", { name: "Sign out now" }));
    expect(submitted).toHaveLength(1);
  });

  it("activity in another tab counts for this one", () => {
    render(<IdleLogout surface="app" />);
    advance(25 * MIN);
    // The other tab was used just now.
    window.localStorage.setItem("adflo-last-activity-app", String(Date.now()));
    window.dispatchEvent(new StorageEvent("storage", { key: "adflo-last-activity-app", newValue: String(Date.now()) }));
    advance(25 * MIN);
    expect(screen.queryByTestId("idle-warning")).toBeNull();
    expect(submitted).toHaveLength(0);
  });

  it("a page opened now counts as the person being there, whatever an old tab last saved", () => {
    window.localStorage.setItem("adflo-last-activity-app", String(Date.now() - 2 * 60 * MIN));
    render(<IdleLogout surface="app" />);
    // Opening a tab counts as being there, so the stored time is only trusted when it is recent; the tab itself starts fresh.
    advance(1000);
    expect(submitted).toHaveLength(0);
  });

  it("when the clock jumps past the limit (sleep), the next check signs out", () => {
    render(<IdleLogout surface="app" />);
    vi.setSystemTime(Date.now() + 45 * MIN);
    act(() => { document.dispatchEvent(new Event("visibilitychange")); });
    expect(submitted).toHaveLength(1);
  });

  it("another tab signing out signs this one out too", () => {
    render(<IdleLogout surface="app" />);
    act(() => { window.dispatchEvent(new StorageEvent("storage", { key: "adflo-idle-signed-out-app", newValue: String(Date.now()) })); });
    expect(submitted).toHaveLength(1);
  });

  it("staff are signed out sooner, to the staff sign-in", () => {
    window.history.pushState({}, "", "/control/support");
    render(<IdleLogout surface="control" />);
    advance(14 * MIN + 1000);
    expect(screen.getByTestId("idle-warning")).toBeInTheDocument();
    advance(MIN);
    expect(submitted).toEqual([{ action: "/auth/signout", fields: { reason: "idle", to: "control", from: "/control/support" } }]);
  });

  it("works with browser storage blocked", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
    render(<IdleLogout surface="app" />);
    advance(30 * MIN + 1000);
    expect(submitted).toHaveLength(1);
  });
});
