import "server-only";
import { toEmbed, type DiscordEvent } from "./events";

/** Where staff notices go: a Discord channel webhook, set as DISCORD_WEBHOOK_URL. Unset means nothing is sent. */
export const DISCORD_WEBHOOK_ENV = "DISCORD_WEBHOOK_URL";

const WEBHOOK = /^https:\/\/(?:discord\.com|discordapp\.com)\/api\/webhooks\/\d+\/[\w-]+/;

/**
 * Posts one event to the staff Discord channel. Never throws and never delays the caller for long (5 seconds at most):
 * a sign-up, payment or webhook must not fail because Discord is down. Failures are logged without any personal details.
 */
export async function notifyStaff(event: DiscordEvent): Promise<void> {
  const url = process.env[DISCORD_WEBHOOK_ENV]?.trim();
  if (!url) return;
  if (!WEBHOOK.test(url)) {
    console.error(`${DISCORD_WEBHOOK_ENV} is not a Discord webhook address; no message sent.`);
    return;
  }
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", "user-agent": "AdFlo-notices/1.0" },
      body: JSON.stringify({ username: "AdFlo", embeds: [toEmbed(event)], allowed_mentions: { parse: [] } }),
      signal: AbortSignal.timeout(5_000),
    });
    if (!res.ok) console.error(`Discord notice failed: HTTP ${res.status}`);
  } catch (err) {
    console.error("Discord notice failed:", err instanceof Error ? err.name : "unknown error");
  }
}
