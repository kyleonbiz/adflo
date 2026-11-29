/** "60, 30, 7" as a list of days before a date, largest first, or the reason it cannot be used. */
export function parseReminderDays(text: string): { days: number[]; error?: string } {
  const parts = text.split(",").map((p) => p.trim()).filter(Boolean);
  if (parts.length === 0) return { days: [], error: "Add at least one reminder, like 30, 7" };
  const days = parts.map(Number);
  if (days.some((n) => !Number.isInteger(n) || n < 1 || n > 730)) return { days: [], error: "Reminders are whole numbers of days from 1 to 730, like 30, 7" };
  if (days.length > 8) return { days: [], error: "Use at most 8 reminders" };
  return { days: [...new Set(days)].sort((a, b) => b - a) };
}
