"use client";

import Link from "next/link";
import type { ComponentProps } from "react";
import { sendFunnelEvent } from "@/lib/funnel/client";
import type { ButtonEvent } from "@/lib/funnel/events";

/** A normal link that also adds one anonymous count for the named button (see src/lib/funnel/events.ts). */
export function TrackedLink({ event, onClick, ...rest }: ComponentProps<typeof Link> & { event: ButtonEvent }) {
  return <Link {...rest} onClick={(e) => { sendFunnelEvent(event); onClick?.(e); }} />;
}
