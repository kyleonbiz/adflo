"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { idlePhase, IDLE_POLICY, parseActivity, type IdleSurface } from "@/lib/auth/idle";

const ACTIVITY_EVENTS = ["pointerdown", "pointermove", "keydown", "wheel", "scroll", "touchstart"] as const;
/** Writing to storage on every mouse move would be wasteful; once a second is plenty. */
const WRITE_EVERY_MS = 1000;

const read = (key: string): number | null => { try { return parseActivity(window.localStorage.getItem(key)); } catch { return null; } };
const write = (key: string, t: number) => { try { window.localStorage.setItem(key, String(t)); } catch { /* storage blocked: this tab still keeps its own clock */ } };

/**
 * Signs the person out after they have been away for a while, so a laptop left open does not stay signed in. A minute before,
 * a dialog offers "Stay signed in". Activity in any tab of this browser counts for all of them (the sign-in is shared), and a
 * computer that wakes up after the time has passed signs out at once instead of waiting for a timer.
 */
export function IdleLogout({ surface }: { surface: IdleSurface }) {
  const policy = IDLE_POLICY[surface];
  const key = `adflo-last-activity-${surface}`;
  const signedOutKey = `adflo-idle-signed-out-${surface}`;
  const last = useRef(0);
  const lastWrite = useRef(0);
  const leaving = useRef(false);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);

  const signOut = useCallback(() => {
    if (leaving.current) return;
    leaving.current = true;
    try { window.localStorage.setItem(signedOutKey, String(Date.now())); } catch { /* the other tabs will find out on their next request */ }
    // The same sign-out the Sign out button uses, so the session is ended on the server, not just hidden in the browser.
    const form = document.createElement("form");
    form.method = "post"; form.action = "/auth/signout";
    for (const [name, value] of [["reason", "idle"], ["to", surface], ["from", `${window.location.pathname}${window.location.search}`]]) {
      const input = document.createElement("input");
      input.type = "hidden"; input.name = name; input.value = value;
      form.appendChild(input);
    }
    document.body.appendChild(form);
    form.submit();
  }, [signedOutKey, surface]);

  const touch = useCallback((now: number) => {
    last.current = now;
    if (now - lastWrite.current >= WRITE_EVERY_MS) { lastWrite.current = now; write(key, now); }
  }, [key]);

  useEffect(() => {
    const now = Date.now();
    // Another tab may have been used more recently than this one was opened.
    last.current = Math.max(read(key) ?? 0, now);
    write(key, last.current);

    const tick = () => {
      // Pick up activity from other tabs.
      const shared = read(key);
      if (shared !== null && shared > last.current) last.current = shared;
      const state = idlePhase(last.current, Date.now(), policy);
      if (state.phase === "expired") signOut();
      else setSecondsLeft(state.phase === "warning" ? state.secondsLeft : null);
    };
    // While the warning is showing, only the button counts: a bump of the mouse should not hide it.
    const onActivity = () => { if (idlePhase(last.current, Date.now(), policy).phase === "active") touch(Date.now()); };
    const onStorage = (e: StorageEvent) => {
      if (e.key === signedOutKey && e.newValue) signOut();
      else if (e.key === key) tick();
    };
    const onWake = () => { if (document.visibilityState === "visible") tick(); };

    for (const name of ACTIVITY_EVENTS) window.addEventListener(name, onActivity, { passive: true });
    window.addEventListener("storage", onStorage);
    document.addEventListener("visibilitychange", onWake);
    window.addEventListener("focus", onWake);
    const timer = window.setInterval(tick, 1000);
    return () => {
      for (const name of ACTIVITY_EVENTS) window.removeEventListener(name, onActivity);
      window.removeEventListener("storage", onStorage);
      document.removeEventListener("visibilitychange", onWake);
      window.removeEventListener("focus", onWake);
      window.clearInterval(timer);
    };
  }, [key, policy, signOut, signedOutKey, touch]);

  const stay = () => { touch(Date.now()); lastWrite.current = Date.now(); write(key, last.current); setSecondsLeft(null); };

  return (
    <Dialog open={secondsLeft !== null} onOpenChange={(open) => { if (!open) stay(); }}>
      <DialogContent className="p-6 sm:max-w-md" data-testid="idle-warning">
        <DialogTitle>Still there?</DialogTitle>
        <DialogDescription>
          To keep your account safe, you will be signed out in <span role="timer" aria-live="off" className="font-semibold tabular-nums">{secondsLeft ?? 0}</span> seconds because there has been no activity.
        </DialogDescription>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={signOut}>Sign out now</Button>
          <Button type="button" onClick={stay} autoFocus>Stay signed in</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

