# IPM Operational & Release Runbook

## 1. Environment Separation
- **Staging:** Uses `.env.staging` (`IPM_ENV=staging`), synthetic data only, isolated `DATABASE_URL` and `.vault-staging/`.
- **Production:** Uses `.env.production` (`IPM_ENV=production`), requires Gate G5 sign-off (`docs/operations/g5-readiness-assessment.md`), isolated `DATABASE_URL` and private vault storage.
- Never commit `.env*` secrets, `.vault*/`, or `.pglite/` to Git.

## 2. Database Migrations & External Verification
1. Take a pre-migration backup snapshot using `scripts/backup-restore.ts` (`exportJsonSnapshot`).
2. Run `pnpm db:migrate` (or `tsx scripts/verify-external-postgres.ts` against `DATABASE_URL`).
3. Verify `/api/v1/health` returns `200 OK`.

## 3. Backup & Restore Procedure (`F53` / `T25`)
- **Backup:** Run `exportJsonSnapshot(db, outPath, vaultRoot)` to capture all 41 tables in FK dependency order plus `.vault/` binary files.
- **Restore:** Provision clean PostgreSQL + `runMigrations(db)`, then run `restoreJsonSnapshot(db, snapshot, vaultRoot)` and verify row counts + SHA-256 document hashes.

## 4. Integration Outbox & Recovery (`D30` / `WF15`)
- Monitor `quarantinedOutbox` in `/admin` (Overview & Outbox tab) or `GET /api/v1/admin/overview`.
- For transient CRM/notification outages, click **Process / Replay Outbox** (`POST /api/v1/admin/overview`) or run `pnpm worker:outbox`.
- For `ZOHO_AUTH_EXPIRED`, rotate `ZOHO_REFRESH_TOKEN` in environment secrets and replay quarantined events.

## 5. Rollback Readiness
- **Application Rollback:** Re-deploy previous known-good Git commit (`git checkout <tag>` + `pnpm build` + `pnpm start`). All schema migrations (`0001`–`0006`) are additive and backward-compatible with previous read queries.
- **Data Rollback:** Restore pre-deployment JSON + `.vault/` snapshot into an isolated database and switch `DATABASE_URL` after verifying integrity.
