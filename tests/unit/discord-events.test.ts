import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cancellationRequested, COLORS, formatMoney, paymentDeclined, paymentReceived, toEmbed, trialEnding, trialStarted } from "@/lib/discord/events";

vi.mock("server-only", () => ({}));

describe("Discord staff notices: wording and limits", () => {
  it("builds a trial sign-up with the company, owner and end date", () => {
    const e = toEmbed(trialStarted({ company: "Acme Roofing", name: "Dana", email: "dana@example.com", endsOn: "January 1, 2027" }), new Date("2027-01-01T00:00:00Z"));
    expect(e.title).toBe("New free trial");
    expect(e.color).toBe(COLORS.signup);
    expect(e.fields?.map((f) => f.name)).toEqual(["Company", "Owner", "Email", "Trial ends"]);
    expect(e.timestamp).toBe("2027-01-01T00:00:00.000Z");
  });

  it("cuts long text to Discord's limits and drops empty fields", () => {
    const e = toEmbed(trialEnding({ company: "X", owner: "   ", endsOn: "2027-01-01", daysLeft: 1 }));
    expect(e.description).toContain("1 day left");
    expect(e.fields).toBeUndefined();
    const long = toEmbed(trialStarted({ company: "C".repeat(2000), name: "D", email: "d@example.com", endsOn: "x" }));
    expect(long.fields?.[0].value.length).toBeLessThanOrEqual(1024);
  });

  it("says what is owed for a missed payment, in dollars", () => {
    expect(formatMoney(4900, "usd")).toBe("$49.00");
    const e = paymentDeclined({ company: "Acme", amount: "$49.00", attempt: 2, nextTry: "2027-01-05" });
    expect(e.title).toBe("Payment declined");
    expect(e.description).toBe("Acme: a payment of $49.00 was declined (attempt 2).");
    expect(e.color).toBe(COLORS.money);
  });

  it("says when a payment was received and what the cancellation ends", () => {
    expect(paymentReceived({ company: "Acme", amount: "$49.00" }).description).toBe("Acme paid $49.00.");
    const c = cancellationRequested({ company: "Acme", endsOn: "2027-02-01" });
    expect(c.title).toBe("Cancellation requested");
    expect(c.description).toContain("until 2027-02-01");
    expect(cancellationRequested({ company: "Acme", endsOn: null }).description).toContain("end of the paid period");
  });
});

describe("notifyStaff", () => {
  const event = trialEnding({ company: "Acme", owner: "Dana", endsOn: "2027-01-01", daysLeft: 2 });
  let fetchMock: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.DISCORD_WEBHOOK_URL;
    vi.resetModules();
  });

  it("sends nothing when no webhook is set", async () => {
    const { notifyStaff } = await import("@/lib/discord/notify");
    await notifyStaff(event);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("posts one embed to the webhook and never mentions anyone", async () => {
    process.env.DISCORD_WEBHOOK_URL = "https://discord.com/api/webhooks/123/abc_DEF-9";
    const { notifyStaff } = await import("@/lib/discord/notify");
    await notifyStaff(event);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://discord.com/api/webhooks/123/abc_DEF-9");
    const body = JSON.parse(String(init.body));
    expect(body.embeds).toHaveLength(1);
    expect(body.allowed_mentions).toEqual({ parse: [] });
  });

  it("sends each notice to its channel's webhook, else to the default", async () => {
    process.env.DISCORD_WEBHOOK_URL = "https://discord.com/api/webhooks/1/default";
    process.env.DISCORD_WEBHOOK_PAYMENTS = "https://discord.com/api/webhooks/2/payments";
    const { notifyStaff } = await import("@/lib/discord/notify");
    await notifyStaff(event); // trials: no channel webhook, so the default
    await notifyStaff(paymentReceived({ company: "Acme", amount: "$49.00" }));
    expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toBe("https://discord.com/api/webhooks/1/default");
    expect((fetchMock.mock.calls[1] as unknown as [string])[0]).toBe("https://discord.com/api/webhooks/2/payments");
    delete process.env.DISCORD_WEBHOOK_PAYMENTS;
  });

  it("refuses an address that is not a Discord webhook", async () => {
    process.env.DISCORD_WEBHOOK_URL = "https://example.com/hook";
    const { notifyStaff } = await import("@/lib/discord/notify");
    await notifyStaff(event);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not throw when Discord fails", async () => {
    process.env.DISCORD_WEBHOOK_URL = "https://discord.com/api/webhooks/123/abc";
    fetchMock.mockRejectedValueOnce(new Error("network down"));
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { notifyStaff } = await import("@/lib/discord/notify");
    await expect(notifyStaff(event)).resolves.toBeUndefined();
    spy.mockRestore();
  });
});
