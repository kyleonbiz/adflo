#!/usr/bin/env node
// Reports spend and clicks and checks the plan's stop rules.
// Usage: node report.mjs --signups <launch-list sign-ups so far> [--pause]
import { readFileSync } from "node:fs";
import { call } from "./lib.mjs";

const cfg = JSON.parse(readFileSync(new URL("./campaign.json", import.meta.url), "utf8"));
const arg = (n) => { const i = process.argv.indexOf(n); return i > -1 ? process.argv[i + 1] : undefined; };
const signups = Number(arg("--signups"));
if (!Number.isFinite(signups)) { console.error("Pass --signups <number> (count from the launch list; see docs/analytics.md)."); process.exit(1); }

const q = `SELECT campaign.id, campaign.name, campaign.status, metrics.impressions, metrics.clicks, metrics.cost_micros, metrics.average_cpc
  FROM campaign WHERE campaign.name = '${cfg.name.replace(/'/g, "\\'")}'`;
const rows = (await call("googleAds:search", { query: q })).results || [];
if (!rows.length) { console.log("Campaign not found. Run create-campaign.mjs --apply first."); process.exit(0); }
const t = rows.reduce((a, r) => ({ imp: a.imp + +r.metrics.impressions, clicks: a.clicks + +r.metrics.clicks, cost: a.cost + +r.metrics.costMicros / 1e6 }), { imp: 0, clicks: 0, cost: 0 });
const status = rows[0].campaign.status;
console.log(`Status ${status} | impressions ${t.imp} | clicks ${t.clicks} | spend $${t.cost.toFixed(2)} | CPC $${(t.clicks ? t.cost / t.clicks : 0).toFixed(2)} | sign-ups ${signups} | cost/sign-up ${signups ? "$" + (t.cost / signups).toFixed(2) : "n/a"}`);

const tripped = [];
if (t.cost >= cfg.stopRules.spendWithNoSignupsUsd && signups === 0) tripped.push(`$${cfg.stopRules.spendWithNoSignupsUsd} spent with no launch-list sign-up`);
if (t.cost >= cfg.totalCapUsd) tripped.push(`total cap $${cfg.totalCapUsd} reached`);
if (!tripped.length) { console.log("No stop rule tripped."); process.exit(0); }
console.log("STOP RULE TRIPPED:\n- " + tripped.join("\n- "));
console.log("Also check by hand: >10 errors a day in Monitoring, or any failing sign-up step.");
if (process.argv.includes("--pause") && status === "ENABLED") {
  await call("campaigns:mutate", { operations: [{ updateMask: "status", update: { resourceName: rows[0].campaign.resourceName || `customers/${process.env.GOOGLE_ADS_CUSTOMER_ID.replace(/-/g, "")}/campaigns/${rows[0].campaign.id}`, status: "PAUSED" } }] });
  console.log("Campaign paused.");
}
