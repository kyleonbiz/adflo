import type { MetadataRoute } from "next";
import { CANONICAL_ORIGIN } from "@/lib/site-url";

/** Only the public pages. The app, Control center, share links and API routes are never listed. */
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${CANONICAL_ORIGIN}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${CANONICAL_ORIGIN}/launch`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${CANONICAL_ORIGIN}/administrative-software-for-contractors`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${CANONICAL_ORIGIN}/partners`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${CANONICAL_ORIGIN}/security`, changeFrequency: "yearly", priority: 0.4 },
    { url: `${CANONICAL_ORIGIN}/terms`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${CANONICAL_ORIGIN}/privacy`, changeFrequency: "yearly", priority: 0.3 },
  ];
}
