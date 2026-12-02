# AdFlo + Addy: vision and first-release strategy

Source: "AdFlo + Addy: product vision, administrative-work automation, and first-release strategy" (conversation summary, December 2026).
Positioning follows `CLAUDE.md`. This is product direction, not a technical specification.

> AdFlo organizes business administration. Addy helps eliminate the work involved in managing it.

## Recommendation

Include Addy in the first release, focused and dependable: a useful administrative assistant, not an autonomous agent. Build the architecture so
she can grow into an assistant that does more of the administrative work customers handle by hand. Measure her by **administrative work
eliminated**, not by prompts, chats or clicks.

A chatbot tells you what to do, an assistant helps you do it, an administrative agent does the work within the permissions it has been given.

## Scope

| Version 1 (build now) | Defer until real customers show what is worth automating |
|---|---|
| Ask and retrieve: employees, assets, permits, compliance, E-Files | Sending email to employees or outside organizations |
| Administrative summaries: renewals, missing records, overdue items | Consequential changes without user approval |
| Document intelligence: read uploads, identify type and dates, for review | Fully autonomous workflows |
| Record preparation: prepare records, flag missing information, user saves | Complex integrations with external business systems |
| Reminders and tasks | Deciding compliance or employee eligibility |

Three stages: **Understand** (read, search, summarize) → **Assist** (prepare records, suggest updates, create tasks and reminders) →
**Execute** (complete authorized workflows across modules, with approvals).

## Architecture and safeguards

Pattern: request → interpret intent → find the module and action → check permissions → validate → ask for approval when needed → execute → audit log.

| Safeguard | Where it lives |
|---|---|
| Controlled functions, not database access | `src/lib/assistant/tools.ts`: a fixed tool list; records come from a trimmed snapshot, documents through the document service |
| Tenant separation | Records and documents are read under the caller's own session (row-level security); the model never receives another workspace |
| Roles on every read and write | Reads follow the role. A read-only role gets no write tool (`toolsFor`, `WRITE_TOOLS`), and write tools refuse if called anyway. Saves are still enforced by the database |
| Confirmation for deletes and consequential changes | `propose_*` cards need Approve; deletes ask twice; every one has Undo |
| Approval before external communication | Addy does nothing with email at all (`guardrails.ts`, eval) |
| Validation | Field rules in `guardrails.ts`; sensitive values (cards, SSNs, passwords) are refused |
| Audit log | Approvals, rejections and undos are written to Activity (`useAudit`) |
| No compliance verdicts | Stated in Addy's instructions and answers: she surfaces what needs attention, she does not certify |

## Where the product stood against the plan (audit, December 2026)

| V1 capability | Before | Now |
|---|---|---|
| Ask and retrieve (licenses, vendors, equipment, invoices, contacts, projects, tasks) | Built | Built |
| Ask and retrieve: team members | Missing | `person` rows (name, role, status, soonest credential expiry and how many credentials need attention; no contact details or notes) |
| Ask and retrieve: E-Files | Missing | `find_documents` |
| Administrative summaries | Built (`workspace_overview`, reports) | Built |
| Document intelligence | Certificate and bill reading existed in E-Files, not reachable by Addy | `read_document` for insurance certificates and invoices or receipts; policy numbers are left out; nothing is saved |
| Record preparation | Built (proposals, drafts) | Built |
| Reminders and tasks | Built | Built |
| Role checks for Addy's write actions | Only at save time, by the database | Also in the tool list, so a read-only role is told plainly |
| Audit trail | Built | Built |
| Deferred items (email, autonomy, integrations, eligibility decisions) | Not built, as planned | Unchanged |

## Since the audit

- **Certificate to license record:** reading a certificate returns one suggested license record per coverage (name, insurer, expiry); Addy offers to prepare each with `prepare_draft`, and the owner reviews and saves. The same for a license or permit's stated expiry.
- **More document types:** `read_document` also reads the stated dates (issued, starts, expires, renewal) of permits, licenses, certifications, warranties, contracts and HR documents (`src/lib/dms/keydates.ts`). It reports dates only, never validity or compliance.
- **Administrative work done by Addy:** the Activity page shows this month's records prepared, tasks created, reminders set and to-dos handled, counted from the log (`src/lib/assistant/work.ts`).

## Still to do

- Count documents read and time saved. Reads are not logged yet, and the figure on Activity is a floor, not a time estimate.
- Read the stated parties and amounts on contracts, and an HR document's person, once there is a reliable extractor.
- Link a found document straight to its place in E-Files (the page has no address-bar search yet).
- Run the live eval (`npm run eval:assistant`) with the document tools before relying on them with a real model.
