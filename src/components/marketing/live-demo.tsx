"use client";

import { useState } from "react";
import { DemoWorkspace } from "@/components/marketing/demo-workspace";

/** The interactive demo workspace, kept behind a button so the page does not open on an empty screen. */
export function LiveDemo() {
  const [open, setOpen] = useState(false);
  return (
    <section id="live-demo" className="mx-auto -mt-8 w-full max-w-6xl scroll-mt-4 px-5 pb-14 sm:-mt-12 sm:px-8 sm:pb-20" aria-label="Live demo">
      <div className="flex flex-col gap-3 rounded-xl border bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <p className="text-sm text-foreground/80 sm:text-base"><span className="font-semibold text-foreground">Want to click around yourself?</span> Try the real app in your browser. Nothing is saved or uploaded, and no account is needed.</p>
        {open ? null : (
          <button type="button" onClick={() => setOpen(true)} className="shrink-0 rounded-lg bg-primary px-5 py-2.5 font-medium text-white shadow-sm transition-colors hover:bg-[#1757c2]">Open the live demo</button>
        )}
      </div>
      {open ? <div className="mt-4 rounded-xl border bg-white p-2.5 shadow-sm sm:p-5"><DemoWorkspace /></div> : null}
    </section>
  );
}
