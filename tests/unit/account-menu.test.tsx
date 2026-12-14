// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

import { AccountMenu } from "@/components/account-menu";

const two = [{ id: "w1", name: "Ann Roofing" }, { id: "w2", name: "Ben Plumbing" }];
const calls: { url: string; body: string }[] = [];

beforeEach(() => {
  calls.length = 0;
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: { body?: string }) => {
    calls.push({ url, body: init?.body ?? "" });
    return new Response(JSON.stringify({ ok: true, data: {} }), { status: 200 });
  }));
});
afterEach(() => { vi.unstubAllGlobals(); });

describe("account menu: workspaces", () => {
  it("offers to switch to each other workspace and marks the current one", async () => {
    render(<AccountMenu userLabel="Ann" workspaceName="Ann Roofing" workspaces={two} currentWorkspaceId="w1" />);
    await userEvent.click(screen.getByRole("button", { name: "Account menu for Ann" }));
    expect(await screen.findByRole("button", { name: "Switch to Ben Plumbing" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Switch to Ann Roofing" })).toBeNull();
    expect(screen.getByText("Ann Roofing", { selector: "span.truncate" }).closest("[aria-current]")).not.toBeNull();
  });

  it("shows no switcher, and no leave option, for someone with one workspace", async () => {
    render(<AccountMenu userLabel="Ann" workspaceName="Ann Roofing" workspaces={[two[0]]} currentWorkspaceId="w1" />);
    await userEvent.click(screen.getByRole("button", { name: "Account menu for Ann" }));
    expect(await screen.findByRole("menuitem", { name: /My Settings/ })).toBeInTheDocument();
    expect(screen.queryByText("Workspaces")).toBeNull();
    expect(screen.queryByRole("menuitem", { name: /Leave/ })).toBeNull();
  });

  it("asks before leaving, then leaves the current workspace", async () => {
    render(<AccountMenu userLabel="Ann" workspaceName="Ann Roofing" workspaces={two} currentWorkspaceId="w1" />);
    await userEvent.click(screen.getByRole("button", { name: "Account menu for Ann" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: /Leave Ann Roofing/ }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("Leave Ann Roofing?");
    expect(calls).toHaveLength(0);
    await userEvent.click(screen.getByRole("button", { name: "Leave workspace" }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0].url).toBe("/api/workspaces/leave");
    expect(JSON.parse(calls[0].body)).toEqual({ workspaceId: "w1" });
  });

  it("shows the server's reason when the last owner tries to leave", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ok: false, error: { code: "last_owner", message: "You are the only owner of this workspace." } }), { status: 409 })));
    render(<AccountMenu userLabel="Ann" workspaceName="Ann Roofing" workspaces={two} currentWorkspaceId="w1" />);
    await userEvent.click(screen.getByRole("button", { name: "Account menu for Ann" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: /Leave Ann Roofing/ }));
    await userEvent.click(await screen.findByRole("button", { name: "Leave workspace" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("You are the only owner of this workspace.");
  });
});
