"use client";

import { useState } from "react";
import { DemoWorkspace } from "@/components/marketing/demo-workspace";

/** The interactive demo workspace, kept behind a button so the page does not open on an empty screen. */
export function LiveDemo() {
  const [open, setOpen] = useState(false);
  return (
    <section id="live-demo" className="mx-auto w-full max-w-6xl scroll-mt-4 px-5 pb-14 sm:px-8 sm:pb-20" aria-labelledby="live-demo-title">
      <p className="text-sm font-semibold text-primary">Try it yourself</p>
      <h2 id="live-demo-title" className="mt-2 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">Use the real app in your browser</h2>
      <p className="mt-2 max-w-2xl text-muted-foreground">An empty workspace you can click around in. Nothing is saved or uploaded anywhere, and no account is needed.</p>
      {open ? (
        <div className="mt-6 rounded-xl border bg-white p-2.5 shadow-sm sm:p-5"><DemoWorkspace /></div>
      ) : (
        <button type="button" onClick={() => setOpen(true)} className="mt-6 inline-block rounded-lg bg-primary px-5 py-3 font-medium text-white shadow-sm transition-colors hover:bg-[#1757c2]">Open the live demo</button>
      )}
    </section>
  );
}
