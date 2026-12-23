"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronRight, Eye, EyeOff, Lock, Mail } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { staffNext } from "@/lib/control/login";
import { publicOrigin } from "@/lib/public-origin";

/**
 * AdFlo staff sign in with a one-time link sent to their email (no password to remember), or with email and password.
 * Either way the two-factor code is asked for next, on the page the Control center sends them to.
 */
export function StaffLoginForm({ next }: { next?: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [usePassword, setUsePassword] = useState(false);
  const [sent, setSent] = useState(false);

  async function sendLink(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) { setError("Enter your work email."); return; }
    setBusy(true); setError("");
    try {
      const { createBrowserSupabase } = await import("@/lib/supabase/browser");
      // Only existing accounts get a link (shouldCreateUser is off), and the answer is the same whoever the email belongs to.
      const redirect = `${publicOrigin()}/control/auth/callback?next=${encodeURIComponent(staffNext(next))}`;
      const { error: err } = await createBrowserSupabase().auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: false, emailRedirectTo: redirect } });
      if (err && err.status !== 400 && err.status !== 422) { setError("Could not send the link. Wait a minute and try again."); return; }
      setSent(true);
    } catch {
      setError("Could not reach the server. Try again.");
    } finally { setBusy(false); }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim() || !password) { setError("Enter your email and password."); return; }
    setBusy(true); setError("");
    try {
      const { createBrowserSupabase } = await import("@/lib/supabase/browser");
      const { error: err } = await createBrowserSupabase().auth.signInWithPassword({ email: email.trim(), password });
      if (err) { setError("Incorrect email or password."); return; }
      router.replace(staffNext(next));
      router.refresh();
    } catch {
      setError("Could not reach the server. Try again.");
    } finally { setBusy(false); }
  }

  if (sent) {
    return (
      <div role="status" className="space-y-3 text-sm">
        <p className="font-semibold">Check your email</p>
        <p className="text-muted-foreground">If {email.trim()} is a staff account, a sign-in link is on its way. It works once and expires soon. Open it on this device, then enter your two-factor code.</p>
        <button type="button" onClick={() => setSent(false)} className="font-semibold text-primary hover:underline">Use a different email</button>
      </div>
    );
  }

  if (!usePassword) {
    return (
      <form onSubmit={sendLink} noValidate className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="staff-email-link" className="sr-only">Email</Label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-slate-400" aria-hidden />
            <Input id="staff-email-link" type="email" placeholder="Work email" autoComplete="email" className="auth-input" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
          </div>
        </div>
        {error && <p role="alert" className="py-1 pl-3 text-sm border-l-2 border-red-500 text-destructive">{error}</p>}
        <Button type="submit" size="lg" className="auth-submit w-full" disabled={busy}>
          {busy ? "Please wait…" : "Email me a sign-in link"}{!busy && <ChevronRight className="size-4" aria-hidden />}
        </Button>
        <button type="button" onClick={() => { setUsePassword(true); setError(""); }} className="block w-full text-center text-sm font-semibold text-primary hover:underline">Use a password instead</button>
        <p className="text-center text-xs text-muted-foreground">You will be asked for your two-factor code next.</p>
      </form>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="staff-email" className="sr-only">Email</Label>
        <div className="relative">
          <Mail className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-slate-400" aria-hidden />
          <Input id="staff-email" type="email" placeholder="Work email" autoComplete="email" className="auth-input" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="staff-password" className="sr-only">Password</Label>
        <div className="relative">
          <Lock className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-slate-400" aria-hidden />
          <Input id="staff-password" type={show ? "text" : "password"} placeholder="Password" autoComplete="current-password" className="auth-input pr-11" value={password} onChange={(e) => setPassword(e.target.value)} />
          <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? "Hide characters" : "Show characters"} aria-pressed={show}
            className="absolute right-2 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 transition-colors hover:text-slate-700">
            {show ? <Eye className="size-5" /> : <EyeOff className="size-5" />}
          </button>
        </div>
        <Link href="/forgot-password" className="inline-block pt-1 text-sm font-semibold text-primary hover:underline">Forgot password?</Link>
      </div>
      {error && <p role="alert" className="py-1 pl-3 text-sm border-l-2 border-red-500 text-destructive">{error}</p>}
      <Button type="submit" size="lg" className="auth-submit w-full" disabled={busy}>
        {busy ? "Please wait…" : "Sign in"}{!busy && <ChevronRight className="size-4" aria-hidden />}
      </Button>
      <button type="button" onClick={() => { setUsePassword(false); setError(""); }} className="block w-full text-center text-sm font-semibold text-primary hover:underline">Email me a sign-in link instead</button>
      <p className="text-center text-xs text-muted-foreground">You will be asked for your two-factor code next.</p>
    </form>
  );
}
