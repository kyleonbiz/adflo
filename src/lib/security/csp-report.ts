/**
 * What a browser sends when the policy would have blocked something, reduced to what is worth logging. Reports come from
 * anyone who can reach the endpoint, so everything here is capped and shortened, and nothing private is kept: page addresses
 * lose their query and any path part that could be an id or a secret link, and blocked addresses keep only the host.
 */
export interface CspSummary { directive: string; blocked: string; page: string; source: string; line: number | null; disposition: string }

const MAX = 120;
const text = (v: unknown, max = MAX) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, max) : "");

/** `/invoice/abc123…` becomes `/invoice/:id`: only plain lowercase words stay, so tokens and ids never reach the log. */
export function safePage(url: unknown): string {
  const raw = text(url, 400);
  if (!raw) return "";
  try {
    const path = new URL(raw, "https://placeholder.invalid").pathname;
    return path.split("/").map((seg, i) => (i === 0 || /^[a-z][a-z-]{0,30}$/.test(seg) || seg === "" ? seg : ":id")).join("/").slice(0, MAX);
  } catch {
    return "";
  }
}

/** A blocked address becomes `https://host`; the special values (inline, eval, data, blob...) stay as they are. */
export function safeBlocked(value: unknown): string {
  const raw = text(value, 400);
  if (!raw) return "";
  if (/^[a-z-]+$/i.test(raw)) return raw.toLowerCase();
  if (/^(data|blob|about):/i.test(raw)) return raw.split(":")[0].toLowerCase();
  try {
    const u = new URL(raw);
    return `${u.protocol}//${u.host}`.slice(0, MAX);
  } catch {
    return "";
  }
}

function one(body: unknown): CspSummary | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  // Two spellings: the older report-uri one (hyphenated) and the Reporting API one (camelCase).
  const directive = text(b["effective-directive"] ?? b.effectiveDirective ?? b["violated-directive"] ?? b.violatedDirective, 40).split(" ")[0];
  if (!directive) return null;
  const line = b["line-number"] ?? b.lineNumber;
  return {
    directive,
    blocked: safeBlocked(b["blocked-uri"] ?? b.blockedURL ?? b.blockedUri),
    page: safePage(b["document-uri"] ?? b.documentURL ?? b.documentUri),
    source: safeBlocked(b["source-file"] ?? b.sourceFile),
    line: typeof line === "number" && Number.isFinite(line) ? Math.trunc(line) : null,
    disposition: text(b.disposition, 10) || "report",
  };
}

/** Summaries from either report format. At most 10 per request; anything that is not a violation report is dropped. */
export function summarizeReports(raw: unknown): CspSummary[] {
  const items: unknown[] = Array.isArray(raw)
    ? raw.filter((r) => r && typeof r === "object" && (r as { type?: unknown }).type === "csp-violation").map((r) => (r as { body?: unknown }).body)
    : raw && typeof raw === "object" && "csp-report" in raw ? [(raw as Record<string, unknown>)["csp-report"]] : [];
  return items.slice(0, 10).map(one).filter((s): s is CspSummary => s !== null);
}
