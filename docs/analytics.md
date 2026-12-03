# Landing-page analytics (Plausible)

Cookie-free, no personal data, no cross-site tracking. Only the landing page (`/`) loads it; the app and Control center do not.

**Status: built, off.** It does nothing until the variable below is set.

1. Create a site in Plausible (cloud, or self-hosted) for `www.adflo.pro`.
2. Set `NEXT_PUBLIC_PLAUSIBLE_DOMAIN=www.adflo.pro` in Vercel (Production only) and redeploy.
3. The script and events go through our own address (`/stats/js/script.js`, `/stats/api/event`, rewritten in `next.config.ts`), so the visitor's browser makes no third-party request and the security policy needs no change.
4. **Before switching on:** add a line to the privacy page (edited in Control center) saying the landing page uses cookie-free, aggregate visit counts from Plausible. Nothing else is stored about the visitor.
