import { describe, expect, it } from "vitest";
import { INBOX_LIMITS, attachmentKey, parseRecipients, base64Size, cleanFileName, inboxAddress, keepDecision, newToken, parseInbound, tokenFromRecipients } from "@/lib/inbox/logic";

const TOKEN = "abcdefghjk23456789xy";

describe("tokens and addresses", () => {
  it("makes a long random token of safe characters, different each time", () => {
    const a = newToken(), b = newToken();
    expect(a).toMatch(/^[a-z0-9]{20}$/);
    expect(a).not.toBe(b);
  });
  it("builds the address", () => expect(inboxAddress(TOKEN)).toBe(`${TOKEN}@inbox.adflo.pro`));
  it("finds the token in recipients: any case, +tags, display names, other domains skipped", () => {
    expect(tokenFromRecipients([`${TOKEN.toUpperCase()}@Inbox.AdFlo.pro`])).toBe(TOKEN);
    expect(tokenFromRecipients([`${TOKEN}+invoices@inbox.adflo.pro`])).toBe(TOKEN);
    expect(tokenFromRecipients([`Docs <${TOKEN}@inbox.adflo.pro>`])).toBe(TOKEN);
    expect(tokenFromRecipients([`${TOKEN}@gmail.com`, "x@inbox.adflo.pro", `${TOKEN}@inbox.adflo.pro`])).toBe(TOKEN);
    expect(tokenFromRecipients(["short@inbox.adflo.pro", `${TOKEN}@other.test`])).toBeNull();
    expect(tokenFromRecipients([`${TOKEN}@other.test`], "other.test")).toBe(TOKEN);
  });
});

describe("file names and what is kept", () => {
  it("cleans names", () => {
    expect(cleanFileName("../../etc/pass wd.pdf")).toBe("pass wd.pdf");
    expect(cleanFileName("a\r\nb<>.pdf")).toBe("a b.pdf");
    expect(cleanFileName("x".repeat(300) + ".pdf").length).toBe(120);
  });
  it("keeps what E-Files accepts and says why not for the rest", () => {
    expect(keepDecision("scan.PDF", 1000, 0)).toEqual({ keep: true, type: "application/pdf" });
    expect(keepDecision("run.exe", 1000, 0)).toMatchObject({ keep: false, reason: expect.stringContaining("not kept") });
    expect(keepDecision("a.pdf", 0, 0)).toMatchObject({ keep: false });
    expect(keepDecision("a.pdf", INBOX_LIMITS.maxAttachmentBytes + 1, 0)).toMatchObject({ reason: expect.stringContaining("too large") });
    expect(keepDecision("a.pdf", 10, INBOX_LIMITS.maxAttachments)).toMatchObject({ reason: expect.stringContaining("too many") });
  });
  it("makes storage keys inside the workspace's folder", () => expect(attachmentKey("w1", "i1", 2, "../a b.pdf")).toBe("w1/i1/2-a b.pdf"));
});

describe("parseInbound", () => {
  const b64 = Buffer.from("hello world").toString("base64");
  it("reads Postmark's format", () => {
    const m = parseInbound({ MessageID: "m1", FromFull: { Email: "a@x.com", Name: "Ann" }, ToFull: [{ Email: `${TOKEN}@inbox.adflo.pro` }], Subject: "Insurance", TextBody: "see attached", Attachments: [{ Name: "coi.pdf", Content: b64, ContentType: "application/pdf" }] });
    expect(m).toMatchObject({ messageId: "m1", fromEmail: "a@x.com", fromName: "Ann", subject: "Insurance", body: "see attached", recipients: [`${TOKEN}@inbox.adflo.pro`] });
    expect(m!.attachments[0]).toMatchObject({ name: "coi.pdf", size: 11 });
  });
  it("reads the plain format", () => {
    const m = parseInbound({ from: "a@x.com", to: [`${TOKEN}@inbox.adflo.pro`], subject: "Hi", text: "yo", messageId: "m2", attachments: [{ name: "a.csv", content: b64, type: "text/csv" }] });
    expect(m).toMatchObject({ messageId: "m2", fromEmail: "a@x.com", recipients: [`${TOKEN}@inbox.adflo.pro`] });
  });
  it("refuses junk and messages with no recipient", () => {
    expect(parseInbound(null)).toBeNull();
    expect(parseInbound("x")).toBeNull();
    expect(parseInbound({ hello: 1 })).toBeNull();
    expect(parseInbound({ from: "a@x.com", to: "" })).toBeNull();
  });
  it("cuts long text and measures base64 without decoding", () => {
    expect(parseInbound({ from: "a@x.com", to: "t@x.com", text: "y".repeat(50_000) })!.body.length).toBe(INBOX_LIMITS.maxBody);
    expect(base64Size("aGVsbG8=")).toBe(5);
  });
});

describe("parseRecipients", () => {
  it("splits on commas, semicolons and spaces, drops repeats, and strips angle brackets", () => {
    expect(parseRecipients("a@b.co, <c@d.co>; A@B.co  e@f.org")).toEqual({ ok: ["a@b.co", "c@d.co", "e@f.org"], bad: [] });
  });
  it("reports what is not an address", () => {
    expect(parseRecipients("a@b.co, nope, x@y").bad).toEqual(["nope", "x@y"]);
    expect(parseRecipients("   ")).toEqual({ ok: [], bad: [] });
  });
  it("refuses anything that could add a header", () => {
    expect(parseRecipients("a@b.co\nBcc:evil@x.co").bad.length).toBeGreaterThan(0);
  });
});
