import type { MetadataRoute } from "next";
import { CANONICAL_ORIGIN } from "@/lib/site-url";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // Signed-in screens and one-time links carry private data and are of no use in search results.
      // Sign-in pages are not blocked here: they carry a noindex tag, which crawlers can only see if they may fetch the page.
      disallow: ["/app", "/control", "/api", "/auth", "/share", "/agreement", "/form", "/invoice"],
    },
    sitemap: `${CANONICAL_ORIGIN}/sitemap.xml`,
  };
}
