/** The public steps before sign-up that are counted. Each is only "this happened today": no cookie, address or identifier is kept. */
export const FUNNEL_STEPS = ["visit", "demo_open", "signup_view"] as const;

/** Which website button was pressed, counted the same anonymous way. The label is what the Control center shows. */
export const BUTTON_LABELS = {
  cta_hero: "Hero: Reserve your free trial",
  cta_demo: "Hero: Watch the demo",
  cta_nav: "Top bar: Reserve your trial",
  cta_band: "Page bands and closing section: Reserve your free trial",
  cta_tour: "Product tour: Reserve your free trial",
  cta_pricing_standard: "Pricing: AdFlo Standard",
  cta_pricing_ai: "Pricing: AdFlo AI",
  cta_sticky: "Phone bar: Reserve your free trial",
  cta_sales: "Talk to sales and custom quote",
} as const;
export type ButtonEvent = keyof typeof BUTTON_LABELS;
export const BUTTON_EVENTS = Object.keys(BUTTON_LABELS) as ButtonEvent[];

export const FUNNEL_EVENTS = [...FUNNEL_STEPS, ...BUTTON_EVENTS] as const;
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

export interface ButtonClicks { key: ButtonEvent; label: string; count: number }

/** The button counters in the order of the most pressed first. Buttons nobody pressed are listed with 0. Pure. */
export function buildButtonClicks(counts: Partial<Record<string, number>>): ButtonClicks[] {
  return BUTTON_EVENTS.map((key) => ({ key, label: BUTTON_LABELS[key], count: counts[key] ?? 0 })).sort((a, b) => b.count - a.count);
}
