import { describe, expect, it, vi } from "vitest";
import { dashboardCard, type DashboardStats } from "@/lib/discord/dashboard";

vi.mock("server-only", () => ({}));

const stats: DashboardStats = { openSupport: 2, trialsActive: 5, trialsEndingWeek: 1, signupsWeek: 4, launchListTotal: 120, payingClients: 3, invoicesPaidWeek: 3, paymentsDeclinedWeek: 1, subscriptionsEndedWeek: 0 };

describe("dashboard card", () => {
  it("shows every number in order with its label", () => {
    const card = dashboardCard(stats, new Date("2027-01-02T14:23:00Z"));
    expect(card.title).toBe("AdFlo dashboard");
    expect(card.description).toContain("2027-01-02 14:23 UTC");
    expect(card.fields?.map((f) => `${f.name}=${f.value}`)).toEqual([
      "Open support requests=2", "Trials running=5", "Trials ending in 7 days=1", "New sign-ups this week=4",
      "Launch list (all time)=120", "Paying clients=3", "Invoices paid this week=3", "Payments declined this week=1", "Subscriptions ended this week=0",
    ]);
  });

  it("stays within Discord's field count", () => {
    expect(dashboardCard(stats, new Date()).fields!.length).toBeLessThanOrEqual(25);
  });
});
