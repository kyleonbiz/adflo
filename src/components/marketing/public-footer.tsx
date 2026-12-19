import Link from "next/link";

/** The links every public page ends with, so Security, Terms and Privacy are one click away wherever someone lands. */
export function PublicFooter() {
  return (
    <footer className="mx-auto max-w-5xl px-4 pb-10 sm:px-6">
      <nav aria-label="More from AdFlo" className="flex flex-wrap gap-x-5 gap-y-2 border-t pt-6 text-sm text-muted-foreground">
        <Link href="/" className="hover:text-foreground hover:underline">Home</Link>
        <Link href="/partners" className="hover:text-foreground hover:underline">Partners</Link>
        <Link href="/security" className="hover:text-foreground hover:underline">Security</Link>
        <Link href="/terms" className="hover:text-foreground hover:underline">Terms</Link>
        <Link href="/privacy" className="hover:text-foreground hover:underline">Privacy</Link>
      </nav>
    </footer>
  );
}
