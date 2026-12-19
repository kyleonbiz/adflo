import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret, mailboxKey, readState, signState } from "@/lib/inbox/mailbox/crypto";
import { accountEmail, authorizeUrl, availableProviders, credentials, exchangeCode, refreshAccess } from "@/lib/inbox/mailbox/oauth";
import { parseFrom, pullGmail, pullGraph, sendGmail, sendGmailNew, sendGraph, sendGraphNew, wanted } from "@/lib/inbox/mailbox/providers";

const key = randomBytes(32);
const json = (body: unknown, ok = true) => ({ ok, json: async () => body }) as Response;

describe("mailbox secrets", () => {
  it("reads the key only when it is 32 bytes", () => {
    expect(mailboxKey({ MAILBOX_TOKEN_KEY: key.toString("base64") })?.length).toBe(32);
    expect(mailboxKey({ MAILBOX_TOKEN_KEY: "short" })).toBeNull();
    expect(mailboxKey({})).toBeNull();
  });
  it("encrypts and decrypts, and refuses a changed value or another key", () => {
    const sealed = encryptSecret("refresh-token-123", key);
    expect(sealed).not.toContain("refresh-token-123");
    expect(decryptSecret(sealed, key)).toBe("refresh-token-123");
    expect(decryptSecret(sealed.slice(0, -2) + "AA", key)).toBeNull();
    expect(decryptSecret(sealed, randomBytes(32))).toBeNull();
    expect(encryptSecret("x", key)).not.toBe(encryptSecret("x", key));
  });
  it("signs the connect state, and refuses a forged, changed or expired one", () => {
    const s = signState({ workspaceId: "w1", userId: "u1", provider: "google" }, key, 1000, 5000);
    expect(readState(s, key, 2000)).toMatchObject({ workspaceId: "w1", userId: "u1", provider: "google" });
    expect(readState(s, key, 7000)).toBeNull();
    expect(readState(s, randomBytes(32), 2000)).toBeNull();
    const [body, sig] = s.split(".");
    const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body, "base64url").toString()), workspaceId: "w2" })).toString("base64url");
    expect(readState(`${forged}.${sig}`, key, 2000)).toBeNull();
    expect(readState("nonsense", key)).toBeNull();
  });
});

describe("mailbox sign-in", () => {
  it("offers a provider only when its app credentials are set", () => {
    expect(availableProviders({})).toEqual({ google: false, microsoft: false });
    expect(availableProviders({ GOOGLE_MAIL_CLIENT_ID: "a", GOOGLE_MAIL_CLIENT_SECRET: "b" })).toEqual({ google: true, microsoft: false });
    expect(credentials("microsoft", { MICROSOFT_MAIL_CLIENT_ID: "a" })).toBeNull();
  });
  it("builds the consent address with read and send access only", () => {
    const g = new URL(authorizeUrl("google", { id: "cid" }, "https://www.adflo.pro", "st"));
    expect(g.searchParams.get("redirect_uri")).toBe("https://www.adflo.pro/api/inbox/mailbox/callback");
    expect(g.searchParams.get("access_type")).toBe("offline");
    expect(g.searchParams.get("scope")).toContain("gmail.readonly");
    expect(g.searchParams.get("scope")).toContain("gmail.send");
    expect(g.searchParams.get("scope")).not.toContain("gmail.modify");
    const m = new URL(authorizeUrl("microsoft", { id: "cid" }, "https://www.adflo.pro", "st"));
    expect(m.searchParams.get("scope")).toContain("Mail.Read");
    expect(m.searchParams.get("scope")).toContain("offline_access");
  });
  it("exchanges a code, refreshes, and reads the account address", async () => {
    const calls: string[] = [];
    const f = (async (url: string, init?: RequestInit) => {
      calls.push(`${url} ${String(init?.body ?? "")}`);
      if (String(url).includes("token")) return json({ access_token: "at", refresh_token: "rt", expires_in: 3600 });
      return json({ email: "Owner@Example.com" });
    }) as unknown as typeof fetch;
    const c = { id: "i", secret: "s" };
    expect(await exchangeCode("google", c, "code1", "https://x.test", f)).toEqual({ accessToken: "at", refreshToken: "rt", expiresIn: 3600 });
    expect(calls[0]).toContain("grant_type=authorization_code");
    expect((await refreshAccess("google", c, "rt", f))?.accessToken).toBe("at");
    expect(await accountEmail("google", "at", f)).toBe("owner@example.com");
    const bad = (async () => json({}, false)) as unknown as typeof fetch;
    expect(await refreshAccess("google", c, "rt", bad)).toBeNull();
  });
});

describe("reading and replying through the providers", () => {
  it("splits a From header", () => {
    expect(parseFrom('"Pat Lee" <Pat@Vendor.com>')).toEqual({ name: "Pat Lee", email: "pat@vendor.com" });
    expect(parseFrom("pat@vendor.com")).toEqual({ name: "", email: "pat@vendor.com" });
  });
  it("wants only the kinds of file the Inbox keeps", () => {
    expect(wanted("COI.pdf")).toBe(true);
    expect(wanted("setup.exe")).toBe(false);
  });

  it("pulls new Gmail with documents, skips the owner's own, spam and unwanted files, and sends the ask only for kept attachments", async () => {
    const urls: string[] = [];
    const pdf = Buffer.from("%PDF-1.4 hi").toString("base64url");
    const msg = (id: string, from: string, labels: string[] = []) => ({
      id, threadId: `t-${id}`, internalDate: "2000000", labelIds: labels,
      payload: { headers: [{ name: "From", value: from }, { name: "Subject", value: "Insurance cert" }], mimeType: "multipart/mixed", parts: [
        { mimeType: "text/plain", body: { data: Buffer.from("Here it is").toString("base64url") } },
        { filename: "coi.pdf", mimeType: "application/pdf", body: { attachmentId: `a-${id}`, size: 11 } },
        { filename: "virus.exe", mimeType: "application/octet-stream", body: { attachmentId: "bad", size: 5 } },
      ] },
    });
    const f = (async (url: string) => {
      urls.push(url);
      if (url.includes("/messages?")) return json({ messages: [{ id: "m1" }, { id: "m2" }, { id: "m3" }, { id: "m4" }] });
      if (url.endsWith("/messages/m1?format=full")) return json(msg("m1", "Pat <pat@vendor.com>"));
      if (url.endsWith("/messages/m2?format=full")) return json(msg("m2", "Boss <boss@co.com>"));
      if (url.endsWith("/messages/m3?format=full")) return json(msg("m3", "x@y.com", ["SPAM"]));
      if (url.endsWith("/messages/m4?format=full")) return json({ ...msg("m4", "old@y.com"), internalDate: "500" });
      if (url.includes("/attachments/")) return json({ data: pdf });
      return json({}, false);
    }) as unknown as typeof fetch;
    const out = await pullGmail("tok", 1000, "boss@co.com", f);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ id: "gmail:m1", threadRef: "t-m1", fromEmail: "pat@vendor.com", fromName: "Pat", subject: "Insurance cert", body: "Here it is" });
    expect(out[0].attachments).toHaveLength(1);
    expect(out[0].attachments[0]).toMatchObject({ name: "coi.pdf", size: 11 });
    expect(urls.some((u) => u.includes("a-m1"))).toBe(true);
    expect(urls.some((u) => u.includes("bad"))).toBe(false);
    expect(decodeURIComponent(urls[0])).toContain("has:attachment");
    expect(decodeURIComponent(urls[0])).toContain("-from:me");
  });

  it("pulls new Outlook mail with file attachments only", async () => {
    const f = (async (url: string) => {
      if (url.includes("/mailFolders/inbox/messages")) return json({ value: [
        { id: "o1", subject: "Invoice", receivedDateTime: "2026-12-17T10:00:00Z", from: { emailAddress: { name: "Sam", address: "Sam@Sup.com" } }, body: { contentType: "html", content: "<p>Hi&nbsp;there</p><style>x{}</style>" } },
        { id: "o2", subject: "Mine", receivedDateTime: "2026-12-17T11:00:00Z", from: { emailAddress: { address: "me@co.com" } }, body: { contentType: "text", content: "x" } },
      ] });
      if (url.includes("/messages/o1/attachments")) return json({ value: [
        { "@odata.type": "#microsoft.graph.fileAttachment", name: "inv.pdf", contentType: "application/pdf", size: 4, contentBytes: "JVBERg==" },
        { "@odata.type": "#microsoft.graph.itemAttachment", name: "forwarded.eml", size: 10 },
      ] });
      return json({}, false);
    }) as unknown as typeof fetch;
    const out = await pullGraph("tok", Date.parse("2026-12-17T00:00:00Z"), "me@co.com", f);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ id: "outlook:o1", fromEmail: "sam@sup.com", body: "Hi there" });
    expect(out[0].attachments.map((a) => a.name)).toEqual(["inv.pdf"]);
  });

  it("sends a Gmail reply from the owner's address in the same thread, with no header injection", async () => {
    let sent: { raw: string; threadId?: string } | null = null;
    const f = (async (_u: string, init?: RequestInit) => { sent = JSON.parse(String(init?.body)); return json({}); }) as unknown as typeof fetch;
    expect(await sendGmail("tok", { from: "boss@co.com", to: "pat@vendor.com\r\nBcc: evil@x.com", subject: "Insurance cert", text: "Thanks!", threadRef: "t-1" }, f)).toBe(true);
    const raw = Buffer.from(sent!.raw, "base64url").toString();
    expect(raw).toContain("From: boss@co.com");
    expect(raw).toContain("Subject: Re: Insurance cert");
    expect(raw).not.toMatch(/\r\nBcc:/);
    expect(raw.endsWith("Thanks!")).toBe(true);
    expect(sent!.threadId).toBe("t-1");
  });
  it("sends an Outlook reply to the message, and reports a refusal", async () => {
    const urls: string[] = [];
    const ok = (async (u: string) => { urls.push(u); return json({}); }) as unknown as typeof fetch;
    expect(await sendGraph("tok", { text: "Thanks", threadRef: "AAMk=" }, ok)).toBe(true);
    expect(urls[0]).toContain("/messages/AAMk%3D/reply");
    expect(await sendGraph("tok", { text: "Thanks", threadRef: "x" }, (async () => json({}, false)) as unknown as typeof fetch)).toBe(false);
  });
  it("sends a new Gmail message to several people, with no thread and no header injection, and keeps non-ASCII text intact", async () => {
    let sent: { raw: string; threadId?: string } | null = null;
    const f = (async (_u: string, init?: RequestInit) => { sent = JSON.parse(String(init?.body)); return json({}); }) as unknown as typeof fetch;
    expect(await sendGmailNew("tok", { from: "boss@co.com", to: ["pat@vendor.com", "sam@sup.com"], subject: "Café order\r\nBcc: evil@x.com", text: "Hello, señor" }, f)).toBe(true);
    const raw = Buffer.from(sent!.raw, "base64url").toString();
    expect(raw).toContain("From: boss@co.com");
    expect(raw).toContain("To: pat@vendor.com, sam@sup.com");
    expect(raw).toMatch(/Subject: =\?UTF-8\?B\?/);
    expect(raw).not.toMatch(/\r\nBcc:/);
    expect(sent!.threadId).toBeUndefined();
    const bodyB64 = raw.split("\r\n\r\n")[1].replace(/\r\n/g, "");
    expect(Buffer.from(bodyB64, "base64").toString()).toBe("Hello, señor");
  });
  it("sends a new Outlook message and reports a refusal", async () => {
    let call: { url: string; body: { message: { subject: string; toRecipients: { emailAddress: { address: string } }[] } } } | null = null;
    const ok = (async (u: string, init?: RequestInit) => { call = { url: u, body: JSON.parse(String(init?.body)) }; return json({}); }) as unknown as typeof fetch;
    expect(await sendGraphNew("tok", { to: ["a@b.co", "c@d.co"], subject: "Hi", text: "Body" }, ok)).toBe(true);
    expect(call!.url).toMatch(/\/me\/sendMail$/);
    expect(call!.body.message.toRecipients.map((r) => r.emailAddress.address)).toEqual(["a@b.co", "c@d.co"]);
    expect(await sendGraphNew("tok", { to: ["a@b.co"], subject: "Hi", text: "Body" }, (async () => json({}, false)) as unknown as typeof fetch)).toBe(false);
  });
});
