# Advertising content

**Status: draft for owner approval.** Per `docs/advertising-plan.md`, nothing here goes live until the owner signs off, and a copy of each approved ad is kept. Paid channels stay gated by `docs/go-live-checklist.md`; the Google credit test is the only paid exception. Organic posts and referral emails can run during the soft launch.

## Voice

AdFlo sounds like a capable office manager who has seen every shoebox of paperwork: plain, specific, a little dry. It names the object (the contractor's license, the insurance certificate, the truck's registration) rather than a category.

**Say**
- Concrete nouns and real deadlines: "license renewal", "certificate of insurance", "warranty", "truck", "key".
- What the owner gets back: evenings, a calm renewal month, one place to look.
- The boundary, plainly: "Works alongside your accounting, payroll and project software."

**Do not say**
- "Unlock", "supercharge", "streamline", "seamless", "game-changing", "all-in-one", "revolutionize", "effortless", "AI-powered".
- Emoji, exclamation marks, or "New" badges.
- Anything that narrows AdFlo to compliance, inventory, a CRM, accounting or project management.
- Invented quotes, reviews, customer counts, savings figures, "certified", "guaranteed", or "legally compliant".
- A trial length in ads. The launch list promises a free trial at launch (January 15, 2027); the length is stated on the trial page.
- "Administrative management platform" or "Business Administrative Services".

**Name:** "Administrative Operations Platform". **Positioning line:** "AdFlo organizes business administration. Addy helps eliminate the work involved in managing it."

## Core message

One sentence: **The paperwork, deadlines and equipment records behind a trade business, kept in one place and reminded before anything lapses.**

Three proof points, each tied to something the product does today:
1. Licenses, insurance and warranties in one record, with reminders ahead of expiry.
2. Trucks, tools, equipment and keys tracked individually.
3. Sits beside the accounting, payroll and project software already in use. It does not replace them.

---

## 1. Google Search (responsive search ad)

Limits: headlines 30 characters, descriptions 90. The live pre-launch ad is in `scripts/google-ads/campaign.json`, which wins on any difference; use this set for the next test round.

**Headlines**

| # | Text |
|---|---|
| 1 | Contractor Admin, One Place |
| 2 | License Renewal Reminders |
| 3 | Track Insurance Certificates |
| 4 | Know Which Truck Has What |
| 5 | Warranties, Keys, Equipment |
| 6 | Paperwork Without the Pile |
| 7 | Works With Your Accounting |
| 8 | Administrative Operations |
| 9 | Deadlines You Won't Miss |
| 10 | Join the List, Free Trial |

**Descriptions**

1. Licenses, insurance, equipment and records in one place, with reminders before they lapse.
2. Sits beside your accounting and project software. Join the list for a free trial.
3. Less time on paperwork for owners and the office staff who keep the business running.

Pinning: none. Final URL: `https://www.adflo.pro/?utm_source=google&utm_medium=cpc&utm_campaign=<campaign>`.

**Sitelinks (25 characters, two 35-character description lines)**

| Link | Line 1 | Line 2 |
|---|---|---|
| For contractors | Licenses, insurance, equipment | Reminders before things lapse |
| Pricing | Per workspace, plus seats | See what a team of five costs |
| Security | How your records are protected | Roles, sign-in and backups |
| Talk to sales | Ask about your setup | We reply within a business day `[confirm]` |

---

## 2. Meta (Facebook and Instagram)

Test small, after the public launch plus one month. Check consent wording first (`docs/analytics.md`). Each variant: primary text, headline (40 characters), description (30), button "Learn more" or "Sign up".

**A. The renewal scramble**
- Primary: Your contractor license renews in 30 days. Your insurance certificate expired in March. The truck registration is in a glovebox somewhere. AdFlo keeps all of it in one place and reminds you before anything lapses.
- Headline: One place for the paperwork
- Description: Join the list for a free trial

**B. The office manager**
- Primary: You are the person who knows where the certificate of insurance is. AdFlo gives you one record for licenses, warranties, equipment and deadlines, so the answer is a search, not a phone call.
- Headline: Admin that stays organized
- Description: For the office behind the trade

**C. The boundary**
- Primary: Your accounting software handles the books. Your project software handles the jobs. Nothing handles the licenses, insurance, equipment and records in between. AdFlo does, and it works alongside the tools you already use.
- Headline: The admin layer your software skips
- Description: Join the list for a free trial

**D. Equipment**
- Primary: Which truck has the ladder rack? Who has the key to the Henderson job? Where is the warranty for the water heater you installed in 2024? Track each tool, vehicle and key by itself, with its paperwork attached.
- Headline: Know where everything is
- Description: Equipment and asset records

**Creative direction.** Real product screens only, with sample data labelled "Sample data". Flat, high-contrast frames in the brand navy (`docs/adflo-brand-colors.pdf`). No stock photos of smiling people in hard hats, no floating dashboards, no gradients behind text. One screen per ad, cropped tight enough that the type is readable on a phone.

---

## 3. LinkedIn (sponsored post, and organic from the owner's profile)

**Post 1: positioning**
> Most contractors we talk to run on three systems: accounting for the money, a project tool for the jobs, and a folder somewhere for everything else.
>
> The folder is where licenses expire, insurance certificates go missing and nobody remembers which truck the ladder rack came with.
>
> AdFlo is the Administrative Operations Platform for that third system. Records, paperwork, deadlines and equipment, kept in one place, with reminders before anything lapses. It works alongside your accounting, payroll and project software and does not replace them.
>
> Launching January 15, 2027. Join the list: https://www.adflo.pro/launch

**Post 2: the office role**
> Ask any office manager at a trade company what they actually do and the list is long: renewals, certificates, vendor paperwork, equipment records, the thing the inspector asked for on Tuesday.
>
> None of it is on a job board and all of it keeps the business open. We are building AdFlo for that work.

**Sponsored headline (70 characters):** The administrative layer for contractors and property managers
**Introductory text (150 characters):** Records, paperwork, deadlines and equipment in one place, beside your accounting software. Free trial at launch.

---

## 4. Organic posts for trade groups

Practical first, product second. Post as a person, answer questions, never paste a link in the first line. These are written for Facebook groups and forums; trim for each group's rules and read them first.

**Post 1: the one-list method**
> How I would keep track of everything that expires in a 6-person shop:
>
> 1. One list, not five. Contractor license, business license, general liability, workers comp, vehicle registrations, certifications.
> 2. For each: who it belongs to, the expiry date, and where the document lives.
> 3. A reminder 60 days out, not 7. Insurers and licensing boards are slower than you expect.
> 4. One person owns the list. When it is "everyone's", it is no one's.
>
> That is a spreadsheet and a calendar. It works until the shop gets busy. If you have a better system, I would like to hear it.

**Post 2: certificates of insurance**
> Question for the GCs and subs here: how do you track certificates of insurance from the people who work for you? We keep hearing "an email folder and hope".

**Post 3: equipment**
> Small thing that costs real money: not knowing which tools are on which truck. Do you tag them, list them, or wing it?

When someone asks what you are building, answer in one line and link only if asked: "AdFlo, an administrative operations platform for contractors. Licenses, insurance, equipment and records in one place."

---

## 5. Referral outreach (accountants and bookkeepers)

**Subject:** A place for the paperwork your clients keep losing

> Hi {first name},
>
> You probably see this before anyone: a contractor client whose insurance lapsed, a license nobody renewed, a vehicle the business cannot find the title for. It lands on your desk because there is nowhere else for it to go.
>
> I am building AdFlo, an administrative operations platform for contractors and property managers. It keeps licenses, insurance, equipment and records in one place and reminds the owner before anything expires. It works alongside your accounting software and does not touch the books.
>
> If a client of yours is drowning in this, I would be glad to set them up personally. I am also happy to show you in fifteen minutes so you can judge it first.
>
> {name}
> {postal address}
>
> If you would rather not hear from me again, reply "stop" and I will not write.

Rules: send one-to-one only to people you have a reason to contact, include the postal address and a way to opt out, check `isUnsubscribed` for any list send (`docs/advertising-plan.md`, "Compliance and conduct"). Any referral fee needs the owner's decision first.

---

## 6. Landing page and display variants

Headline and subhead pairs for tests on the main page. Keep the live hero unless a test wins.

| Audience | Headline | Subhead |
|---|---|---|
| Contractors | The paperwork behind the trade, in one place | Licenses, insurance, warranties and equipment, with reminders before anything lapses. |
| Office staff | Run the office without the folder of folders | Records, vendor paperwork and deadlines your whole team can find. |
| Property managers | Every property's paperwork, one record each | Permits, certificates, vendor documents and equipment, with reminders. Secondary market; run after the contractor track. |
| Boundary | The admin your other software was never built for | Works alongside accounting, payroll and project software. |

**Display banners (static, 300x250 and 728x90):** one line, one button.
- "Licenses expire. Reminders help." / Button: Join the list
- "Which truck has the ladder rack?" / Button: Join the list
- "The folder of folders, retired." / Button: Join the list

---

## 7. Short video (15 to 30 seconds)

Screen recording with captions only. No voiceover, no spoken voices; sound is optional and limited to quiet interface sounds. The full walkthrough script is `docs/walkthrough-video-script.md`.

| Time | On screen | Caption |
|---|---|---|
| 0-4s | A desk. A folder with a coffee ring. | Where is the certificate of insurance? |
| 4-10s | AdFlo records list, search for "insurance" | Search it. |
| 10-17s | A license with a reminder date highlighted | Reminded 60 days before it lapses. `[confirm lead time against the product]` |
| 17-23s | Equipment list, one truck open | Every truck, tool and key by itself. |
| 23-28s | End card: AdFlo logo, "The Administrative Operations Platform" | Join the list: adflo.pro/launch |

---

## 8. Email to the launch list

**Subject:** AdFlo opens January 15
**Preview:** Your free trial is ready when you are.

> You joined the AdFlo list, so here is the date: we open on January 15, 2027.
>
> AdFlo keeps your licenses, insurance, equipment and records in one place and reminds you before anything lapses. It works alongside your accounting, payroll and project software.
>
> On the 15th you will get one email with a link to start your free trial. Until then, the one thing worth doing is to gather the three documents you hunt for most often. They are the first things to put in.
>
> {sender name}
> {postal address} · Unsubscribe: {unsubscribeUrl}

---

## Approval checklist

- [ ] Owner has read and approved each piece before it runs. A copy or screenshot is saved.
- [ ] No claim goes beyond what ships today (check reminders lead time, equipment and key tracking against the live app).
- [ ] Launch date, pricing and trial wording match the live site.
- [ ] Sample data on any screen is labelled.
- [ ] Marketing emails carry the postal address and unsubscribe link.
- [ ] Meta and any pixel are held until consent wording is reviewed.
