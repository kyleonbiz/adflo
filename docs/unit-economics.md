# Unit economics: cost of software and workspace against price

**Status: draft.** Prices and caps below come from the product. Fixed costs are **assumptions** marked `[confirm]`: replace them with the real bills before relying on any number.

## Price
- $99 per workspace per month, plus $10 per extra seat.

## Variable cost per workspace (worst case, at the caps)
| Item | Cap | Rate | Worst-case cost / month |
|---|---|---|---|
| AI actions (Claude Haiku 5.5, $0.10 in / $0.50 out per million tokens) | 300 actions, 3.6M-token backstop | blended at most $0.50 / MTok | **$1.80** at the backstop (3.6M tokens) |
| Storage | 20 GB | `[confirm]` Supabase storage ~$0.021 / GB beyond plan | ~$0.42 |
| Scanned-document reading (OCR, runs on our server) | 200 pages | compute only | ~$0 to a few cents `[confirm]` |
| Stripe fees | per payment | 2.9% + $0.30 | **$3.17** on $99 |
| Email | per message | `[confirm]` Google Workspace seat, flat | ~$0 marginal |

Worst-case variable cost is about **$5.50 per workspace per month (~5.5% of price)**. A typical workspace uses far less than the caps, so ~$3.5 (mostly Stripe).

## Fixed monthly costs `[confirm every line]`
| Item | Assumed |
|---|---|
| Supabase Pro (production) | $25 |
| Supabase staging project | $0 to $25 |
| Vercel Pro | $20 |
| Domain, Cloudflare (free tier) | ~$1 |
| Google Workspace (sender mailbox) | ~$7 |
| Plausible (if turned on) | ~$9 |
| **Total** | **~$62 to $87** |

## Break-even
Contribution per workspace is roughly $99 − $5.50 = **$93.50**. At ~$87 fixed cost, **one paying workspace covers the fixed costs**; every further one is margin, before your own time and any payroll.

## What to check each quarter
- Real Anthropic spend per workspace against the 300-action cap (Anthropic usage page).
- Supabase database size and egress against the plan limits (storage is the cost most likely to grow faster than revenue).
- Whether a customer on many seats is still profitable: seats add $10 revenue but also AI and storage use.
