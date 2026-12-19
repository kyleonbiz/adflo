"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { MessageCircle, Sparkles, X } from "lucide-react";
import { AddyChat } from "@/components/assistant/assistant-page";
import { useToday } from "@/components/modules/use-today";
import { usePlanFeatures } from "@/components/plan-features";
import { itemAllowed } from "@/lib/control/gating";
import { useSidebarCollapsed } from "@/lib/sidebar-storage";
import { cn } from "@/lib/utils";

/** Anything on a page can open Addy, optionally with a message in the box: `window.dispatchEvent(new CustomEvent("addy:open", { detail: { ask: "..." } }))`. */
export const OPEN_ADDY = "addy:open";

/**
 * Addy as a chat in the bottom-left corner of every page, the way a support chat sits on a website. The button opens a panel over the page;
 * the conversation is kept while you move between pages (this lives in the shared frame, so it is not rebuilt) and when you close the panel.
 * It is not shown on Addy's own page (that has the same chat full size) or when the plan does not include the assistant.
 */
export function AddyWidget() {
  const pathname = usePathname();
  const features = usePlanFeatures();
  const today = useToday();
  const collapsed = useSidebarCollapsed();
  const [open, setOpen] = useState(false);
  /** Built the first time it is opened, then kept (hidden) so closing the panel does not lose the conversation. */
  const [started, setStarted] = useState(false);
  const [prefill, setPrefill] = useState<string | undefined>(undefined);
  const launcher = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  const show = (ask?: string) => { if (ask) setPrefill(ask.slice(0, 200)); setStarted(true); setOpen(true); };
  useEffect(() => {
    const onOpen = (e: Event) => show((e as CustomEvent<{ ask?: string }>).detail?.ask);
    window.addEventListener(OPEN_ADDY, onOpen);
    return () => window.removeEventListener(OPEN_ADDY, onOpen);
  }, []);
  // Focus moves into the chat when it opens, and back to the button when Escape closes it.
  useEffect(() => { if (open) panel.current?.querySelector<HTMLInputElement>("input")?.focus(); }, [open]);

  if (!itemAllowed(features, "assistant") || pathname.startsWith("/app/assistant") || !today) return null;
  const close = () => { setOpen(false); launcher.current?.focus(); };

  return (
    <div className="print:hidden">
      {started && (
        <div
          ref={panel} id="addy-panel" role="dialog" aria-label="Chat with Addy" hidden={!open} data-testid="addy-panel"
          onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } }}
          className="fixed bottom-20 left-3 z-40 flex h-[min(36rem,calc(100dvh-7rem))] w-[min(24rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl border bg-card shadow-float sm:left-4"
        >
          <div className="flex shrink-0 items-center gap-2 border-b bg-card px-3 py-2.5">
            <span className="flex size-8 items-center justify-center rounded-full bg-primary text-primary-foreground"><Sparkles className="size-4" aria-hidden /></span>
            <div className="min-w-0 flex-1 leading-tight">
              <p className="text-sm font-semibold">Addy</p>
              <p className="truncate text-xs text-muted-foreground">Your administrative assistant</p>
            </div>
            <button type="button" onClick={close} aria-label="Close chat" className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring">
              <X className="size-4" aria-hidden />
            </button>
          </div>
          <div className="min-h-0 flex-1"><AddyChat today={today} prefill={prefill} compact /></div>
        </div>
      )}
      <button
        ref={launcher} type="button" onClick={() => (open ? close() : show())} aria-expanded={open} aria-controls="addy-panel"
        aria-label={open ? "Close chat with Addy" : "Chat with Addy"} data-testid="addy-launcher"
        className={cn(
          "fixed bottom-4 left-3 z-40 inline-flex h-12 items-center gap-2 rounded-full bg-primary text-sm font-medium text-primary-foreground shadow-float outline-none transition-transform hover:scale-[1.03] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:left-4",
          collapsed ? "w-12 justify-center lg:left-[0.75rem]" : "px-4",
        )}
      >
        {open ? <X className="size-5" aria-hidden /> : <MessageCircle className="size-5" aria-hidden />}
        {!collapsed && <span>{open ? "Close" : "Ask Addy"}</span>}
      </button>
    </div>
  );
}
