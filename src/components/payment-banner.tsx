"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { TriangleAlert } from "lucide-react";

/**
 * Shown on every signed-in page while the subscription payment is overdue. Only owners and admins can read billing, so for
 * anyone else (or when billing is not set up) the request is refused and nothing shows.
 */
export function PaymentBanner() {
  const pathname = usePathname();
  const [overdue, setOverdue] = useState(false);
  useEffect(() => {
    let live = true;
    fetch("/api/billing").then(async (res) => {
      const body = await res.json().catch(() => null);
      if (live && res.ok && body?.ok) setOverdue(body.data?.status === "past_due" || body.data?.status === "unpaid");
    }).catch(() => {});
    return () => { live = false; };
  }, []);
  if (!overdue || pathname.startsWith("/app/billing")) return null;
  return (
    <div role="status" data-testid="payment-banner" className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
      <TriangleAlert className="size-4 shrink-0" aria-hidden />
      <span>Your payment is overdue. Service is switched off after 72 hours without payment. Nothing is deleted.</span>
      <Link href="/app/billing" className="font-medium underline-offset-2 hover:underline">Update your card</Link>
    </div>
  );
}
