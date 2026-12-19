import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/auth-card";
import { ResetPasswordForm } from "@/components/control/reset-password-form";
import { getSupabaseEnv } from "@/lib/supabase/env";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false, follow: false } };
// Rendered for each request, so the Content-Security-Policy can give this page's scripts a fresh nonce.
export const dynamic = "force-dynamic";

export default function ResetPasswordPage() {
  return (
    <AuthCard title="Choose a new password" subtitle="Enter the password you want to use for AdFlo.">
      {getSupabaseEnv() ? <ResetPasswordForm /> : <p className="text-sm text-muted-foreground">Sign-in is not configured here.</p>}
    </AuthCard>
  );
}
