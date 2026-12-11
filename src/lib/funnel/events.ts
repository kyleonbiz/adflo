/** The public steps before sign-up that are counted. Each is only "this happened today": no cookie, address or identifier is kept. */
export const FUNNEL_EVENTS = ["visit", "demo_open", "signup_view"] as const;
export type FunnelEvent = (typeof FUNNEL_EVENTS)[number];

export const isFunnelEvent = (v: unknown): v is FunnelEvent => typeof v === "string" && (FUNNEL_EVENTS as readonly string[]).includes(v);

export interface FunnelInput {
  /** Summed daily counters for the window. */
  counts: Partial<Record<FunnelEvent, number>>;
  /** Self-serve trials started in the window. */
  trialsStarted: number;
  /** Of those, trials where the owner has added at least one document or record of their own. */
  addedRecords: number;
  /** Of those, trials that now pay. */
  paid: number;
}

export interface FunnelStep { key: string; label: string; count: number; /** Share of the step before it, 0 to 100; null for the first step or when the step before is zero. */ pctOfPrevious: number | null }

/** The funnel in order, each step with its share of the one before. Pure. */
export function buildFunnel(i: FunnelInput): FunnelStep[] {
  const rows: [string, string, number][] = [
    ["visit", "Visited the website", i.counts.visit ?? 0],
    ["demo_open", "Opened the live demo", i.counts.demo_open ?? 0],
    ["signup_view", "Viewed the sign-up page", i.counts.signup_view ?? 0],
    ["trial", "Started a free trial", i.trialsStarted],
    ["records", "Added their own records", i.addedRecords],
    ["paid", "Subscribed", i.paid],
  ];
  return rows.map(([key, label, count], idx) => {
    const prev = idx ? rows[idx - 1][2] : 0;
    return { key, label, count, pctOfPrevious: idx && prev > 0 ? Math.min(100, Math.round((count / prev) * 100)) : null };
  });
}
