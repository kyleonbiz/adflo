# Captcha and two-step sign-in

## Captcha on sign-up, log-in, password reset (Cloudflare Turnstile)

**Status: built, off.** The forms show the check and send its token to Supabase only when the site key is set.

1. Cloudflare dashboard > Turnstile > add a widget for `www.adflo.pro` (managed mode). Copy the site key and secret.
2. Vercel (Production and Preview): `NEXT_PUBLIC_TURNSTILE_SITE_KEY=<site key>`. Redeploy.
3. Supabase dashboard (production project) > Authentication > Attack Protection > enable CAPTCHA, provider Turnstile, paste the secret.
4. Do 3 and 2 together. If Supabase enforces it before the site key is deployed, nobody can sign in; if the site key is deployed first, the forms work (the token is ignored).
5. Do the same on `adflo-staging` with Turnstile's test keys if you want the check there.

The security policy allows `challenges.cloudflare.com` only while the site key is set.

## Two-step sign-in for customers

Already built (authenticator app, recovery codes). In Supabase > Authentication > Sign In / Providers > Multi-Factor, confirm TOTP is enabled.
