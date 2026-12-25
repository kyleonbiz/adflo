import type { Metadata } from "next";
import Link from "next/link";
import { Brand } from "@/components/brand";

export const metadata: Metadata = { title: "Page not found", robots: { index: false } };

/** Shown for any address that does not exist, so a mistyped or old link still leads somewhere. */
export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 px-4 py-10 text-center">
      <Brand href="/" />
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">This page could not be found</h1>
        <p className="mt-2 text-sm text-muted-foreground">The link may be old or mistyped. If someone sent it to you, ask them for a new one.</p>
      </div>
      <div className="flex flex-wrap justify-center gap-3 text-sm font-medium">
        <Link href="/" className="inline-flex h-11 items-center rounded-lg bg-primary px-5 text-primary-foreground outline-none hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">Go to the home page</Link>
        <Link href="/login" className="inline-flex h-11 items-center rounded-lg border px-5 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring">Log in</Link>
      </div>
    </main>
  );
}
