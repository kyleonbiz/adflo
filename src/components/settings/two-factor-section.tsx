"use client";

import { useCallback, useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { CodeField } from "@/components/auth/two-factor-form";
import { Button } from "@/components/ui/button";
import { createBrowserSupabase } from "@/lib/supabase/browser";

type Enrolling = { factorId: string; qr: string; secret: string };

/** Optional two-factor sign-in with an authenticator app. Once on, opening the workspace needs the code as well as the password. */
export function TwoFactorSection({ mode }: { mode: "live" | "preview" }) {
  if (mode === "preview") {
    return (
      <section aria-label="Two-factor sign-in" className="rounded-2xl border bg-card p-5 shadow-panel">
        <p className="text-sm text-muted-foreground">Two-factor sign-in is available once your database is connected.</p>
      </section>
    );
  }
  return <LiveTwoFactor />;
}

function LiveTwoFactor() {
  const [supabase] = useState(() => createBrowserSupabase());
  const [factorId, setFactorId] = useState<string | null | undefined>(undefined);
  const [enrolling, setEnrolling] = useState<Enrolling | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data } = await supabase.auth.mfa.listFactors();
    setFactorId(data?.totp.find((f) => f.status === "verified")?.id ?? null);
  }, [supabase]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);

  async function start() {
    setBusy(true); setError("");
    // A half-finished attempt from before would block a new one; clear it first.
    const { data: existing } = await supabase.auth.mfa.listFactors();
    for (const f of existing?.all ?? []) if (f.status === "unverified") await supabase.auth.mfa.unenroll({ factorId: f.id });
    const { data, error: err } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: "AdFlo" });
    setBusy(false);
    if (err || !data) { setError("Two-factor could not be started. Please try again."); return; }
    setEnrolling({ factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
    setCode("");
  }

  async function confirm(e: React.FormEvent) {
    e.preventDefault();
    if (!enrolling) return;
    setBusy(true); setError("");
    const { error: err } = await supabase.auth.mfa.challengeAndVerify({ factorId: enrolling.factorId, code });
    setBusy(false);
    if (err) { setError("That code did not work. Check the code and try again."); return; }
    setEnrolling(null);
    await load();
  }

  async function turnOff() {
    if (!factorId) return;
    setBusy(true); setError("");
    const { error: err } = await supabase.auth.mfa.unenroll({ factorId });
    setBusy(false);
    if (err) { setError("Two-factor could not be turned off. Sign out, sign in with your code and try again."); return; }
    await load();
  }

  return (
    <section aria-label="Two-factor sign-in" className="space-y-4 rounded-2xl border bg-card p-5 shadow-panel">
      {factorId === undefined && <p className="text-sm text-muted-foreground">Loading…</p>}
      {factorId && (
        <>
          <p className="flex items-center gap-2 text-sm font-medium"><ShieldCheck className="size-4 text-primary" aria-hidden /> Two-factor sign-in is on.</p>
          <p className="text-sm text-muted-foreground">Signing in asks for the code from your authenticator app as well as your password.</p>
          <Button variant="outline" onClick={turnOff} disabled={busy}>Turn off</Button>
        </>
      )}
      {factorId === null && !enrolling && (
        <>
          <p className="text-sm text-muted-foreground">
            Add a second step to signing in: a 6-digit code from an authenticator app on your phone. It is optional, and worth having for an account that holds your business records.
          </p>
          <Button onClick={start} disabled={busy}>Turn on two-factor</Button>
        </>
      )}
      {enrolling && (
        <form onSubmit={confirm} className="space-y-4">
          <p className="text-sm text-muted-foreground">Scan this with an authenticator app (such as Google Authenticator or 1Password), then enter the 6-digit code it shows.</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={enrolling.qr} alt="Authenticator QR code" className="size-40 rounded-lg border bg-white p-2" />
          <p className="text-xs text-muted-foreground">Cannot scan? Enter this key instead: <code className="select-all break-all">{enrolling.secret}</code></p>
          <CodeField code={code} setCode={setCode} error={error} />
          <div className="flex gap-2">
            <Button type="submit" disabled={busy || code.length !== 6}>Turn on</Button>
            <Button type="button" variant="outline" disabled={busy} onClick={() => { void supabase.auth.mfa.unenroll({ factorId: enrolling.factorId }); setEnrolling(null); }}>Cancel</Button>
          </div>
        </form>
      )}
      {error && !enrolling && <p role="alert" className="text-xs text-destructive">{error}</p>}
    </section>
  );
}
