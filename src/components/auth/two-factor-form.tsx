"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { safeNext } from "@/lib/safe-redirect";
import { markBootScreen } from "@/components/boot-screen";
import { createBrowserSupabase } from "@/lib/supabase/browser";

/** A 6-digit code box, shared by sign-in and by turning two-factor on. */
export function CodeField({ code, setCode, error }: { code: string; setCode: (v: string) => void; error: string }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor="two-factor-code">6-digit code</Label>
      <Input id="two-factor-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} aria-invalid={!!error}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} className="text-center text-lg tracking-[0.4em]" autoFocus />
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

/** Signing in with two-factor on: the password has passed, now enter the code from the authenticator app. */
export function TwoFactorForm({ next }: { next: string }) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError("");
    const supabase = createBrowserSupabase();
    const { data: factors } = await supabase.auth.mfa.listFactors();
    const factor = factors?.totp.find((f) => f.status === "verified");
    if (!factor) { router.replace("/app/overview"); return; }
    const { error: err } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
    if (err) { setError("That code did not work. Check the code and try again."); setBusy(false); return; }
    markBootScreen();
    const target = safeNext(next, "/app/overview");
    router.replace(target === "/app" || target.startsWith("/app/") ? target : "/app/overview");
    router.refresh();
  }

  return (
    <div className="space-y-4">
    <form onSubmit={submit} className="space-y-4">
      <CodeField code={code} setCode={setCode} error={error} />
      <Button type="submit" className="w-full" disabled={busy || code.length !== 6}>{busy ? "Checking…" : "Continue"}</Button>
    </form>
    <form action="/auth/signout" method="post" className="text-center">
      <button type="submit" className="text-sm text-muted-foreground underline underline-offset-2 hover:text-foreground">Sign out</button>
    </form>
    </div>
  );
}
