import { afterEach, describe, expect, it, vi } from "vitest";
import { INVOICE_SENDER_KEY, fallbackSender, readRememberedSender } from "@/lib/invoices/sender";

const store = (value: unknown) => vi.stubGlobal("localStorage", { getItem: () => (value === undefined ? null : typeof value === "string" ? value : JSON.stringify(value)) });
afterEach(() => vi.unstubAllGlobals());

describe("invoice sender fallback", () => {
  it("reads what the invoice form remembered, under the same key", () => {
    expect(INVOICE_SENDER_KEY).toBe("adflo.invoice.sender");
    store({ fromName: "Blue Roofing", fromAddress: "1 Main St", fromPhone: "555-1", fromEmail: "hi@blue.example", paymentMethods: "Check\nBank transfer" });
    expect(readRememberedSender()).toEqual({ fromName: "Blue Roofing", fromAddress: "1 Main St", fromPhone: "555-1", fromEmail: "hi@blue.example", paymentMethods: "Check\nBank transfer" });
    expect(fallbackSender(undefined)).toEqual({ name: "Blue Roofing", address: "1 Main St", phone: "555-1", email: "hi@blue.example", paymentMethods: ["Check", "Bank transfer"] });
  });

  it("falls back to the business name from setup when nothing was remembered", () => {
    store(undefined);
    expect(fallbackSender("  Blue Roofing ")).toEqual({ name: "Blue Roofing", address: "", phone: "", email: "", paymentMethods: [] });
  });

  it("prefers the remembered details to the setup name, and needs a real name from either", () => {
    store({ fromName: "Remembered Co", fromAddress: "", fromPhone: "", fromEmail: "", paymentMethods: "" });
    expect(fallbackSender("Setup Co")?.name).toBe("Remembered Co");
    store({ fromName: "x", fromAddress: "", fromPhone: "", fromEmail: "", paymentMethods: "" }); // too short to be a name
    expect(fallbackSender("Setup Co")?.name).toBe("Setup Co");
    store(undefined);
    expect(fallbackSender("")).toBeNull();
    expect(fallbackSender(undefined)).toBeNull();
    expect(fallbackSender("x")).toBeNull();
  });

  it("copes with storage that is missing, broken or the wrong shape", () => {
    vi.stubGlobal("localStorage", { getItem: () => { throw new Error("blocked"); } });
    expect(readRememberedSender()).toBeNull();
    expect(fallbackSender("Blue Roofing")?.name).toBe("Blue Roofing");
    store("not json");
    expect(readRememberedSender()).toBeNull();
    store("42");
    expect(readRememberedSender()).toBeNull();
  });
});
