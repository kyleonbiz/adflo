# Spec: People (workforce and credentials)

Status: built (first version). Positioning: see `CLAUDE.md`. Source: "AdFlo Phase 1 Core Modules", Workforce & Credential Management.

## Purpose

Phase 1 is simple administrative recordkeeping, organization and reminders. People answers: **who is on the team, what credentials and
training do they hold, when do those lapse, and what equipment do they have?**

It is an administrative record, not HR or payroll software. It sits alongside the payroll system and does not replace it.

## What already existed, and is reused (not rebuilt)

| Need from the brief | Where it lives |
|---|---|
| Certifications, credential issue and expiry dates, reminders, renewal stages, supporting documents | **Licenses**. A credential is a License linked to a person. All reminder, dashboard, calendar and email behaviour is unchanged. |
| Supporting documents per employee | **E-Files** (HR category, search). The profile links to a search for the person's name. |
| New hire and offboarding paperwork | **Forms & Paperwork** packets ("New hire", "Offboarding"). |
| Equipment assigned to a person | **Equipment**, whose "Assigned to" matches the person's name. |

## What is new

- A **people** record kind (the roster). Stored like every other service in `workspace_records`; the only database change is allowing the new kind
  (`20261130120000_people_records.sql`). Access is unchanged: members read, editors and above write.
- A **People** page (`/app/people`): list, search, filters (active, former, credentials need attention), add and edit, mark former, delete, CSV export.
- A **profile** per person: their credentials with status, the equipment they have, notes, and a link to find their documents. It only reads from other services.
- Licenses gains an optional `personId` and a **Training** category. The form offers a Team member picker when a roster exists, and fills the holder from it.
- Equipment's "Assigned to" suggests roster names. It stays free text, so people outside the roster still work.

## The record

`name` (required), `role`, `kind` (employee, contractor, other), `status` (active, former), `email`, `phone`, `startedOn`, `endedOn`, `notes`, `createdOn`.

## Behaviour

- A credential belongs to a person by `personId`; older records match by exact holder name (case and spacing ignored). A link wins over a name.
- **Mark former** keeps the record and stamps the end date once. If they still have equipment, the page says so. Former people raise no credential alerts.
- Delete is separate and confirmed, with undo. Credentials linked to a deleted person stay in Licenses.
- Credential alerts for a person are the License alerts. There is no second reminder system.

## Out of scope (do not build)

Pay rates, tax or payroll forms, SSNs, performance reviews, scheduling and timesheets, a second document store, a second onboarding flow, login accounts
(Settings > Team controls who can sign in; the roster is separate because field crews often have no login).

## Later, if asked for

Per-person "add a credential" prefill, an equipment hand-back checklist when someone leaves, credential requirements per role.
