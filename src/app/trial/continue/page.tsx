import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LogOut } from "lucide-react";
import { AuthCard } from "@/components/auth/auth-card";
import { CheckoutPanel } from "@/components/checkout-panel";
import { Button } from "@/components/ui/button";
import { trialPhase, workspaceTrialPhase } from "@/lib/billing/trial";
import { loadTrial } from "@/lib/billing/trial-server";

export const metadata: Metadata = { title: "Continue with AdFlo", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/**
 * Pay to continue. For a trial with its own workspace: subscribe to keep the records, or close the account (the 30-day
 * deletion in Settings > Data). For an older trial without a workspace: subscribe, which sets one up.
 */
export default async function ContinuePage() {
  const trial = await loadTrial();
  if (!trial) redirect("/app/overview");
  if (trial.hasWorkspace) {
    const phase = workspaceTrialPhase(trial);
    if (phase === "paid") redirect("/trial/welcome");
    const expired = phase === "expired";
    return (
      <AuthCard title={expired ? "Your free trial has ended" : "Keep your records with AdFlo"} subtitle={trial.company}>
        <CheckoutPanel expired={expired} workspace />
        <section className="mt-6 space-y-2 border-t pt-5 text-sm">
          <h2 className="font-semibold">Or close the account</h2>
          <p className="text-muted-foreground">
            Closing erases the workspace and everything in it after a 30-day grace period. You can cancel until then. Download an export first.
          </p>
          <Link href="/app/setup?tab=data" className="font-medium text-primary hover:underline">Close the workspace in Settings</Link>
        </section>
        <div className="mt-5 flex items-center justify-between text-sm">
          {!expired ? <Link href="/app/overview" className="font-medium text-primary hover:underline">Back to the trial</Link> : <Link href="/app/overview" className="font-medium text-primary hover:underline">Back to your records</Link>}
          <form action="/auth/signout" method="post"><Button type="submit" variant="ghost" size="sm"><LogOut /> Sign out</Button></form>
        </div>
      </AuthCard>
    );
  }
  const phase = trialPhase(trial);
  if (phase === "paid") redirect("/trial/welcome");
  if (phase === "workspace") redirect("/app/overview");
  return (
    <AuthCard title={phase === "expired" ? "Your free trial has ended" : "Continue with AdFlo"} subtitle={trial.company}>
      <CheckoutPanel expired={phase === "expired"} />
      <div className="mt-5 flex items-center justify-between text-sm">
        {phase === "trial" ? <a href="/app/overview" className="font-medium text-primary hover:underline">Back to the trial</a> : <span />}
        <form action="/auth/signout" method="post"><Button type="submit" variant="ghost" size="sm"><LogOut /> Sign out</Button></form>
      </div>
    </AuthCard>
  );
}
