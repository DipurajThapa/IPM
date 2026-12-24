# IPM Production Infrastructure Architecture Recommendation (`Q08` / `Q12`)

**Status:** Validated Against Current Provider Terms & Limits (2026-12-24)  
**Target Scale:** Controlled Pilot (`Joka, Kolkata`: 5 to 50 properties)  
**Most Economical Viable Commercial Configuration:** **Fly.io** (Mumbai `bom` region, ~USD 3.69 to 6.70/mo) + **Neon Postgres Free** (USD 0/mo) + **Cloudflare R2 Free** (USD 0/mo) + **Zoho CRM Free** (USD 0/mo) = **~USD 3.69 to 7.00/month** total recurring infrastructure expenditure.

---

## 1. Provider Pricing, Commercial-Use Terms & Resource Limits

| Layer | Option Evaluated | Cost | Commercial-Use Terms & Verified Limits | Verdict |
| :--- | :--- | :--- | :--- | :--- |
| **Next.js Host (Staging Only)** | **Vercel Hobby** | USD 0/mo | **Commercial use strictly prohibited** under Vercel ToS (personal/non-commercial only; 100 GB transfer, 1M invocations, auto-paused on cap). | Staging / personal demo only; **not valid for commercial launch**. |
| **Next.js Host (Recommended Commercial)** | **Fly.io** (`Dockerfile`) | **~USD 3.69/mo** (512 MB) or **~USD 6.70/mo** (1 GB) | **Commercial use allowed.** Pure pay-as-you-go with USD 0 workspace fee; supports Mumbai (`bom`) region for low Kolkata latency; egress ~USD 0.04-0.12/GB in APAC/India. | **Recommended** for lowest-cost compliant commercial Node/Docker runtime. |
| **Next.js Host (Alternative)** | **Render Starter** / **Vercel Pro** | USD 7/mo compute (+ USD 0 Hobby or USD 25/mo Pro team) / USD 20/seat/mo | Render Free (USD 0) sleeps after 15 min inactivity (unsuitable for production); Render Starter (USD 7/mo) is always-on 512 MB RAM, 0.5 CPU. Vercel Pro (USD 20/seat/mo) includes 1 TB transfer and USD 20 usage credit. | Viable alternatives if Founder prefers managed PaaS over Fly.io. |
| **External PostgreSQL** | **Neon Postgres (Free Tier)** | **USD 0/mo** | **1 GB storage** per project, **100 CU-hours/mo**, autoscaling up to 2 CU, 10 branches (for isolated staging), 5 GB egress, scale-to-zero after 5 min idle. Launch plan: USD 0 base + USD 0.106/CU-hr + USD 0.35/GB-mo. | **Recommended** for pilot; upgrade to Launch when storage > 800 MB or always-warm compute is needed. |
| **Private Document Vault** | **Cloudflare R2 (Free Tier)** via `S3StorageAdapter` | **USD 0/mo** | **10 GB-month** Standard storage, **1M Class A writes/mo**, **10M Class B reads/mo**, **USD 0.00 egress**. Beyond free tier: USD 0.015/GB-mo (adjusting to USD 0.0185/GB-mo in 2027). Private bucket only. | **Recommended** for stateless container hosts; zero egress protects document-heavy portals. |
| **CRM Integration (`Q06`)** | **Zoho CRM Free Edition** | **USD 0/mo** | Up to 3 users, standard `Leads` module only (`LiveZohoCrmAdapter` uses `/crm/v8/Leads/upsert`, no custom fields/modules assumed). | **Recommended** for pilot; zero license cost. |

---

## 2. Production Security, Fail-Loud & Recovery Guarantees

1. **Zero Silent Fallbacks (`IPM_ENV=production`):**
   - `src/db/client.ts` (`createDbClient`) throws `DATABASE_URL_REQUIRED_IN_PRODUCTION` if `DATABASE_URL` is missing.
   - `src/lib/integrations/zoho-crm.ts` (`createZohoAdapterFromEnv`) throws `ZOHO_CREDENTIALS_MISSING_IN_PRODUCTION` if Zoho credentials are missing.
   - `src/lib/vault.ts` (`createVaultAdapterFromEnv`) selects `S3StorageAdapter` (AWS SigV4 signed REST client) when `S3_*` is set, and throws `VAULT_STORAGE_CONFIG_MISSING_IN_PRODUCTION` if neither `S3_*` nor `IPM_VAULT_DIR` is set.
2. **Private Document Access & Backup (`D04`, `T08`, `F53`):**
   - All uploads/downloads enforce session auth, scoped RBAC (`hasScopedAccess`), SHA-256 verification, `Cache-Control: private, no-store`, and `X-Content-Type-Options: nosniff`.
   - `scripts/backup-restore.ts` (`exportJsonSnapshot` / `restoreJsonSnapshot`) supports both `LocalVaultAdapter` (`vaultRoot`) and `StorageAdapter` (`S3StorageAdapter`) for complete 41-table + remote R2 document backup and restore.
   - **Recovery Targets (`Q12`):** RPO <= 24 hours (daily snapshot + Neon snapshots), RTO < 2 hours.

---

## 3. Expenditure Approval Summary for Founder (`Q08`)
- **Staging (Pre-Launch):** **USD 0/month** (Neon Free + Cloudflare R2 Free + Zoho Free + local Docker or non-commercial staging).
- **Commercial Pilot Launch (`G5`):** **~USD 3.69 to 7.00/month** for commercial Next.js container hosting (Fly.io Mumbai `bom` or Render Starter), plus domain/DNS renewal (~USD 10-15/year).
