# IPM Gate G5 Production Readiness Assessment

**Date:** 2026-12-24 | **Baseline:** Verified Operational MVP & 5-Property Synthetic Pilot  
**Target:** Controlled Pilot Readiness (`Joka, Kolkata` — 5 apartments, 1 operator)

## 1. Completed & Independently Verified Capabilities (Technical MVP)
- **All P0 Features (`F01`–`F53`) Implemented:**
  - Identity, invitations, scoped RBAC, private `.vault/` storage, append-only `audit_events`, and durable `outbox_events` (`S0`).
  - Public Ibhan-branded website (`F01`, `F14`, `F52`) with `Ibhan Brand Guidelines v1.0` tokens, self-hosted fonts, supplied SVGs, and Nano Banana architectural photography (`§24`), with Sales (`F57`) disabled.
  - Owner acquisition, lead deduplication/merge/conversion, ownership verification, management agreements, complex/unit registry, inventory & key custody (`F11`), and owner offboarding (`F43`).
  - Inspections, readiness & remediation gate (`F12`), redacted public listings (`D34`), viewing conflict checks, applications, verification cases (`F18`/`T08`), exclusive reservations, and tenancy lifecycle including notice/renewal/exit (`F20`–`F24`, `F42`).
  - Service requests, triage & liability (`F28`), parent/child work orders, vendor onboarding & offboarding/reassignment (`F30`), quote revisions, independent QA, request closure/reopening (`F38`), preventive schedules (`F39`), invoices, owner statements, notifications (`F45`), CSV exports (`F47`), admin KPIs (`F51`/`T24`), and dynamic business rules (`F50`).
- **Verification Evidence:**
  - `pnpm lint` (`eslint .`), `pnpm typecheck` (`tsc --noEmit`), `pnpm build` (48 routes, 0 warnings).
  - Automated Vitest suites (`s0-foundation`, `s1-acquisition-onboarding`, `s2-s5-pilot-e2e`, `http-api-e2e`, `s6-pilot-5-properties`, `p0-completion`: **6/6 files, 13/13 tests passed**) covering `T01`–`T25` and full 41-table + `.vault/` backup/restore (`scripts/backup-restore.ts`).
  - Automated Playwright browser suite (`tests/e2e/t26-browser-e2e.spec.ts` + `scripts/seed-e2e.ts`: **2/2 tests passed in Microsoft Edge**) covering `T26`, `F01`, `F14`, `F25`, `F26`, `F35`/`F36`, `F44`, `F49`, `F50`, `F52`, and `F57` across public pages and all 4 authenticated role portals.
- **Staging, Infrastructure & Rollback Readiness:**
  - `.env.staging.example` and `.env.production.example` separate staging vs production configuration and secrets.
  - `docs/architecture/production-infrastructure-recommendation.md` evaluates zero/low-cost hosting (Docker/VPS or Vercel), Neon Postgres Free, and Cloudflare R2 private storage (`S3StorageAdapter` in `src/lib/vault.ts`).
  - `Dockerfile` and `.dockerignore` provide a portable container deployment candidate.
  - Production fail-loud guards (`IPM_ENV=production`) prevent silent fallback to PGlite, `MockZohoCrmAdapter`, or unconfigured vault directories, verified by unit tests in `tests/p0-completion.test.ts`.
  - `scripts/verify-external-postgres.ts` and `scripts/verify-zoho-live.ts` fail loudly when credentials are absent.
  - `docs/operations/runbook.md` documents migrations, backup/restore, monitoring (`/api/v1/health`, `quarantinedOutbox`), outbox recovery, and Git/data rollback procedures.

## 2. Unresolved External Dependencies (Outside Repo Control)
1. **External PostgreSQL Verification (`Q08`):** Migrations (`0001`–`0006`) and tests are verified on `@electric-sql/pglite` (real PostgreSQL WASM engine). Verification against an external PostgreSQL server (`DATABASE_URL`, e.g., Neon Postgres) is required before staging/production deployment.
2. **Live Zoho CRM Free Verification (`Q06`):** `LiveZohoCrmAdapter` (`src/lib/integrations/zoho-crm.ts`) is implemented for Zoho v8 `Leads/upsert` but **not live-tested** because Zoho OAuth credentials (`ZOHO_CLIENT_ID`, `ZOHO_CLIENT_SECRET`, `ZOHO_REFRESH_TOKEN`) are not yet provisioned.

## 3. Decisions Requiring Founder Approval Before Live Customer Onboarding
- `Q01`–`Q05`, `Q08`–`Q12` in `docs/decisions/Q01-Q13-decision-register.md`.
- **Deferred (Not G5 Blockers):** `F54` (`Q07`), `F55`, `F56`, `F57` (`Q13`).

## 4. Release Recommendation
- **Ready for:** Controlled synthetic staging/demo and external PostgreSQL smoke testing.
- **Not Yet Authorised for:** Live customer onboarding, real PII/KYC document collection, or live financial operations until external PostgreSQL + Zoho sandbox checks pass and Founder signs off `Q01`–`Q05`, `Q08`–`Q12`.
