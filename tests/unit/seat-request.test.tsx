// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SeatRequest } from "@/components/seat-request";

afterEach(() => vi.unstubAllGlobals());

describe("SeatRequest", () => {
  it("sends a support request for the seats asked for", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true, id: "t1" }), { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);
    render(<SeatRequest seatsUsed={2} seatsLimit={2} />);
    fireEvent.click(screen.getByRole("button", { name: "Request more seats" }));
    fireEvent.change(screen.getByLabelText("How many more seats?"), { target: { value: "3" } });
    fireEvent.click(screen.getByRole("button", { name: "Send request" }));
    await waitFor(() => expect(screen.getByRole("status")).toBeTruthy());
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/support/tickets");
    const body = JSON.parse(init.body as string);
    expect(body.category).toBe("request");
    expect(body.subject).toBe("Add 3 seats");
    expect(body.body).toContain("2 of 2 seats in use");
  });
  it("rejects a bad number without calling the server", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    render(<SeatRequest />);
    fireEvent.click(screen.getByRole("button", { name: "Request more seats" }));
    fireEvent.change(screen.getByLabelText("How many more seats?"), { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: "Send request" }));
    expect(screen.getByRole("alert").textContent).toContain("1 to 100");
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("shows the server's message when the request fails", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ok: false, error: { message: "Sign in first." } }), { status: 401 })));
    render(<SeatRequest />);
    fireEvent.click(screen.getByRole("button", { name: "Request more seats" }));
    fireEvent.click(screen.getByRole("button", { name: "Send request" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("Sign in first."));
  });
});
