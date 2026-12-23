/**
 * Every scheduled job AdFlo runs (see vercel.json), and how long a silence from it is too long. The Monitoring page reads each one's
 * last recorded run and says plainly when one has stopped, failed, or never started. Jobs that only act for workspaces that switched
 * them on still record a run (with "0 workspaces on"), so a quiet job is not a broken one.
 */
export interface JobSpec {
  /** The name the job records its runs under. */
  job: string;
  /** What the Monitoring page calls it. */
  name: string;
  /** When it runs, in words, for the "has not run yet" message. */
  when: string;
  /** A last run older than this many hours means the schedule is not firing. */
  staleHours: number;
}

const DAY = 36; // a daily job: a missed day plus slack
const WEEKDAYS = 80; // Monday to Friday: the weekend gap (Friday to Monday is 72 hours) plus slack
const WEEKLY = 8 * 24 + 6; // Mondays: a missed week plus slack
const MONTHLY = 35 * 24; // the first days of a month

/** The jobs beyond the four original cleanup jobs, which keep their own checks. */
export const AUTOMATION_JOBS: JobSpec[] = [
  { job: "renewal-reminders", name: "Renewal and expiry emails", when: "daily at 13:07 UTC", staleHours: DAY },
  { job: "invoice-automation", name: "Invoice reminders and recurring invoices", when: "daily at 13:17 UTC", staleHours: DAY },
  { job: "auto-tasks", name: "Automatic follow-up tasks", when: "daily at 12:37 UTC", staleHours: DAY },
  { job: "scheduled-reports", name: "Scheduled reports", when: "daily at 11:47 UTC", staleHours: DAY },
  { job: "launch-invitation", name: "Launch list invitation", when: "daily at 15:00 UTC", staleHours: DAY },
  { job: "trial-nudges", name: "Trial-ending emails", when: "daily at 15:27 UTC", staleHours: DAY },
  { job: "discord-dashboard", name: "Discord dashboard card", when: "daily at 14:23 UTC", staleHours: DAY },
  { job: "facebook-agent", name: "Facebook post drafts and publishing", when: "daily at 14:41 UTC", staleHours: DAY },
  { job: "payment-cutoff", name: "Payment cut-off", when: "daily at 11:37 UTC", staleHours: DAY },
  { job: "payment-reminders", name: "Renewal reminders", when: "daily at 12:47 UTC", staleHours: DAY },
  { job: "vendor-chase", name: "Vendor document chase", when: "weekdays at 14:37 UTC", staleHours: WEEKDAYS },
  { job: "packet-reminders", name: "Packet reminders", when: "weekdays at 14:07 UTC", staleHours: WEEKDAYS },
  { job: "vendor-packets", name: "New vendor packets", when: "weekdays at 13:47 UTC", staleHours: WEEKDAYS },
  { job: "week-ahead", name: "Monday week-ahead email", when: "Mondays at 12:23 UTC", staleHours: WEEKLY },
  { job: "inbox-sync", name: "Inbox mailbox check", when: "daily at 05:43 UTC", staleHours: DAY },
  { job: "license-chase", name: "License renewal reminders to owners", when: "weekdays at 14:27 UTC", staleHours: WEEKDAYS },
  { job: "monthly-billing", name: "Monthly billing drafts", when: "the 1st to 3rd of each month at 10:17 UTC", staleHours: MONTHLY },
];
