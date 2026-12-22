"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatMoney, type Plan } from "@/lib/control/types";
import { FEATURES, TIERS } from "@/lib/control/tiers";
import { PlanLimitsTable } from "@/components/plan-limits";

/** Plans and what they cost. Only the Owner can change them; everyone else sees the list. */
/** Plan names are stored as lowercase keys; show the product name properly. */
const planLabel = (name: string) => (name.toLowerCase() === "adflo" ? "AdFlo AI" : name.toLowerCase() === "adflo-standard" ? "AdFlo Standard" : name.charAt(0).toUpperCase() + name.slice(1));

export function PlansPage({ plans, canEdit, sample }: { plans: Plan[]; canEdit: boolean; sample?: boolean }) {
  const router = useRouter();
  const current = plans.filter((p) => ["adflo", "adflo-standard"].includes(p.name.toLowerCase()));
  const older = plans.filter((p) => !["adflo", "adflo-standard"].includes(p.name.toLowerCase()));
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function call(url: string, method: string, body: unknown) {
    setBusy(true); setMessage("");
    try {
      const res = await fetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const json = await res.json().catch(() => null);
      if (res.ok) { router.refresh(); return true; }
      setMessage(json?.error?.message ?? "Could not save. Try again.");
    } catch { setMessage("Could not reach the server. Try again."); } finally { setBusy(false); }
    return false;
  }
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Plans &amp; pricing</h1>
        <p className="text-sm text-muted-foreground">AdFlo has one plan: one price, everything included. Extra seats are billed on top. A client can also have their own price.</p>
      </div>
      {sample && <p className="py-1 pl-3 text-sm border-l-2 border-amber-500 text-foreground">Preview with sample plans.</p>}
      <div className="overflow-x-auto rounded-2xl border bg-card shadow-panel">
        <table className="w-full min-w-[32rem] text-left text-sm">
          <thead className="border-b text-xs text-muted-foreground"><tr><th className="px-4 py-3 font-medium">Plan</th><th className="px-4 py-3 text-right font-medium">Price / month</th><th className="px-4 py-3 text-right font-medium">Seats included</th><th className="px-4 py-3 font-medium">Status</th></tr></thead>
          <tbody className="divide-y">
            {current.map((p) => (
              <PlanRow key={p.id} plan={p} canEdit={canEdit && !sample} busy={busy} onSave={(body) => call(`/api/control/plans/${p.id}`, "PATCH", body)} />
            ))}
          </tbody>
        </table>
      </div>
      {message && <p role="alert" className="text-sm text-destructive">{message}</p>}
      <div className="space-y-3">
        <div>
          <h2 className="font-semibold">Plan limits</h2>
          <p className="text-sm text-muted-foreground">What the one plan offers, as shown to customers. Core, Core + and Enterprise are retired.</p>
        </div>
        <PlanLimitsTable />
      </div>
      <div className="space-y-3">
        <div>
          <h2 className="font-semibold">What the plan includes</h2>
          <p className="text-sm text-muted-foreground">Tick what the plan offers. Nothing recorded means everything is included.</p>
        </div>
        <div className="grid gap-4">
          {current.map((p) => (
            <FeaturePicker key={p.id} plan={p} blurb={TIERS.find((t) => t.name === p.name)?.blurb} canEdit={canEdit && !sample} busy={busy} onSave={(features) => call(`/api/control/plans/${p.id}`, "PATCH", { features })} />
          ))}
        </div>
      </div>
      {older.length > 0 && (
        <p className="text-sm text-muted-foreground">
          Older plans still on some clients (not offered to anyone new): {older.map((p) => `${planLabel(p.name)} (${formatMoney(p.priceCents)})`).join(", ")}.
        </p>
      )}
    </div>
  );
}

function PlanRow({ plan, canEdit, busy, onSave }: { plan: Plan; canEdit: boolean; busy: boolean; onSave: (body: Record<string, unknown>) => Promise<boolean> }) {
  const [price, setPrice] = useState(String(plan.priceCents / 100));
  const [seats, setSeats] = useState(String(plan.seatsIncluded));
  const dirty = price !== String(plan.priceCents / 100) || seats !== String(plan.seatsIncluded);
  return (
    <tr>
      <td className="px-4 py-3 font-medium">{planLabel(plan.name)}</td>
      <td className="px-4 py-3 text-right tabular-nums">{canEdit ? <Input aria-label={`${planLabel(plan.name)} price per month`} inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} className="ml-auto h-9 w-28 text-right" /> : formatMoney(plan.priceCents)}</td>
      <td className="px-4 py-3 text-right tabular-nums">{canEdit ? <Input aria-label={`${planLabel(plan.name)} seats included`} inputMode="numeric" value={seats} onChange={(e) => setSeats(e.target.value)} className="ml-auto h-9 w-20 text-right" /> : plan.seatsIncluded}</td>
      <td className="px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">{plan.active ? "Offered" : "Retired"}</span>
          {canEdit && (<>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => onSave({ active: !plan.active })}>{plan.active ? "Retire" : "Offer again"}</Button>
            {dirty && <Button size="sm" disabled={busy} onClick={() => onSave({ price, seatsIncluded: seats })}>Save</Button>}
          </>)}
        </div>
      </td>
    </tr>
  );
}

function FeaturePicker({ plan, blurb, canEdit, busy, onSave }: { plan: Plan; blurb?: string; canEdit: boolean; busy: boolean; onSave: (features: string[]) => Promise<boolean> }) {
  const everything = plan.features == null;
  const saved = plan.features ?? FEATURES.map((f) => f.key as string);
  const [picked, setPicked] = useState<string[]>(saved);
  const dirty = picked.length !== saved.length || picked.some((k) => !saved.includes(k));
  const toggle = (k: string) => setPicked((cur) => (cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k]));
  return (
    <section className="space-y-3 rounded-2xl border bg-card p-5 shadow-panel" aria-label={`${planLabel(plan.name)} features`}>
      <div>
        <h3 className="font-medium">{planLabel(plan.name)} <span className="text-xs font-normal text-muted-foreground">{everything ? "· everything (no list set)" : `· ${saved.length} of ${FEATURES.length}`}</span></h3>
        {blurb && <p className="text-xs text-muted-foreground">{blurb}</p>}
      </div>
      {(["Modules", "Extras"] as const).map((group) => (
        <fieldset key={group} className="space-y-1.5">
          <legend className="text-xs font-medium text-muted-foreground">{group}</legend>
          {FEATURES.filter((f) => f.group === group).map((f) => (
            <label key={f.key} className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-[var(--brand-blue)]" checked={picked.includes(f.key)} disabled={!canEdit} onChange={() => toggle(f.key)} />
              {f.label}
            </label>
          ))}
        </fieldset>
      ))}
      {canEdit && dirty && <Button size="sm" disabled={busy} onClick={() => onSave(picked)}>Save {planLabel(plan.name)}</Button>}
    </section>
  );
}
