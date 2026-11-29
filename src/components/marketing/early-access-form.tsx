"use client";

import { useState, type FormEvent } from "react";
import { EARLY_ACCESS_TYPES } from "@/lib/marketing/early-access";

const field = "mt-1.5 w-full rounded-lg border border-input bg-white/80 px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring";

type Status = "idle" | "sending" | "sent" | "error";

/** Free pre-release sign-up. Sent to our server, which emails it to the sales inbox. */
export function EarlyAccessForm() {
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState("");

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const body = Object.fromEntries(new FormData(form).entries());
    setStatus("sending");
    setError("");
    try {
      const res = await fetch("/api/early-access", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.ok) { setStatus("sent"); form.reset(); return; }
      setError(json?.error ?? "Something went wrong. Please try again.");
    } catch {
      setError("Something went wrong. Please check your connection and try again.");
    }
    setStatus("error");
  }

  return (
    <form onSubmit={onSubmit} className="rounded-xl border bg-white p-5 shadow-sm sm:p-6" aria-label="Free pre-release sign-up">
      <h2 className="text-lg font-semibold text-foreground">Join the free pre-release</h2>
      <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
      <div className="mt-4 grid gap-4">
        <label className="text-sm text-foreground">Full name
          <input name="name" required autoComplete="name" className={field} />
        </label>
        <label className="text-sm text-foreground">Email
          <input name="email" type="email" required autoComplete="email" className={field} />
        </label>
        <label className="text-sm text-foreground">Company <span className="text-muted-foreground">(optional)</span>
          <input name="company" autoComplete="organization" className={field} />
        </label>
        <label className="text-sm text-foreground">What best describes you?
          <select name="type" required defaultValue="" className={field}>
            <option value="" disabled className="text-black">Select…</option>
            {EARLY_ACCESS_TYPES.map((t) => <option key={t} value={t} className="text-black">{t}</option>)}
          </select>
        </label>
      </div>
      <button type="submit" disabled={status === "sending"} className="mt-5 w-full rounded-lg bg-primary px-5 py-3 font-medium text-white shadow-sm transition-colors hover:bg-[#1757c2] disabled:opacity-60">
        {status === "sending" ? "Sending…" : "Sign up free"}
      </button>
      <p role="status" className={status === "error" ? "mt-3 text-xs text-red-600" : "mt-3 text-xs text-muted-foreground"}>
        {status === "sent" ? "You are on the list. We will email you when pre-release access opens." : status === "error" ? error : "Free. No credit card needed. We will only use your email to contact you about AdFlo."}
      </p>
    </form>
  );
}
