import Link from "next/link";
import { AdsChoiceLink } from "@/components/marketing/ads-tag";

/** The links every public page ends with, so Security, Terms and Privacy are one click away wherever someone lands. */
/** `adsChoice` adds the "Ad cookie choices" link: only for pages that carry the ad tag. */
export function PublicFooter({ adsChoice = false }: { adsChoice?: boolean }) {
  return (
    <footer className="mx-auto max-w-5xl px-4 pb-10 sm:px-6">
      <nav aria-label="More from AdFlo" className="flex flex-wrap gap-x-5 gap-y-2 border-t pt-6 text-sm text-muted-foreground">
        <Link href="/" className="hover:text-foreground hover:underline">Home</Link>
        <Link href="/partners" className="hover:text-foreground hover:underline">Partners</Link>
        <Link href="/security" className="hover:text-foreground hover:underline">Security</Link>
        <Link href="/terms" className="hover:text-foreground hover:underline">Terms</Link>
        <Link href="/privacy" className="hover:text-foreground hover:underline">Privacy</Link>
        {adsChoice && <AdsChoiceLink className="hover:text-foreground hover:underline" />}
      </nav>
    </footer>
  );
}
