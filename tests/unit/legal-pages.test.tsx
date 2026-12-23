// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

vi.mock("server-only", () => ({}));
const h = vi.hoisted(() => ({ rows: [] as Record<string, unknown>[], asked: [] as string[], noDb: false, fail: false }));
vi.mock("@/lib/supabase/server", () => ({
  createServiceSupabase: () => (h.noDb ? null : {
    from: (t: string) => ({ select: () => ({ eq: (_c: string, title: string) => ({ limit: async () => { h.asked.push(`${t}:${title}`); if (h.fail) throw new Error("x"); return { data: h.rows.filter((r) => r.title === title) }; } }) }) }),
  }),
}));
vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("NOT_FOUND"); } }));

import { LegalPage } from "@/components/legal/legal-page";
import LegalDocumentPage from "@/app/terms/[slug]/page";
import PrivacyPage from "@/app/privacy/page";
import { LEGAL_DOCS, legalDoc, pickEffective } from "@/lib/legal/documents";
import { loadLegalDocument } from "@/lib/legal/load";
import sitemap from "@/app/sitemap";

const BODY = "# Terms of Service\n\nThese terms apply when you use AdFlo.\n\n## 1. Using AdFlo\n\n- Keep your sign-in private.\n- Do not misuse the service.";
const row = (title: string, version: number, effective: string, body = BODY) => ({ title, version, body, effective_date: effective });

beforeEach(() => { h.rows = []; h.asked = []; h.noDb = false; h.fail = false; });

describe("pickEffective", () => {
  it("shows the newest version that has taken effect, not one dated in the future, and ignores empty text", () => {
    const rows = [{ version: 1, body: BODY, effective_date: "2026-11-01" }, { version: 2, body: BODY, effective_date: "2026-12-01" }, { version: 3, body: BODY, effective_date: "2027-01-01" }, { version: 4, body: "x", effective_date: "2026-11-02" }];
    expect(pickEffective(rows, "2026-12-15")?.version).toBe(2);
    expect(pickEffective(rows, "2026-11-15")?.version).toBe(1);
    expect(pickEffective(rows, "2026-10-01")).toBeNull();
    expect(pickEffective([], "2026-12-01")).toBeNull();
  });
});

describe("loadLegalDocument", () => {
  it("reads only the listed documents, by exact title, and returns the effective version", async () => {
    h.rows = [row("Terms of Service", 1, "2026-11-30"), row("Terms of Service", 2, "2999-01-01"), row("Internal draft", 1, "2026-11-30")];
    const doc = await loadLegalDocument("terms", "2026-12-01");
    expect(doc).toMatchObject({ title: "Terms of Service", version: 1, effectiveOn: "2026-11-30" });
    expect(h.asked).toEqual(["agreement_templates:Terms of Service"]);
    expect(await loadLegalDocument("internal-draft", "2026-12-01")).toBeNull();
    expect(h.asked).toHaveLength(1); // an unlisted name never reaches the database
  });

  it("is null when the database is not connected, errors, or the document is unpublished", async () => {
    h.noDb = true;
    expect(await loadLegalDocument("terms")).toBeNull();
    h.noDb = false; h.fail = true;
    expect(await loadLegalDocument("terms")).toBeNull();
    h.fail = false;
    expect(await loadLegalDocument("terms")).toBeNull();
  });
});

describe("the privacy page", () => {
  const POLICY = `# Privacy Policy\n\n${"We keep what you give us private and use it only to run AdFlo. ".repeat(8)}\n\n## 1. What we collect\n\n- Your account details.`;

  it("shows the Privacy Policy published in the Control center, with its version and date, and no link to itself", async () => {
    h.rows = [row("Privacy Policy", 3, "2026-11-30", POLICY), row("Privacy Policy", 4, "2999-01-01", POLICY)];
    render(await PrivacyPage());
    expect(h.asked).toEqual(["agreement_templates:Privacy Policy"]);
    expect(screen.getByText(/Version 3 · Effective November 30, 2026/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "1. What we collect" })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Legal documents" })).not.toHaveTextContent("Privacy Policy");
  });

  it("built-in policy mentions Google ad measurement only when the ad tag is configured", async () => {
    vi.stubEnv("NEXT_PUBLIC_GTM_ID", "off");
    render(await PrivacyPage());
    expect(screen.queryByText(/Advertising and analytics measurement/)).toBeNull();
    expect(screen.getByText(/does not use advertising cookies/)).toBeInTheDocument();
    cleanup();
    vi.stubEnv("NEXT_PUBLIC_GOOGLE_ADS_ID", "AW-1234567890");
    vi.stubEnv("NEXT_PUBLIC_GOOGLE_ADS_LAUNCH_LABEL", "abcDEF123");
    render(await PrivacyPage());
    expect(screen.getByText(/Advertising and analytics measurement/)).toBeInTheDocument();
    expect(screen.getByText(/Ad cookie choices/)).toBeInTheDocument();
    vi.unstubAllEnvs();
  });

  it("falls back to the policy built into the app when nothing real is published (no database, none, or a placeholder)", async () => {
    for (const setup of [() => { h.noDb = true; }, () => { h.rows = []; }, () => { h.rows = [row("Privacy Policy", 1, "2026-11-20", "# Privacy Policy\n\nThe privacy policy will be added here.")]; }]) {
      h.noDb = false; h.rows = [];
      setup();
      const { unmount } = render(await PrivacyPage());
      expect(screen.getByRole("heading", { level: 1, name: "Privacy Policy" })).toBeInTheDocument();
      expect(screen.getByText(/1\. Information we collect/)).toBeInTheDocument();
      unmount();
    }
  });
});

describe("the pages", () => {
  it("shows the published text with its version and date, headings and lists, and links to the other documents", () => {
    render(<LegalPage title="Terms of Service" doc={{ title: "Terms of Service", version: 1, effectiveOn: "2026-11-30", body: BODY }} current="terms" />);
    expect(screen.getByRole("heading", { level: 1, name: "Terms of Service" })).toBeInTheDocument();
    expect(screen.getByText(/Version 1 · Effective November 30, 2026/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "1. Using AdFlo" })).toBeInTheDocument();
    expect(screen.getByText("Keep your sign-in private.")).toBeInTheDocument();
    const nav = screen.getByRole("navigation", { name: "Legal documents" });
    expect(nav).toHaveTextContent("Subscription & Billing Terms");
    expect(nav).toHaveTextContent("Privacy Policy");
    expect(nav).not.toHaveTextContent("Terms of Service"); // not a link to itself
    expect(screen.getByRole("link", { name: "Subscription & Billing Terms" })).toHaveAttribute("href", "/terms/subscription-billing");
  });

  it("says plainly, with a way to ask, when a document is not published", () => {
    render(<LegalPage title="Terms of Service" doc={null} current="terms" />);
    expect(screen.getByRole("status")).toHaveTextContent("not available to read online right now");
    expect(screen.getByRole("link", { name: "support@adflo.pro" })).toHaveAttribute("href", "mailto:support@adflo.pro");
  });

  it("an unknown address is a 404, and so is the terms address under the slug route", async () => {
    await expect(LegalDocumentPage({ params: Promise.resolve({ slug: "internal-draft" }) } as never)).rejects.toThrow("NOT_FOUND");
    await expect(LegalDocumentPage({ params: Promise.resolve({ slug: "terms" }) } as never)).rejects.toThrow("NOT_FOUND");
  });

  it("every listed document has a title that matches its agreement template, and /terms is in the sitemap", () => {
    expect(LEGAL_DOCS.map((d) => d.title)).toEqual(["Terms of Service", "Subscription & Billing Terms", "Acceptable Use Policy", "AI Disclosure", "Data Processing Agreement", "Email Consent & CAN-SPAM Notice"]);
    expect(legalDoc("subscription-billing")?.title).toBe("Subscription & Billing Terms");
    expect(sitemap().map((s) => s.url)).toContain("https://www.adflo.pro/terms");
  });
});
