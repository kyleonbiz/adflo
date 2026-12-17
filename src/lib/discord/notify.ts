import "server-only";
import { toEmbed, type DiscordChannel, type DiscordEvent } from "./events";

/** Where staff notices go when a channel has no webhook of its own: DISCORD_WEBHOOK_URL. Unset (and no channel webhook) means nothing is sent. */
export const DISCORD_WEBHOOK_ENV = "DISCORD_WEBHOOK_URL";

/** One webhook per staff channel. Each is optional: a channel without its own falls back to DISCORD_WEBHOOK_URL. */
export const CHANNEL_WEBHOOK_ENV: Record<DiscordChannel, string> = {
  signups: "DISCORD_WEBHOOK_SIGNUPS",
  requests: "DISCORD_WEBHOOK_REQUESTS",
  support: "DISCORD_WEBHOOK_SUPPORT",
  trials: "DISCORD_WEBHOOK_TRIALS",
  payments: "DISCORD_WEBHOOK_PAYMENTS",
};

export const WEBHOOK = /^https:\/\/(?:discord\.com|discordapp\.com)\/api\/webhooks\/\d+\/[\w-]+/;

/**
 * Posts one event to the staff Discord channel. Never throws and never delays the caller for long (5 seconds at most):
 * a sign-up, payment or webhook must not fail because Discord is down. Failures are logged without any personal details.
 */
export async function notifyStaff(event: DiscordEvent): Promise<void> {
  const envName = CHANNEL_WEBHOOK_ENV[event.channel];
  const url = (process.env[envName]?.trim() || process.env[DISCORD_WEBHOOK_ENV]?.trim()) ?? "";
  if (!url) return;
  if (!WEBHOOK.test(url)) {
    console.error(`${envName} (or ${DISCORD_WEBHOOK_ENV}) is not a Discord webhook address; no message sent.`);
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
