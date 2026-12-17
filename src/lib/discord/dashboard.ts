import { COLORS, type DiscordEvent, type DiscordField } from "./events";

/** The numbers on the dashboard card. Counts only: no names or addresses. */
export interface DashboardStats {
  openSupport: number;
  trialsActive: number;
  trialsEndingWeek: number;
  signupsWeek: number;
  launchListTotal: number;
  payingClients: number;
  invoicesPaidWeek: number;
  paymentsDeclinedWeek: number;
  subscriptionsEndedWeek: number;
}

/** The card the daily job keeps up to date in the #dashboard channel. Pure: the same stats always give the same card. */
export function dashboardCard(s: DashboardStats, now: Date): DiscordEvent {
  const row = (name: string, value: number): DiscordField => ({ name, value: String(value), inline: true });
  return {
    channel: "signups",
    title: "AdFlo dashboard",
    description: `Last 7 days unless marked otherwise. Updated ${now.toISOString().replace("T", " ").slice(0, 16)} UTC.`,
    color: COLORS.signup,
    fields: [
      row("Open support requests", s.openSupport),
      row("Trials running", s.trialsActive),
      row("Trials ending in 7 days", s.trialsEndingWeek),
      row("New sign-ups this week", s.signupsWeek),
      row("Launch list (all time)", s.launchListTotal),
      row("Paying clients", s.payingClients),
      row("Invoices paid this week", s.invoicesPaidWeek),
      row("Payments declined this week", s.paymentsDeclinedWeek),
      row("Subscriptions ended this week", s.subscriptionsEndedWeek),
    ],
  };
}
