# SBOSS Grievance System

Implements Part E, steps 1–4 of the build spec: monorepo scaffold, Prisma
schema + migration, a placeholder category seed, and the Ticketing Core API
(tickets, categories, subcategories). JWT auth, the resolver/admin consoles,
the outbox worker, and the WhatsApp/webform integrations are later steps and
are not built yet.

## Structure

```
apps/
  api/                 Ticketing Core API (Express + TS)
  worker/               placeholder — Outbox Worker (Part E step 7)
  resolver-console/     placeholder — React (Part E step 6)
  admin-console/        placeholder — React (Part E step 11)
  website/               placeholder — React (Part E step 10)
packages/
  db/                   Prisma schema, migrations, seed script
  shared-types/          TS types shared across apps
  design-tokens/         placeholder — Part C tokens as a shared package
```

## Setup

```
npm install
cp .env.example .env   # set DATABASE_URL to a real Postgres instance
npm run db:migrate     # applies packages/db/prisma/migrations
npm run db:seed        # loads the placeholder category tree + test identities
npm run api:dev        # starts the API on :4000
```

## Category seed data

`packages/db/prisma/seed.ts` seeds a small, representative Department →
Category → Subcategory tree (IT / HR / Payroll & Finance) plus a separate,
lighter TM/CM `REQUEST` category set under "Field Operations Support"
(ADR-007). **This is not the real category tree** — replace it once the
`Updated_categories_for_new_grievance.xlsx` data (reduced per the agreed
symptom-clubbing rules) is available.

## API surface built so far

```
POST   /api/tickets                      create ticket (grievance or, for TM/CM identities, request)
GET    /api/tickets                      list (query filters: teamId, status, ticketType, identityId)
GET    /api/tickets/:id                  ticket detail + message thread
PATCH  /api/tickets/:id                  update status / teamId / resolverId / priority
POST   /api/tickets/:id/reply            append a message; auto-transitions NEW/ASSIGNED -> IN_PROGRESS on resolver reply
POST   /api/tickets/:id/escalate         manual escalation
POST   /api/tickets/:id/attachments      record an already-uploaded file against a ticket

GET    /api/categories                   full tree; ?segment= and ?ticketType= filter it
POST   /api/categories                   admin: create category
POST   /api/subcategories                admin: create subcategory
```

Every ticket mutation writes an `AuditLog` row in the same transaction
(append-only, per the audit NFR). A `REQUEST`-type ticket is rejected with
403 unless the creating `Identity.role` is `TM` or `CM` (ADR-007), and 400 if
the chosen category isn't tagged for that `ticketType`.

Not yet built, on purpose: `/api/webhook/inbound`, `/api/webform/*`,
`/api/identity/lookup`, `/api/auth/login` — these depend on JWT auth (step
5), the Workline sync job (step 8), and the confirmed Route Mobile API shape
(ADR-003), none of which are in scope for this pass. There is also no
Postgres RLS enforcement yet — the schema supports it (team/department FKs
throughout) but enforcement is wired up alongside JWT auth in step 5, per
the `packages/db/prisma/schema.prisma` header comment.
