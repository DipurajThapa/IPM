# ADR-001: Application Stack, Local PostgreSQL Runtime & Governance Baseline

- **Status:** Accepted (Reversible S0 Foundation Default per Blueprint §3 & Q08)
- **Date:** 2026-12-24
- **Scope:** S0 Foundation (`DEC-01` through `DEC-10`, `Q08`)

## Context
The IPM blueprint requires:
1. A modular monolith with shared backend, PostgreSQL relational database, and domain modules (`DEC-01`).
2. One responsive web application serving public pages and authenticated role-based portals (`DEC-02`).
3. Private object storage for reports, identity documents, and evidence (`DEC-05`).
4. Durable DB-backed outbox/job table for integrations and reminders (`DEC-04`).
5. Zero paid/cloud lock-in for local development (`Q08`).

The local machine has Node.js `v24.12.0`, `pnpm` `10.28.2`, and `git` `2.52.0`, but no local `psql` server.

## Decision
1. **Web & API Framework:** Next.js (App Router, TypeScript, Tailwind CSS) serving both SSR/RSC pages and `/api/v1/*` JSON endpoints.
2. **Database:** Standard PostgreSQL SQL migrations (`db/migrations/*.sql`) executed against `@electric-sql/pglite` (in-process WebAssembly PostgreSQL) for local development and automated Vitest integration suites. Production/staging switches to Neon Postgres or any PostgreSQL server via `DATABASE_URL` and `pg` without altering SQL migrations or domain queries.
3. **Validation & Security:** `zod` for typed API schemas, `bcryptjs` for password hashing, HMAC-SHA256 signed `HttpOnly` session cookies, server-side relationship-based RBAC (`R01`), and append-only `audit_events` (`D29`).
4. **Private Storage (`D27`):** Local `.vault/` directory behind a `StorageAdapter` interface with SHA-256 integrity hashing, MIME/size checks, and per-request authorization.
5. **Testing:** Vitest for unit, database constraint, authorization (`T20`/`T21`), and API integration tests; Playwright/headless browser checks for UI states (`T26`) when UI routes are wired.
6. **UI Reference Alignment:** Adopt the PrimeStay visual aesthetic (deep navy `#0B1F3A`, crisp white surfaces, slate borders, clean sans/editorial serif contrast) and BrightBuild process/metrics layout, while **strictly enforcing** Blueprint `F57` (no Sales tab) and `A04`/`R02`/`D34` (no private unit/block numbers on public cards).

## Consequences
- Zero external database daemon required for S0–S5 development and CI/CD verification.
- 100% real PostgreSQL constraint enforcement (UUIDs, foreign keys, `EXCLUDE`/`UNIQUE` partial indexes, optimistic `version` checks).
- Easily reversible: swap `PGlite` adapter for `pg.Pool` when `DATABASE_URL` points to an external PostgreSQL instance.
