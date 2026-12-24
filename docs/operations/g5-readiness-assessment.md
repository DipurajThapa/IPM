# IPM Gate G5 Production Readiness Assessment

**Date:** 2026-12-24 | **Baseline:** Verified Deployment Candidate (Post-`9e6e763`)  
**Target:** Controlled Pilot Readiness (`Joka, Kolkata` — 5 apartments, 1 operator)

## 1. Completed & Independently Verified Capabilities
- **All P0 Features (`F01`–`F53`, except external live Zoho `F46`) Implemented & Verified:**
  - Identity, invitations, scoped RBAC, private `.vault/` + `S3StorageAdapter` (Cloudflare R2/S3), append-only `audit_events`, and durable `outbox_events` (`S0`).
  - Public Ibhan-branded website (`F01`, `F14`, `F52`) with `Ibhan Brand Guidelines v1.0` tokens, self-hosted fonts, supplied SVGs, Nano Banana architectural photography, skip-to-main-content link, `focus-visible` outlines, and Sales (`F57`) disabled.
  - Owner acquisition, lead deduplication/merge/conversion, ownership verification, management agreements, complex/unit registry, inventory & key custody (`F11`), and owner offboarding (`F43`).
  - Inspections, readiness & remediation gate (`F12`), redacted public listings (`D34`), viewing conflict checks, applications, verification cases (`F18`/`T08`), exclusive reservations, and tenancy lifecycle including notice/renewal/exit (`F20`–`F24`, `F42`).
  - Service requests, triage & liability (`F28`), parent/child work orders, vendor onboarding & offboarding/reassignment (`F30`), quote revisions, independent QA, request closure/reopening (`F38`), preventive schedules (`F39`), invoices, owner statements, notifications (`F45`), CSV exports (`F47`), admin KPIs (`F51`/`T24`), and dynamic business rules (`F50`).
- **Verification Evidence:**
  - `pnpm lint` (`eslint .`), `pnpm typecheck` (`tsc --noEmit`), `pnpm build` (40 static pages, 53 routes, 0 warnings).
  - Automated Vitest suites: **6/6 files, 13/13 tests passed** covering `T01`–`T25`, 41-table + `.vault/` backup/restore (`scripts/backup-restore.ts` supporting both `LocalVaultAdapter` and `StorageAdapter`), and `IPM_ENV=production` fail-loud guards.
  - Automated Playwright browser suite (`tests/e2e/t26-browser-e2e.spec.ts`): **2/2 tests passed** in Microsoft Edge covering `T26`, public pages, Ibhan brand assets, and all 4 authenticated portals.
  - **Container & External PostgreSQL 16 Validation:** `docker build -t ipm-platform:local-check .` succeeded; `scripts/verify-external-postgres.ts` applied all 6 migrations (`0001`–`0006`) and verified **41 tables** on `postgres:16-alpine` (`pg.Pool`); containerized `ipm-platform:local-check` connected to `postgres:16-alpine` and returned `200 OK` on `/api/v1/health`.
- **Infrastructure Pricing & Commercial Terms Validated (`docs/architecture/production-infrastructure-recommendation.md`):**
  - Vercel Hobby prohibits commercial use; **Fly.io** (Mumbai `bom`, ~USD 3.69–6.70/mo) + **Neon Postgres Free** (1 GB storage, 100 CU-hr/mo, USD 0/mo) + **Cloudflare R2 Free** (10 GB, USD 0 egress, USD 0/mo) + **Zoho CRM Free** (USD 0/mo) is recommended as the most economical compliant commercial stack.

## 2. Exact Remaining Blockers Before Live Production Release
1. **Cloud Hosting & External PostgreSQL Deployment (`Q08`):** Provision and smoke-test the chosen production/staging host (Fly.io / Render) + Neon Postgres (`DATABASE_URL` with `sslmode=require`).
2. **Live Cloudflare R2 / S3 Bucket Test:** Provision private R2 bucket (`S3_*` credentials) and verify live upload/download/backup-restore against remote object storage.
3. **Live Zoho CRM Free Verification (`F46` / `Q06`):** Provision Zoho Free OAuth credentials (`ZOHO_CLIENT_ID`, `ZOHO_CLIENT_SECRET`, `ZOHO_REFRESH_TOKEN`) and run `scripts/verify-zoho-live.ts` with synthetic leads.
4. **Founder, Legal & CA Approvals:** Sign off `Q01`–`Q05`, `Q08`–`Q12` in `docs/decisions/Q01-Q13-decision-register.md`.

## 3. Release Recommendation
- **Ready for:** Remote staging deployment as soon as cloud credentials (`DATABASE_URL`, `S3_*`, `ZOHO_*`) are provisioned.
- **Not Yet Authorised for:** Live customer onboarding, real PII/KYC document collection, or live financial operations until the 4 blockers above are resolved and Founder grants explicit Gate G5 release authorisation.
