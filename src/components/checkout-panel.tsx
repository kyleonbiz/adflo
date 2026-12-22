"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SEAT_PRICE_CENTS, TIERS } from "@/lib/control/tiers";

type Interval = "month" | "year";
type Edition = "standard" | "ai";

const [AI_PLAN, STANDARD_PLAN] = TIERS;
const EDITIONS: Record<Edition, { plan: (typeof TIERS)[number]; name: string; text: string }> = {
  standard: { plan: STANDARD_PLAN, name: "Standard", text: "The complete administrative platform, without AI assistance." },
  ai: { plan: AI_PLAN, name: "AI", text: "Everything in Standard, plus Addy, the built-in assistant." },
};
const usd = (cents: number) => `$${(cents / 100).toLocaleString("en-US")}`;
const BASE_INCLUDED = [
  "E-Files, licenses, insurance and vendors",
  "Invoices, projects, forms and signing",
  "Tools, vehicles and equipment records",
];
const includedFor = (e: Edition) => e === "ai"
  ? [...BASE_INCLUDED, "Addy, your AI assistant (you approve every change)", `${AI_PLAN.limits.storageGb} GB storage and priority support`]
  : [...BASE_INCLUDED, "Reporting, dashboards and activity history", `${STANDARD_PLAN.limits.storageGb} GB storage`];

/** Pay to continue after the free trial: pick monthly or yearly, then go to Stripe's secure checkout. Payment sets up the workspace. */
export function CheckoutPanel({ expired, workspace = false }: { expired: boolean; workspace?: boolean }) {
  const [interval, setInterval] = useState<Interval>("month");
  const [edition, setEdition] = useState<Edition>("ai");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function start() {
    setBusy(true); setMessage("");
    try {
      const res = await fetch("/api/billing/checkout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ interval, plan: edition }) });
      const body = await res.json().catch(() => null);
      if (res.ok && body?.data?.url) { window.location.assign(body.data.url as string); return; }
      setMessage(body?.error?.message ?? "Something went wrong. Try again.");
    } catch { setMessage("Could not reach the server. Try again."); }
    setBusy(false);
  }

  const plan = EDITIONS[edition].plan;
  const price = interval === "year" ? plan.limits.annualCents : plan.limits.priceCents;
  const per = interval === "year" ? "year" : "month";

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">
        {expired
          ? workspace ? "Your free trial has ended. Your records are read-only until you subscribe. Nothing was deleted." : "Your free trial has ended and your account is paused. Nothing was deleted."
          : "Keep going with AdFlo any time."}{" "}
        {workspace ? "Subscribing keeps your workspace and records exactly as they are." : "Subscribe and we set up your own workspace right away."}
      </p>
      <div role="radiogroup" aria-label="Edition" className="grid gap-2 sm:grid-cols-2">
        {(Object.keys(EDITIONS) as Edition[]).map((e) => (
          <button key={e} type="button" role="radio" aria-checked={edition === e} onClick={() => setEdition(e)}
            className={`rounded-xl border p-3 text-left text-sm transition ${edition === e ? "border-primary bg-primary/5 ring-1 ring-primary" : "hover:border-foreground/30"}`}>
            <span className="block font-semibold">AdFlo {EDITIONS[e].name} · {usd(EDITIONS[e].plan.limits.priceCents)}/mo</span>
            <span className="mt-0.5 block text-muted-foreground">{EDITIONS[e].text}</span>
          </button>
        ))}
      </div>
      <div role="radiogroup" aria-label="Billing interval" className="grid grid-cols-2 gap-2 rounded-xl bg-muted p-1 text-sm font-medium">
        {([["month", "Monthly"], ["year", "Yearly · 2 months free"]] as const).map(([v, label]) => (
          <button key={v} type="button" role="radio" aria-checked={interval === v} onClick={() => setInterval(v)}
            className={`rounded-lg px-3 py-2 transition ${interval === v ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>{label}</button>
        ))}
      </div>
      <div>
        <p className="text-3xl font-semibold tracking-tight">{usd(price)}<span className="text-base font-normal text-muted-foreground"> / {per}</span></p>
        <p className="mt-1 text-sm text-muted-foreground">Includes your seat. Extra seats are {usd(SEAT_PRICE_CENTS)} each per month. No setup fee.</p>
      </div>
      <ul className="space-y-2 text-sm">
        {includedFor(edition).map((i) => <li key={i} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-brand-purple" aria-hidden="true" />{i}</li>)}
      </ul>
      <Button type="button" size="lg" className="w-full" disabled={busy} onClick={() => void start()}>
        <Lock aria-hidden="true" /> {busy ? "Opening secure checkout…" : `Subscribe to ${EDITIONS[edition].name} for ${usd(price)} / ${per}`}
      </Button>
      {message && <p role="alert" className="text-sm text-destructive">{message}</p>}
      <p className="text-center text-xs text-muted-foreground">Secure payment by Stripe. Cancel any time.</p>
      <p className="text-center text-xs leading-relaxed text-muted-foreground" data-testid="checkout-terms">
        By subscribing you agree to the <Link href="/terms" className="underline underline-offset-2 hover:text-foreground">Terms of Service</Link> and the{" "}
        <Link href="/terms/subscription-billing" className="underline underline-offset-2 hover:text-foreground">Subscription &amp; Billing Terms</Link>.
      </p>
    </div>
  );
}
