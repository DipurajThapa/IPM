# IPM Operational & Release Runbook

## 1. Environment Separation & Fail-Loud Guards
- **Staging:** Uses `.env.staging` (`IPM_ENV=staging`), synthetic data only, isolated `DATABASE_URL` and `.vault-staging/` (or staging R2 bucket).
- **Production:** Uses `.env.production` (`IPM_ENV=production`), requires Gate G5 sign-off (`docs/operations/g5-readiness-assessment.md`), isolated `DATABASE_URL`, live Zoho credentials, and private vault storage (`S3_*` or explicit `IPM_VAULT_DIR`).
- **Fail-Loud Production Guarantees:** When `IPM_ENV=production`:
  - `createDbClient()` throws `DATABASE_URL_REQUIRED_IN_PRODUCTION` if `DATABASE_URL` is unset (no PGlite fallback).
  - `createZohoAdapterFromEnv()` throws `ZOHO_CREDENTIALS_MISSING_IN_PRODUCTION` if `ZOHO_CLIENT_ID`, `ZOHO_CLIENT_SECRET`, or `ZOHO_REFRESH_TOKEN` is unset (no MockZoho fallback).
  - `createVaultAdapterFromEnv()` throws `VAULT_STORAGE_CONFIG_MISSING_IN_PRODUCTION` if neither `S3_*` nor `IPM_VAULT_DIR` is configured.
- Never commit `.env*` secrets, `.vault*/`, or `.pglite/` to Git.

## 2. Database Migrations & External Verification
1. Take a pre-migration backup snapshot using `scripts/backup-restore.ts` (`exportJsonSnapshot`).
2. Run `pnpm db:migrate` (or `tsx scripts/verify-external-postgres.ts` against `DATABASE_URL`).
3. Verify `/api/v1/health` returns `200 OK` with `{ status: "ok", db: "connected" }`.

## 3. Private Document Storage (`S3StorageAdapter` / `LocalVaultAdapter`)
- Preferred for stateless hosts (Vercel, Cloud Run, Fly.io): configure `S3_ENDPOINT`, `S3_BUCKET`, `S3_REGION=auto`, `S3_ACCESS_KEY_ID`, and `S3_SECRET_ACCESS_KEY` pointing to a private Cloudflare R2 or S3 bucket.
- Single-VPS Docker deployments (`Dockerfile`): mount a persistent volume at `/var/lib/ipm/vault` and set `IPM_VAULT_DIR=/var/lib/ipm/vault`.

## 4. Backup & Restore Procedure (`F53` / `T25` / `Q12`)
- **Daily Cadence (RPO 24h / RTO < 2h):** Run `exportJsonSnapshot(db, outPath, vaultRoot)` daily to capture all 41 tables in FK dependency order plus private vault binary files, alongside managed PostgreSQL daily snapshots.
- **Monthly Restore Drill:** Provision a clean PostgreSQL database + `runMigrations(db)`, run `restoreJsonSnapshot(db, snapshot, vaultRoot)`, and verify row counts + SHA-256 document hashes.

## 5. Operational Monitoring & Outbox Recovery (`D30` / `WF15`)
- **Health Check:** Poll `GET /api/v1/health` every 60 seconds; alert on non-200 response or latency > 2000ms.
- **Outbox Queue:** Monitor `quarantinedOutbox` in `/admin` (Overview & Outbox tab) or `GET /api/v1/admin/overview`. Alert if `quarantinedOutbox > 0`.
- **Recovery:** For transient CRM/notification outages, click **Process / Replay Outbox** (`POST /api/v1/admin/overview`) or run `pnpm worker:outbox`.
- **Auth Rotation:** For `ZOHO_AUTH_EXPIRED`, rotate `ZOHO_REFRESH_TOKEN` in environment secrets and replay quarantined events.

## 6. Rollback Readiness
- **Application Rollback:** Re-deploy previous known-good Git commit (`git checkout <tag>` + `pnpm build` + `pnpm start`, or redeploy previous Docker image tag). All schema migrations (`0001`–`0006`) are additive and backward-compatible with previous read queries.
- **Data Rollback:** Restore pre-deployment JSON + vault snapshot into an isolated database and switch `DATABASE_URL` after verifying integrity.
