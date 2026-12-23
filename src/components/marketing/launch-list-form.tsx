"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { LAUNCH_ROLES } from "@/lib/marketing/launch-list";
import { trackLaunchListLead, trackLaunchSignup } from "@/lib/marketing/google-ads";

const field = "mt-1.5 w-full rounded-lg border border-input bg-white/80 px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring";

type Status = "idle" | "sending" | "sent" | "error";

/** The launch list: an email, the role, and consent to hear when AdFlo opens. Sent to our server, which records it. */
export function LaunchListForm() {
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState("");
  // When the form appeared, to tell a person from a script that submits at once (see src/lib/marketing/spam-guard.ts).
  const shownAt = useRef(0);
  useEffect(() => { shownAt.current = Date.now(); }, []);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const body = { email: data.get("email"), name: data.get("name"), role: data.get("role"), consent: data.get("consent") === "on", website: data.get("website"), elapsedMs: Date.now() - shownAt.current };
    setStatus("sending");
    setError("");
    try {
      const res = await fetch("/api/launch-list", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.ok) { setStatus("sent"); form.reset(); trackLaunchSignup(); trackLaunchListLead(); return; }
      setError(json?.error ?? "Something went wrong. Please try again.");
    } catch {
      setError("Something went wrong. Please check your connection and try again.");
    }
    setStatus("error");
  }

  return (
    <form onSubmit={onSubmit} className="rounded-xl border bg-white p-5 shadow-sm sm:p-6" aria-label="Join the launch list">
      <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
      <div className="grid gap-4">
        <label className="text-sm font-medium text-foreground">Work email
          <input name="email" type="email" required autoComplete="email" placeholder="you@yourbusiness.com" className={field} />
        </label>
        <label className="text-sm font-medium text-foreground">Your name <span className="font-normal text-muted-foreground">(optional)</span>
          <input name="name" autoComplete="name" className={field} />
        </label>
        <label className="text-sm font-medium text-foreground">I am a
          <select name="role" defaultValue="" className={field}>
            <option value="">Choose one (optional)</option>
            {LAUNCH_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </label>
        <label className="flex gap-2.5 text-sm text-foreground">
          <input name="consent" type="checkbox" required className="mt-0.5 size-4 shrink-0 accent-primary" />
          <span>Send me the launch email and my free trial invitation. I can unsubscribe at any time.</span>
        </label>
      </div>
      <button type="submit" disabled={status === "sending"} className="mt-5 w-full rounded-lg bg-primary px-5 py-3 font-medium text-white shadow-sm transition-colors hover:bg-[#1757c2] disabled:opacity-60">
        {status === "sending" ? "Saving your place…" : "Get my free trial at launch"}
      </button>
      <p role="status" className={status === "error" ? "mt-3 text-xs text-red-600" : "mt-3 text-xs text-muted-foreground"}>
        {status === "sent" ? "You're on the list. We'll email you when AdFlo opens, with your free trial." : status === "error" ? error : "No card needed. You'll hear from us when the trial opens."}
      </p>
    </form>
  );
}
