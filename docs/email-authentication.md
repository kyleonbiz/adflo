# Authenticating the sending domain (before outreach)

Mail goes out through Google Workspace SMTP. DNS could not be checked from this environment, so these are steps to do and then verify. The DNS host is whoever manages `adflo.pro` `[confirm]`.

1. **SPF:** one TXT record on `adflo.pro`: `v=spf1 include:_spf.google.com ~all`. Only one SPF record may exist; merge with any other sender (e.g. Stripe does not need it).
2. **DKIM:** Google Admin console > Apps > Google Workspace > Gmail > Authenticate email > generate key for `adflo.pro` (2048-bit), add the TXT record it shows at the host, then press Start authentication.
3. **DMARC:** TXT on `_dmarc.adflo.pro`: `v=DMARC1; p=none; rua=mailto:<mailbox you read>`. After 2 to 4 weeks of clean reports move to `p=quarantine`, later `p=reject`.
4. Check: send a test (Control center > Monitoring > Send me a test copy) to a Gmail address, open "Show original" and confirm SPF, DKIM and DMARC all say PASS. mail-tester.com gives a score too.
5. Outreach: send from a separate address/subdomain (e.g. `hello@`) in small volumes first, include a real postal address and a one-click unsubscribe, and keep complaints under 0.1%.
