/**
 * The Discord messages AdFlo posts to staff: one embed per event. Pure (no I/O), so the wording and the field limits are testable.
 * Discord rejects overlong fields, so every value is cut to its limit here.
 */

export interface DiscordField { name: string; value: string; inline?: boolean }
/** Which staff channel a notice goes to. Each has its own webhook variable (see notify.ts). */
export type DiscordChannel = "signups" | "requests" | "support" | "trials" | "payments";
export interface DiscordEvent { channel: DiscordChannel; title: string; description?: string; color: number; fields?: DiscordField[] }

export const COLORS = {
  signup: 0x2ecc71, // new people: trials, sign-ups, confirmed email
  request: 0x3498db, // requests for information or partnership
  support: 0xe67e22, // support tickets and replies
  trial: 0x9b59b6, // trial timing
  money: 0xe74c3c, // missed payments, subscription ends
} as const;

const TITLE = 256;
const DESC = 4000;
const FIELD_NAME = 256;
const FIELD_VALUE = 1024;
const FIELDS_MAX = 25;

const cut = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s);
const clean = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();
const field = (name: string, value: string | null | undefined, inline = false): DiscordField | null => {
  const v = clean(value);
  return v ? { name: cut(name, FIELD_NAME), value: cut(v, FIELD_VALUE), inline } : null;
};
const fields = (...f: (DiscordField | null)[]): DiscordField[] => f.filter((x): x is DiscordField => !!x).slice(0, FIELDS_MAX);

/** Turns an event into the JSON Discord expects for one embed. */
export function toEmbed(e: DiscordEvent, now = new Date()) {
  return {
    title: cut(clean(e.title), TITLE),
    ...(e.description ? { description: cut(e.description, DESC) } : {}),
    color: e.color,
    ...(e.fields?.length ? { fields: e.fields.slice(0, FIELDS_MAX) } : {}),
    timestamp: now.toISOString(),
  };
}

export const trialStarted = (d: { company: string; name: string; email: string; endsOn: string }): DiscordEvent => ({
  title: "New free trial",
  channel: "signups",
  color: COLORS.signup,
  fields: fields(field("Company", d.company, true), field("Owner", d.name, true), field("Email", d.email), field("Trial ends", d.endsOn, true)),
});

export const emailConfirmed = (d: { email: string }): DiscordEvent => ({
  title: "Email confirmed",
  description: "Someone followed the confirmation link in their email.",
  channel: "signups",
  color: COLORS.signup,
  fields: fields(field("Email", d.email)),
});

export const launchListSignup = (d: { email: string; name: string; role: string }): DiscordEvent => ({
  title: "Launch list sign-up",
  channel: "signups",
  color: COLORS.signup,
  fields: fields(field("Name", d.name, true), field("Role", d.role, true), field("Email", d.email)),
});

export const demoRequested = (d: { name: string; email: string; company: string; size: string }): DiscordEvent => ({
  title: "Demo requested",
  channel: "requests",
  color: COLORS.request,
  fields: fields(field("Company", d.company, true), field("Size", d.size, true), field("Name", d.name, true), field("Email", d.email)),
});

export const partnerRequested = (d: { name: string; email: string; organization: string; type: string }): DiscordEvent => ({
  title: "Partner inquiry",
  channel: "requests",
  color: COLORS.request,
  fields: fields(field("Organization", d.organization, true), field("Type", d.type, true), field("Name", d.name, true), field("Email", d.email)),
});

export const supportOpened = (d: { ticketNo: string; subject: string; who: string; category?: string }): DiscordEvent => ({
  title: `New support request ${d.ticketNo}`,
  description: cut(clean(d.subject), 500),
  channel: "support",
  color: COLORS.support,
  fields: fields(field("From", d.who, true), field("Category", d.category, true)),
});

export const supportReplied = (d: { ticketNo: string; subject: string; who: string }): DiscordEvent => ({
  title: `Client replied on ${d.ticketNo}`,
  description: cut(clean(d.subject), 500),
  channel: "support",
  color: COLORS.support,
  fields: fields(field("From", d.who, true)),
});

export const trialEnding = (d: { company: string; owner: string; endsOn: string; daysLeft: number }): DiscordEvent => ({
  title: "Trial ending soon",
  description: `${d.company}'s trial ends ${d.endsOn} (${d.daysLeft === 1 ? "1 day" : `${d.daysLeft} days`} left). The owner has been emailed.`,
  channel: "trials",
  color: COLORS.trial,
  fields: fields(field("Owner", d.owner, true)),
});

export const trialEnded = (d: { company: string; owner: string; endedOn: string }): DiscordEvent => ({
  title: "Trial ended",
  description: `${d.company}'s trial ended ${d.endedOn} without a subscription. The owner has been emailed a way to continue.`,
  channel: "trials",
  color: COLORS.trial,
  fields: fields(field("Owner", d.owner, true)),
});

export const paymentDeclined = (d: { company: string; amount: string; attempt: number; nextTry?: string | null }): DiscordEvent => ({
  title: "Payment declined",
  description: `${d.company}: a payment of ${d.amount} was declined (attempt ${d.attempt}).`,
  channel: "payments",
  color: COLORS.money,
  fields: fields(field("Next try", d.nextTry, true)),
});

export const paymentReceived = (d: { company: string; amount: string; plan?: string }): DiscordEvent => ({
  title: "Payment received",
  description: `${d.company} paid ${d.amount}${d.plan ? ` (${d.plan})` : ""}.`,
  channel: "payments",
  color: COLORS.signup,
});

export const cancellationRequested = (d: { company: string; endsOn: string | null }): DiscordEvent => ({
  title: "Cancellation requested",
  description: `${d.company} has cancelled. Access continues${d.endsOn ? ` until ${d.endsOn}` : " to the end of the paid period"}.`,
  channel: "payments",
  color: COLORS.money,
});

export const subscriptionStarted = (d: { company: string; plan?: string }): DiscordEvent => ({
  title: "New paid subscription",
  description: `${d.company} subscribed${d.plan ? ` to ${d.plan}` : ""}.`,
  channel: "payments",
  color: COLORS.signup,
});

export const subscriptionEnded = (d: { company: string }): DiscordEvent => ({
  title: "Subscription cancelled",
  description: `${d.company}'s subscription has ended.`,
  channel: "payments",
  color: COLORS.money,
});

/** Formats Stripe's amount in minor units (cents) as money, e.g. 4900 usd -> "$49.00". */
export function formatMoney(minor: number, currency: string): string {
  const code = (currency || "usd").toUpperCase();
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: code }).format(minor / 100);
  } catch {
    return `${(minor / 100).toFixed(2)} ${code}`;
  }
}
