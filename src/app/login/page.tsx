import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/auth-card";
import { AuthForm } from "@/components/auth/auth-form";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { IDLE_NOTICE } from "@/lib/auth/idle";

export const metadata: Metadata = { title: "Log in", robots: { index: false, follow: false } };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next, reason } = await searchParams;
  return (
    <AuthCard title="Log in to your account" subtitle="Welcome back. Log in to continue.">
      {reason === "idle" && <p role="status" className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{IDLE_NOTICE}</p>}
      <AuthForm mode="login" next={typeof next === "string" ? next : undefined} demo={!getSupabaseEnv()} />
    </AuthCard>
  );
}
