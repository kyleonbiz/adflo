import { describe, expect, it } from "vitest";
import { MAX_ATTACHMENT_BYTES, attachmentName, documentEmail, parseRecipients, sendProblem } from "@/lib/mail/send-document";

describe("parseRecipients", () => {
  it("splits on commas, semicolons and spaces, and drops repeats", () => {
    expect(parseRecipients("a@x.com, b@y.org; A@X.com c@z.io").ok).toEqual(["a@x.com", "b@y.org", "c@z.io"]);
  });
  it("lists what is not an address", () => {
    expect(parseRecipients("a@x.com nope").bad).toEqual(["nope"]);
    expect(parseRecipients("").ok).toEqual([]);
  });
});

describe("attachmentName", () => {
  it("accepts what AdFlo makes and sets the type", () => {
    expect(attachmentName("invoice-1.pdf")).toEqual({ name: "invoice-1.pdf", contentType: "application/pdf" });
    expect(attachmentName("report.CSV")?.contentType).toBe("text/csv");
    expect(attachmentName("calendar.ics")?.contentType).toBe("text/calendar");
  });
  it("refuses other types, empty names and strips folders", () => {
    expect(attachmentName("run.exe")).toBeNull();
    expect(attachmentName(".pdf")).toBeNull();
    expect(attachmentName("noext")).toBeNull();
    expect(attachmentName("../../etc/a.pdf")?.name).toBe("a.pdf");
  });
});

describe("sendProblem", () => {
  const ok = { to: "a@x.com", fileName: "a.pdf", size: 100 };
  it("passes a good send", () => expect(sendProblem(ok)).toBe(""));
  it("catches each problem", () => {
    expect(sendProblem({ ...ok, to: "" })).toMatch(/Enter the email/);
    expect(sendProblem({ ...ok, to: "bad" })).toMatch(/not an email/);
    expect(sendProblem({ ...ok, to: "a@x.com b@x.com c@x.com d@x.com e@x.com f@x.com" })).toMatch(/5 people/);
    expect(sendProblem({ ...ok, fileName: "a.exe" })).toMatch(/cannot be sent/);
    expect(sendProblem({ ...ok, size: 0 })).toMatch(/nothing/);
    expect(sendProblem({ ...ok, size: MAX_ATTACHMENT_BYTES + 1 })).toMatch(/too large/);
  });
});

describe("documentEmail", () => {
  it("names the sender and business, keeps the note, and escapes it in the HTML", () => {
    const m = documentEmail({ senderName: "Sam", business: "Acme Co", title: "Invoice INV-1", fileName: "inv.pdf", note: "Thanks <b>so</b> much" });
    expect(m.subject).toBe("Invoice INV-1 from Acme Co");
    expect(m.text).toContain("Sam at Acme Co sent you");
    expect(m.text).toContain("Thanks <b>so</b> much");
    expect(m.html).not.toContain("<b>so</b>");
  });
  it("cannot add headers through the title", () => {
    expect(documentEmail({ senderName: "S", business: "", title: "Hi\r\nBcc: x@y.com", fileName: "a.pdf" }).subject).not.toMatch(/[\r\n]/);
  });
});
