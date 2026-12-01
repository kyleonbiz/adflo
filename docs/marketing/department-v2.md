# AdFlo AI Marketing Department, v2 (five-agent team)

Prepared 2026-12-01. **Supersedes sections 0, 4, 6 and 7 of `first-assignment.md`.** Its website review (section 1), positioning guardrails (section 2), revenue math (section 3) and technology stack (section 5) still apply. Wedge, ICP and discovery script in `week1-wedge-icp-and-interview-script.md` still apply.

Starting facts: **0 customers, Stripe billing, founder approves drafts in spare moments** (small batches, never blocking).

## 1. The team

| # | Agent | One-line mission |
|---|---|---|
| 1 | **Researcher** | Find out what contractors struggle with and who to reach, with sources. |
| 2 | **Public Relations** | Earn trust and reach through press, associations, partners and a consistent voice. |
| 3 | **SEO team** (3 specialists) | Make AdFlo findable by contractors who search for help. |
| 4 | **Product** | Own the funnel and the product-market loop: what people do, what they want, what to test. |
| 5 | **Customer Management** | Onboard, support and keep customers; turn happy ones into proof and referrals. |

**Coordination:** you have no CMO agent in this list, so I (Claude, in this session) act as coordinator: weekly plan, conflict calls, Friday digest. If you want a separate CMO agent later, it is a prompt on top of this team, not new work.

### What changed and what I'm flagging
- **Dropped from the original ten:** Brand, Content, Social, Partnerships, Acquisition, Analytics, Retention. Their work is absorbed (table below), not abandoned.
- **Gap to decide:** nobody owns *outbound to the first 20 customers.* With 0 customers, that is the most important job. My proposal: **Researcher builds the lists, you hold the conversations, Customer Management runs pilots and onboarding,** and PR works the association/partner channel. Do not add an agent for this yet.
- **Brand guardrails are now shared rules**, not an agent. Every agent follows the positioning rules in `first-assignment.md` section 2, and PR owns the final voice check.

| Original job | Now owned by |
|---|---|
| Brand and positioning, messaging | PR (voice), Product (truth-check against the real product) |
| Content (articles, guides) | SEO (web content), PR (announcements, bylines) |
| Social and community | PR (drafts only; you post) |
| Partnerships | PR (associations, suppliers, bookkeepers, insurance agents) |
| Acquisition and conversion | Product (funnel and experiments), Customer Management (trial to paid) |
| Analytics | Product |
| Retention | Customer Management |

## 2. Agent charters

### 1. Researcher
- **Owns:** ICP and wedge validation; pains per trade (with source and quote); competitor and substitute map (spreadsheets, Drive, job software add-ons, certificate-of-insurance and equipment trackers; each claim verified); state license and CE rules (primary sources only); prospect and partner lists from public data; synthesis of your discovery calls.
- **Does not own:** deciding messaging or contacting anyone.
- **Outputs:** findings with a "so what for AdFlo" line; a weekly 1-page brief; ranked prospect lists with fit reasons.
- **Cadence:** weekly brief (Mon); competitor page diff (weekly); state-rule refresh (monthly).
- **KPIs:** findings used by another agent; discovery calls booked from its lists; share of claims with a primary source (target 100%).
- **Rules:** public sources only; no logins or private groups; mark every figure as verified, third-party or estimate.

### 2. Public Relations
- **Owns:** AdFlo's voice and claim library; founder story and bio; press and trade-publication outreach; podcast and guest-article pitches; expert-quote platforms; association, supplier, bookkeeper and insurance-agent relations; partner proposals and co-marketing ideas; product announcements; social drafts; review and directory listings.
- **Does not own:** pricing, referral terms, or sending anything.
- **Outputs:** pitch drafts, partner one-pagers, announcement drafts, monthly "earned coverage and partner" report.
- **Cadence:** weekly batch of 3 to 5 drafts for approval; monthly report.
- **KPIs:** partner conversations; active partners; referred trials; earned mentions and backlinks (shared with SEO); share of drafts approved without edits.
- **Rules:** nothing sent or posted without approval; no invented stats, customers or testimonials; compliance wording is "organized and aware," never "guaranteed"; disclose affiliation in communities; no fake accounts or artificial engagement.

### 3. SEO team (one lead, three specialist lanes)
| Lane | Owns |
|---|---|
| **Technical SEO** | Sitemap (now 3 pages), metadata, schema, speed, indexing, internal links, Search Console and Bing setup |
| **Content and keyword SEO** | Keyword and intent map (trade x state x problem), page plan, briefs, drafts of trade and state pages, guides, checklists |
| **Off-page and local SEO** | Directory and association listings, Google Business Profile, link targets (with PR), citations |
- **Does not own:** publishing, or claims about legal requirements without a linked primary source.
- **Outputs:** prioritised page plan, drafts and briefs, monthly opportunity list from Search Console.
- **Cadence:** weekly technical check; 2 pages or guides drafted per week from the plan; monthly opportunity review.
- **KPIs:** indexed pages; non-brand impressions and clicks; signups from organic; backlinks from relevant sites. **Expect 6 to 9 months to meaningful traffic;** the first 90 days are about shipping pages.
- **Rules:** a piece is written only if it has a target query or a named distribution use; no thin or duplicate pages; no state-specific legal claims without a primary-source link and "check your state board" language.

### 4. Product
- **Owns:** funnel measurement (visit, signup, first record added, activation, paid, churn, using Stripe and first-party events, privacy-friendly per the privacy policy); activation definition (the pilot plan's 15+ records in week 1); trial and onboarding experiments (trial length, assisted load, first-run checklist); home, pricing and signup conversion recommendations; voice-of-customer log and product feedback summary; checks that marketing claims match what the product really does.
- **Does not own:** roadmap decisions or price changes (recommends; you decide); engineering work (proposes tickets).
- **Outputs:** Friday scorecard; experiment briefs and readouts; monthly "what customers asked for" memo; claim-vs-product audit.
- **Cadence:** weekly scorecard; one experiment live at a time.
- **KPIs:** visitor to trial, trial to activated, activated to paid, CAC; every initiative has a stated metric and a result.
- **Rules:** one experiment at a time while volume is low; no conclusions from fewer than about 30 trials; a metric not tied to a decision is dropped.

### 5. Customer Management
- **Owns:** pilot management; onboarding calls and checklist (from `docs/support/onboarding-runbook.md`); welcome and lifecycle email drafts; support macros and FAQ; at-risk signals (no login in 14 days, no records added, reminders unopened); cancellation-reason capture; testimonial, case-study and referral requests; customer interview scheduling.
- **Does not own:** refunds, discounts, or contract terms (you); publishing any customer's name or words without their written OK.
- **Outputs:** onboarding status per account; weekly at-risk list; churn tags; permissioned testimonials and one case study from the pilots.
- **Cadence:** per-account check-ins in weeks 1, 2, 4; weekly at-risk list.
- **KPIs:** week-1 activation; 30-day retention; monthly logo churn under 3%; testimonials collected; referrals.
- **Rules:** drafts only; customer data stays inside AdFlo; messages identify AdFlo and include opt-out.

## 3. How they work together

```
Researcher  ->  finds a pain, a segment, a list, a rule
    |--> PR:       turns it into voice, pitches, partner asks
    |--> SEO:      turns it into pages and guides
    |--> Product:  checks it against the real product and tests it in the funnel
Product     ->  reports funnel + customer asks back to Researcher and PR
Customer Mgmt -> feeds proof, quotes and churn reasons to PR, SEO and Product
```

**Weekly rhythm (low-friction for your job):**
- **Mon:** Researcher brief and monitors run; Product scorecard.
- **Tue to Thu:** PR, SEO and Customer Management produce drafts.
- **Fri:** one batch of 5 to 10 items in the approval queue, each readable on a phone in about a minute: *what it is, why now, the metric, approve / edit / reject.* Items you skip simply wait; **nothing expires or auto-sends.**

**Shared rules for every agent:** every initiative has a one-page brief (objective, metric, target, owner, deadline, cost, kill criterion); every claim has a source or is marked "internal assumption"; nothing leaves AdFlo without `approved`.

## 4. Automation matrix (updated)
- **Runs by itself (internal only):** Researcher monitors and briefs; SEO technical checks and Search Console pulls; keyword clustering; Product scorecard; claim lint; first drafts.
- **Draft, then you approve:** site pages and posts; press, partner and outreach messages; social posts; lifecycle emails; testimonial requests; directory submissions.
- **Yours alone:** pricing and discounts; any spend; referral or partner terms; compliance, legal or security claims; use of a customer's name or data; contractors or agencies; commitments.
- **First to automate:** (1) Friday scorecard, (2) privacy-friendly measurement plus Stripe data, (3) SEO opportunity map, (4) prospect and partner list builder, (5) competitor diff, (6) draft pipeline with claim lint.

## 5. Revised 90-day plan (starting at 0 customers)

### Targets
| Day | Paying (base / stretch) | Other |
|---|---|---|
| 30 | 0 / 1 | 10+ discovery calls held; 3 pilots signed; measurement live |
| 60 | 2 / 3 | 2 testimonials; 5 partner conversations; 8 pages indexed |
| 90 | 4 / 6 | 1 active referral partner; 12+ indexed pages; documented trial-to-paid rate |

Starting from zero costs about a month against the earlier plan. **Base case at day 365 is now about $70K to $80K ARR; $100K is a stretch.**

### By agent
| Days | Researcher | PR | SEO team | Product | Customer Mgmt |
|---|---|---|---|---|---|
| **1 to 30** | Verify TDLR data; 20-name list from your network; call synthesis; competitor map | Voice and claim library; founder bio; TACCA and supplier target list; first 5 partner pitches (drafts) | Technical audit; sitemap and metadata fixes; Search Console and Bing; keyword map for Texas HVAC; draft /pricing and first 3 trade pages | Event plan; Stripe and funnel baseline; activation definition; trial experiment brief | Pilot offer and onboarding checklist; sign 3 pilots; welcome email drafts |
| **31 to 60** | Texas electrical research; 100-name outreach list | Send approved pitches; 2 guest-article pitches; first announcement | 6 guides and trade pages live; internal links; directory listings | Experiment 1 (trial length or assisted load); weekly scorecard | Week 1, 2, 4 check-ins; testimonial and case study (with permission) |
| **61 to 90** | Georgia HVAC sizing; monthly rule refresh | Co-branded renewal checklist with a partner; podcast and press pitches | 12+ indexed pages; link targets from PR; opportunity review | Experiment readout; claim-vs-product audit; 6-month plan input | Cancellation survey; at-risk flags; referral ask |

**Day 90 review:** keep, kill or double down on each channel using the kill criteria in `first-assignment.md`. **Spend: $0 to $150 per month; no paid ads.**

## 6. Decisions I need
1. **Is "Product and Customer management" two agents, as I assumed, or one?** (One merges Product and Customer Management into a single agent with a funnel-and-customer remit.)
2. **Is "SEO specialists" a team of three lanes, as I assumed?** If you want a single SEO agent, I'd keep the three lanes as checklists inside it.
3. **Do you want a dedicated CMO agent, or is me coordinating enough for now?**

Nothing will be published, sent, spent or committed without your approval.
