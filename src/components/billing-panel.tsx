"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { BILLING_LABEL } from "@/lib/billing/sync";

interface State { plan: string; status: string | null; interval: string | null; periodEnd: string | null; cancelAtPeriodEnd: boolean; subscribed: boolean }

const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" }) : "");

/** Subscribe to AdFlo or manage the subscription. Shown only when online billing is set up for this account; the server checks who may use it. */
export function BillingPanel() {
  const [state, setState] = useState<State | null>(null);
  const [message, setMessage] = useState("");
  const [unavailable, setUnavailable] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    fetch("/api/billing").then(async (res) => {
      const body = await res.json().catch(() => null);
      if (!live) return;
      if (res.ok && body?.ok) setState(body.data as State);
      else setUnavailable(body?.error?.message ?? "Billing could not be loaded.");
    }).catch(() => { if (live) setUnavailable("Billing could not be loaded. Refresh to try again."); });
    return () => { live = false; };
  }, []);

  async function go(url: string, payload?: unknown) {
    setBusy(true); setMessage("");
    try {
      const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload ?? {}) });
      const body = await res.json().catch(() => null);
      if (res.ok && body?.data?.url) { window.location.assign(body.data.url as string); return; }
      setMessage(body?.error?.message ?? "Something went wrong. Try again.");
    } catch { setMessage("Could not reach the server. Try again."); }
    setBusy(false);
  }

  if (!state) {
    if (!unavailable) return null;
    return (
      <section aria-label="Billing" className="rounded-2xl border bg-card p-6 shadow-panel">
        <h2 className="text-base font-semibold">Billing and payment method</h2>
        <p className="mt-1 text-sm text-muted-foreground" data-testid="billing-unavailable">{unavailable}</p>
      </section>
    );
  }
  return (
    <section aria-label="Billing" className="rounded-2xl border bg-card p-6 shadow-panel">
      <h2 className="text-base font-semibold">Billing and payment method</h2>
      {state.subscribed ? (
        <>
          <p className="mt-1 text-sm text-muted-foreground" data-testid="billing-status">
            {BILLING_LABEL[state.status ?? ""] ?? state.status ?? "Active"}{state.interval ? ` · billed ${state.interval === "year" ? "yearly" : "monthly"}` : ""}
            {state.periodEnd ? (state.cancelAtPeriodEnd ? ` · ends ${day(state.periodEnd)}` : ` · renews ${day(state.periodEnd)}`) : ""}
          </p>
          {(state.status === "past_due" || state.status === "unpaid") && (
            <p className="mt-2 text-sm text-amber-700" data-testid="billing-cutoff-note">Your payment is overdue. Service is switched off automatically after 72 hours without payment. Use Update card to keep it on. Nothing is deleted.</p>
          )}
          <div className="mt-3"><Button type="button" size="sm" disabled={busy} onClick={() => void go("/api/billing/portal")}>Update card</Button></div>
          <p className="mt-2 text-xs text-muted-foreground">Add or change your credit or debit card, see invoices, switch plan or cancel on a secure page run by Stripe.</p>
        </>
      ) : (
        <>
          <p className="mt-1 text-sm text-muted-foreground">Add a credit or debit card to subscribe to AdFlo. You enter your card on a secure Stripe page, and AdFlo never sees or stores the number. You can change your card, switch plan or cancel any time after you subscribe.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button type="button" size="sm" disabled={busy} onClick={() => void go("/api/billing/checkout", { interval: "month" })}>Add card, pay monthly</Button>
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void go("/api/billing/checkout", { interval: "year" })}>Add card, pay yearly</Button>
          </div>
        </>
      )}
      {message && <p role="alert" className="mt-2 text-sm text-destructive">{message}</p>}
    </section>
  );
}
