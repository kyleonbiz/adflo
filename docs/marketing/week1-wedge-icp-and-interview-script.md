# Week 1: first wedge, ICP and discovery script

Prepared 2026-11-28. Decision made by the CMO because the founder has no trade or state preference. It is a **hypothesis to be confirmed or killed by the first 15 conversations**, not a finding.

## Decision

| Rank | Wedge | Why |
|---|---|---|
| 1 | **HVAC contractors, Texas** | Best fit with AdFlo's built-in equipment and asset tracking (units, trucks, tools) alongside licenses and insurance. Large, public, searchable licensee base. State continuing-education rule to anchor content (8 CE hours, incl. 1 hour of state law, per the [TDLR ACR CE page](https://www.tdlr.texas.gov/ACR/acrce.htm)). An ACCA-linked state association exists ([TACCA](https://www.acca.org/news/release/acca-partners-state-organizations)). |
| 2 | **Electrical contractors, Texas** | Same state, same public data source, same pages and partner playbook; reuse after the HVAC template works. |
| 3 | **HVAC, Georgia** | State association (CAAG) and a CE-tracking change (electrical CE recorded in CE Broker from Jan 2026), but I have no size data. Revisit at day 90. |

### Evidence and its limits
- TDLR reports **19,163 Air Conditioning Contractor licenses in FY25** (of 60,552 ACR licenses) per its [fact sheet](https://www.tdlr.texas.gov/media/pdf/ACR%20at%20a%20Glance.pdf). Third-party summaries put electrical contractors at about 14,000 licenses or about 8,800 businesses depending on definition; these come from blogs and data-scraper pages and **must be verified against TDLR open data**.
- License counts are not company counts and say nothing about company size. The **2 to 15 employee** filter cannot be derived from license data.
- I found **no data on how acutely small HVAC owners feel the paperwork pain.** One survey suggests small firms report *less* admin burden than large ones ([Procore](https://procore.com/jobsite/low-productivity-tasks-low-profits)). This is the main risk, and the interview script below tests it directly.
- Georgia and Florida were not sized. Nothing here ranks Texas HVAC above them by data; it ranks first on data availability (public license files, a named association, an existing CE rule to cite) and product fit.

## Kill / confirm criteria (by day 30)
- **Confirm** if at least 8 of 15 owners volunteer a license, insurance, certificate or equipment-tracking pain *unprompted*, and at least 5 say they would try AdFlo with their own records.
- **Switch to electrical or another state** if fewer than 4 of 15 describe the pain unprompted.

## ICP (first sprint)
- Owner-operated Texas HVAC contractor, **2 to 15 people**, residential or light commercial service/install.
- Has a license to renew, liability insurance with an expiry, vehicles, tools and units to track, and at least one person (owner, spouse, office manager) doing the paperwork.
- Works alongside QuickBooks or a bookkeeper, plus a field tool such as Jobber or Housecall Pro. **They are not replacing those** (the product boundary).
- **Disqualify:** wants AdFlo to replace accounting or job software; more than 50 employees; no one owns admin.
- **Buyer:** the owner. **Influencers:** bookkeeper, office manager, insurance agent.

## Discovery call script (20 minutes; no pitch for the first 15)
Open: "I'm building software for the paperwork side of running a contractor business. I'm not selling anything today. I want to learn how you handle it."

1. Walk me through the last time something expired or came due: license, insurance, a certificate, a registration. What happened?
2. Where do your licenses, insurance papers, vehicle registrations and equipment records live today?
3. Who does that work? How many hours a month?
4. When a customer, supplier, GC or insurer asks for a certificate or proof, what do you do?
5. Have you ever missed or nearly missed a renewal or deadline? What did it cost?
6. How do you keep track of trucks, tools and equipment (who has what, service dates)?
7. What software do you use now for accounting, scheduling or jobs? What do you wish it handled that it doesn't?
8. If you had a tool that tracked all of this and reminded you, what would make you trust it with your records? What would make you refuse?
9. (Only after question 8) Show Addy and the Licenses and Equipment screens. "Would you try this with your own records this week? What would stop you?"
10. Who else should I talk to: another owner, your bookkeeper, your insurance agent, an association contact?

**Log per call:** unprompted pains (verbatim quotes), tools in use, hours per month, trigger events, objections, whether they'd load real records, referral names. Quotes go to `mkt_findings`; none are used publicly without written permission.

## Week 1 to 2 task list
| Task | Owner | Done when |
|---|---|---|
| Download and verify TDLR open data; count ACR and electrical contractors; build a prospect table (business, city, public contact) | Research | Verified counts replace third-party figures |
| Identify 20 Texas HVAC owners reachable through your network, a supplier, an insurance agent or a bookkeeper | You + Research | 20 names, ranked |
| Book 15 discovery calls | You | 15 booked within 3 weeks |
| Draft per-state landing page (Texas HVAC license renewal and CE, certificate-of-insurance and equipment tracking) | Content + SEO | Brand-reviewed draft in approval queue |
| TACCA and local HVAC supplier outreach plan | Partnerships | 10 targets with fit rationale; messages drafted, not sent |

## Compliance guardrails for outreach
Public license data is a source of *names to research*, not permission to mass-contact. No emails, texts or calls go out without your approval; every message identifies AdFlo and offers opt-out; no auto-dialing or texting.
