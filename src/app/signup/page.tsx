import { TRIAL_DAYS } from "@/lib/billing/trial";
import type { Metadata } from "next";
import Link from "next/link";
import { LogOut } from "lucide-react";
import { AuthCard } from "@/components/auth/auth-card";
import { AuthForm } from "@/components/auth/auth-form";
import { Button } from "@/components/ui/button";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { createServerSupabase } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Create account", robots: { index: false, follow: false } };

export default async function SignupPage({ searchParams }: PageProps<"/signup">) {
  const { email } = await searchParams;
  // Arrives from the confirmed invitation: the invited email is filled in and cannot be changed, because only it will work.
  const invited = typeof email === "string" && email.length <= 254 && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(email) ? email : undefined;

  // Already signed in as someone else (the browser still holds another account): that account would open the app with no
  // workspace for it, so say so and offer to sign out and come straight back here.
  if (invited && getSupabaseEnv()) {
    const { data } = await (await createServerSupabase()).auth.getUser();
    const current = data.user?.email;
    // Already signed in as the invited person: the account exists, so there is nothing to create. Continue to set-up,
    // which accepts the invitation and opens the app.
    if (current && current.toLowerCase() === invited.toLowerCase()) {
      return (
        <AuthCard title="You are already signed in" subtitle={`This browser is signed in as ${current}.`}>
          <p className="mb-4 text-sm text-muted-foreground">Your account for <strong className="text-foreground">{invited}</strong> is already set up. Continue to AdFlo to finish joining.</p>
          <Button asChild size="lg" className="w-full"><Link href="/start">Continue to AdFlo</Link></Button>
        </AuthCard>
      );
    }
    if (current && current.toLowerCase() !== invited.toLowerCase()) {
      return (
        <AuthCard title="Sign out to continue" subtitle={`This browser is signed in as ${current}.`}>
          <p className="mb-4 text-sm text-muted-foreground">Your invitation is for <strong className="text-foreground">{invited}</strong>. Sign out of {current}, and you will come straight back here to create that account. A private window works too.</p>
          <form action="/auth/signout" method="post">
            <input type="hidden" name="next" value={`/signup?email=${encodeURIComponent(invited)}`} />
            <Button type="submit" size="lg" className="w-full"><LogOut /> Sign out and continue</Button>
          </form>
        </AuthCard>
      );
    }
  }

  return (
    <AuthCard title="Create your account" subtitle={invited ? "Your invitation is confirmed. Choose a password." : `Start your ${TRIAL_DAYS}-day free trial. No credit card needed.`}>
      <AuthForm mode="signup" demo={!getSupabaseEnv()} invitedEmail={invited} />
    </AuthCard>
  );
}
