#!/usr/bin/env node
// Builds the pre-launch Search campaign from campaign.json. Default is a DRY RUN that only validates and prints.
// With --apply it creates everything PAUSED. You enable it in the Google Ads UI after reviewing.
import { readFileSync } from "node:fs";
import { call, env } from "./lib.mjs";

const cfg = JSON.parse(readFileSync(new URL("./campaign.json", import.meta.url), "utf8"));
const apply = process.argv.includes("--apply");

// ---- validation (runs offline) ----
const errs = [];
const days = cfg.durationDays, budget = cfg.dailyBudgetUsd;
if (budget * days > cfg.totalCapUsd) errs.push(`Budget ${budget}/day x ${days} days = ${budget * days} exceeds cap ${cfg.totalCapUsd}`);
cfg.headlines.forEach((h) => h.length > 30 && errs.push(`Headline over 30 chars (${h.length}): ${h}`));
cfg.descriptions.forEach((d) => d.length > 90 && errs.push(`Description over 90 chars (${d.length}): ${d}`));
if (cfg.headlines.length < 3 || cfg.headlines.length > 15) errs.push("Need 3-15 headlines");
if (cfg.descriptions.length < 2 || cfg.descriptions.length > 4) errs.push("Need 2-4 descriptions");
const banned = /administrative management platform|business administrative services|guaranteed|certified|legally compliant/i;
[...cfg.headlines, ...cfg.descriptions].forEach((t) => banned.test(t) && errs.push(`Banned wording in: ${t}`));
if (errs.length) { console.error("Config problems:\n- " + errs.join("\n- ")); process.exit(1); }

const fmt = (d) => d.toISOString().slice(0, 10).replace(/-/g, "");
const start = new Date(); start.setUTCDate(start.getUTCDate() + 1);
const end = new Date(start); end.setUTCDate(end.getUTCDate() + days);

const { customerId } = apply ? env() : { customerId: "CUSTOMER_ID" };
const c = (r) => `customers/${customerId}/${r}`;
const ops = [
  { campaignBudgetOperation: { create: { resourceName: c("campaignBudgets/-1"), name: `${cfg.name} budget ${Date.now()}`, amountMicros: String(budget * 1e6), deliveryMethod: "STANDARD", explicitlyShared: false } } },
  { campaignOperation: { create: {
    resourceName: c("campaigns/-2"), name: cfg.name, status: "PAUSED", advertisingChannelType: "SEARCH",
    campaignBudget: c("campaignBudgets/-1"), startDate: fmt(start), endDate: fmt(end),
    manualCpc: { enhancedCpcEnabled: false },
    networkSettings: { targetGoogleSearch: true, targetSearchNetwork: false, targetContentNetwork: false },
    geoTargetTypeSetting: { positiveGeoTargetType: "PRESENCE" },
    containsEuPoliticalAdvertising: "DOES_NOT_CONTAIN_EU_POLITICAL_ADVERTISING",
  } } },
  ...cfg.geoTargetConstants.map((g) => ({ campaignCriterionOperation: { create: { campaign: c("campaigns/-2"), location: { geoTargetConstant: g } } } })),
  { campaignCriterionOperation: { create: { campaign: c("campaigns/-2"), language: { languageConstant: cfg.language } } } },
  ...cfg.negativeKeywords.map((k) => ({ campaignCriterionOperation: { create: { campaign: c("campaigns/-2"), negative: true, keyword: { text: k, matchType: "BROAD" } } } })),
  { adGroupOperation: { create: { resourceName: c("adGroups/-3"), name: "Licenses, insurance and equipment", campaign: c("campaigns/-2"), status: "ENABLED", type: "SEARCH_STANDARD", cpcBidMicros: "2500000" } } },
  ...cfg.keywords.map((k) => ({ adGroupCriterionOperation: { create: { adGroup: c("adGroups/-3"), status: "ENABLED", keyword: { text: k.text, matchType: k.match } } } })),
  { adGroupAdOperation: { create: { adGroup: c("adGroups/-3"), status: "PAUSED", ad: {
    finalUrls: [cfg.finalUrl],
    responsiveSearchAd: { headlines: cfg.headlines.map((text) => ({ text })), descriptions: cfg.descriptions.map((text) => ({ text })) },
  } } } },
];

console.log(`${cfg.name}\n  $${budget}/day for ${days} days (max $${budget * days}), ${fmt(start)} to ${fmt(end)}\n  ${cfg.keywords.length} keywords, ${cfg.negativeKeywords.length} negatives, ${cfg.headlines.length} headlines\n  -> ${cfg.finalUrl}`);
if (!apply) { console.log("\nDRY RUN: config is valid. Nothing was sent. Re-run with --apply to create it (paused)."); process.exit(0); }
const res = await call("googleAds:mutate", { mutateOperations: ops });
console.log("\nCreated (PAUSED). Review in Google Ads, set billing/credit, then enable.\n", JSON.stringify(res.mutateOperationResponses?.[1], null, 1));
