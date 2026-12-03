import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/auth/auth-card";
import { TwoFactorForm } from "@/components/auth/two-factor-form";
import { safeNext } from "@/lib/safe-redirect";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { createServerSupabase } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Two-factor sign-in" };
export const dynamic = "force-dynamic";

/** Where someone who has turned on two-factor lands after their password: enter the code from the authenticator app. */
export default async function TwoFactorPage({ searchParams }: PageProps<"/two-factor">) {
  if (!getSupabaseEnv()) redirect("/app/overview");
  const supabase = await createServerSupabase();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login");
  const { next } = await searchParams;
  const target = safeNext(Array.isArray(next) ? next[0] : next, "/app/overview");
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  // Nothing to ask: the code was already entered, or two-factor is not turned on.
  if (aal?.currentLevel === "aal2" || aal?.nextLevel !== "aal2") redirect(target);
  return (
    <AuthCard title="Two-factor sign-in" subtitle="Enter the code from your authenticator app to open your workspace.">
      <TwoFactorForm next={target} />
    </AuthCard>
  );
}
