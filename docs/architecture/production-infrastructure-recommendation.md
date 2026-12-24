# IPM Production Infrastructure Architecture Recommendation (`Q08` / `Q12`)

**Status:** Recommended for Controlled Pilot (`Joka, Kolkata` initial scale: 5 to 50 properties)  
**Design Goal:** Zero or minimal recurring monthly cost with strict security, external PostgreSQL ACID integrity, private document storage, and tested daily backup/recovery.

---

## 1. Recommended Stack (Zero-Cost / Low-Cost Pilot Architecture)

| Layer | Recommended Provider | Monthly Cost (Pilot) | Verified Free-Tier Limits & Constraints | Upgrade Trigger |
| :--- | :--- | :--- | :--- | :--- |
| **Next.js Application Host** | **Vercel (Hobby / Pro)** or **Single Low-Cost VPS / Render / Fly.io** | **INR 0** (Hobby, non-commercial test/staging) or **~USD 5-7/mo** (commercial VPS/Render/Fly) | Vercel Hobby is strictly for personal/non-commercial staging; commercial launch requires Vercel Pro (USD 20/mo) or a USD 5-7/mo Node/Docker host (e.g. Hetzner / DigitalOcean / Fly.io / Render Starter). | Commercial launch (`G5`): use a USD 5-7/mo Docker host (`Dockerfile` included) or Vercel Pro. |
| **External PostgreSQL** | **Neon Postgres (Free Tier)** | **INR 0 / mo** | 0.5 GB storage, 100 CU-hours/month compute, SSL required (`sslmode=require`), branching for isolated staging DB, 24h point-in-time restore on Free (7-30d on Launch USD 19/mo). | Storage > 400 MB or heavy concurrent load: upgrade to Neon Launch or Supabase Pro. |
| **Private Document Vault** | **Cloudflare R2 (Free Tier)** via `S3StorageAdapter` | **INR 0 / mo** | 10 GB-month storage, 1M Class A writes/mo, 10M Class B reads/mo, **zero egress fees**. Private bucket only (no public R2.dev URL). | Storage > 10 GB: USD 0.015/GB/mo. |
| **CRM Integration (`Q06`)** | **Zoho CRM Free Edition** | **INR 0 / mo** | Up to 3 users, standard `Leads` module only (`LiveZohoCrmAdapter` uses `/crm/v8/Leads/upsert`, no custom modules/fields). | > 3 CRM seats or custom workflows. |
| **Background Outbox Worker** | **Cron-triggered `/api/v1/admin/overview` or `pnpm worker:outbox`** | **INR 0 / mo** | Runs `processPendingOutbox` on a 1-5 minute cadence using external cron or systemd/container sidecar. | High-volume asynchronous events. |

---

## 2. Why This Architecture Fits IPM

1. **Zero Silent Fallbacks in Production (`IPM_ENV=production`):**
   - `src/db/client.ts` (`createDbClient`) throws `DATABASE_URL_REQUIRED_IN_PRODUCTION` if `DATABASE_URL` is missing when `IPM_ENV=production`.
   - `src/lib/integrations/zoho-crm.ts` (`createZohoAdapterFromEnv`) throws `ZOHO_CREDENTIALS_MISSING_IN_PRODUCTION` if `ZOHO_CLIENT_ID`, `ZOHO_CLIENT_SECRET`, or `ZOHO_REFRESH_TOKEN` is missing when `IPM_ENV=production`.
   - `src/lib/vault.ts` (`createVaultAdapterFromEnv`) selects `S3StorageAdapter` (AWS SigV4 signed REST client, zero extra npm dependencies) when `S3_BUCKET`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, and `S3_SECRET_ACCESS_KEY` are set, and throws `VAULT_STORAGE_CONFIG_MISSING_IN_PRODUCTION` if neither `S3_*` nor an explicit `IPM_VAULT_DIR` is configured in production.

2. **Private Document Security (`D04`, `T08`):**
   - Documents are never exposed via public bucket URLs or `/public/`.
   - All uploads and downloads pass through `/api/v1/documents` and `/api/v1/documents/[id]`, which enforce session authentication, scoped RBAC (`hasScopedAccess`), SHA-256 integrity verification, `Cache-Control: private, no-store`, and `X-Content-Type-Options: nosniff`.
   - For stateless hosts (Vercel, Cloud Run, Fly.io), `S3StorageAdapter` with a private Cloudflare R2 bucket avoids ephemeral local disk data loss. For single-VPS Docker deployments, a persistent host volume mounted at `/var/lib/ipm/vault` (`IPM_VAULT_DIR`) is equally supported.

3. **Backup & Disaster Recovery (`Q12` / `F53` / `T25`):**
   - **Target RPO:** 24 hours (daily automated snapshot via `scripts/backup-restore.ts` plus Neon database snapshots).
   - **Target RTO:** < 2 hours (provision fresh Neon branch/DB + run `pnpm db:migrate` + run `restoreJsonSnapshot` + redeploy container).
   - **Verification:** `scripts/backup-restore.ts` exports all 41 tables in FK dependency order and verifies SHA-256 checksums for every private document.

---

## 3. Staging vs. Production Isolation

- **Staging (`IPM_ENV=staging`):** Dedicated Neon staging database branch, separate private R2 bucket (`ipm-staging-vault`) or `.vault-staging/`, synthetic data only, optional Zoho sandbox/test leads.
- **Production (`IPM_ENV=production`):** Dedicated Neon production database (`sslmode=require`), separate private R2 bucket (`ipm-prod-vault`), live Zoho CRM Free credentials, and strict fail-loud startup checks.
