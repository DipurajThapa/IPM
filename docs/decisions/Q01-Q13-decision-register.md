# IPM Consolidated Founder Decision Sheet (`Q01`–`Q13`)

**Date:** 2026-12-24 | **Purpose:** Provide the Project Owner with a consolidated, decision-ready summary of all 13 open questions from `docs/spec/master.md`, classified by actual impact.

> **Important:** Synthetic testing uses safe, reversible defaults (`0` auto-approve limit, `MockZohoCrmAdapter`, manual payment recording). No unapproved commercial, financial, or legal rules are active.

## Summary by Impact Category
- **Blocks Development Completion:** **None** (all P0 MVP features `F01`–`F53` are implemented with configurable defaults).
- **Blocks Technical Integration Verification:** `Q06` (Zoho CRM Free OAuth credentials), `Q08` (Production PostgreSQL / hosting / object storage selection).
- **Blocks Live Commercial Operations & Customer Onboarding (`G5` Live):** `Q01`, `Q02`, `Q03`, `Q04`, `Q05`, `Q09`, `Q10`, `Q11`, `Q12`.
- **Future Phases Only (`P1` / `P2` — NOT a G5 MVP blocker):** `Q07` (`F54` External ERP), `Q13` (`F57` Property Sales/Resale).

---

| ID | Question | Recommended Option | Rationale | Alternatives | Implications & Approval Required |
|---|---|---|---|---|---|
| **Q01** | Service packages, fees, brokerage & GST | Percentage management fee + configurable GST flag per agreement | Simple, aligns with Joka pilot (`10%` default in synthetic fixture); `management_agreements` supports `percentage` or `fixed_paise` | Flat monthly retainer; tiered package | Commercial operations & invoicing; **Founder + CA/Tax advisor** |
| **Q02** | Rent & deposit collection model | Direct owner receipt; IPM records & reconciles evidence only (`no custody`) | Avoids custodial wallet/RBI regulatory scope in MVP (`F56` deferred) | IPM custodial collection + payout | Financial/legal liability; **Founder + Legal** |
| **Q03** | Maintenance approval limits & emergency spend | Fail-closed (`auto_approve_max_paise: 0`); explicit owner/operator approval | Prevents unauthorised spending (`R07`, `R08`); configurable via `F50` `/api/v1/admin/rules` | Pre-approved petty-cash cap (e.g., ₹2,000) | Spend authority & owner disputes; **Founder** |
| **Q04** | Inspection frequency & SLA targets | 2 planned inspections/year; `4h / 24h / 72h / 168h` internal SLA targets | Matches Brand Guidelines p. 5–6; configurable in `rule_configs` without public guarantees | Quarterly inspections; custom SLAs per tier | Staffing capacity & expectations; **Founder** |
| **Q05** | Verification evidence & retention policy | Consent-gated `verification_cases`; store status + restricted docs, purge after expiry | Minimises PII risk (`A07`, `R05`, `R19`); DPDP Act alignment | Store full KYC scans long-term | Privacy/compliance; **Founder + Legal** |
| **Q06** | Zoho CRM Free entitlements & credentials | Connect Zoho CRM Free v8 API (`Leads/upsert`, 3 users, 5,000 credits/day) | Zero licence cost; `LiveZohoCrmAdapter` is built and ready for credentials | Manual CSV export fallback indefinitely | Blocks **live CRM verification**; **Founder / Technical Owner** |
| **Q07** | External ERP selection (`F54`, P1) | Defer external ERP; keep vendor ops & subledger inside PMS core | Avoids premature complexity/cost (`A18`); `P1` only | Integrate Zoho Books / Tally later | **Does NOT block G5**; **Founder (Post-Pilot)** |
| **Q08** | Hosting, PostgreSQL & private storage vendor | Next.js host + Neon Postgres (free tier) + S3/R2 private bucket | Zero-cost pilot start; `DbClient` & `StorageAdapter` already abstracted | Self-hosted VPS + local Postgres | Blocks **staging/production deploy**; **Founder / Technical Owner** |
| **Q09** | Public listing approval & refresh window | Manual admin publish + 14-day staleness review | Prevents stale/misleading listings (`R02`) | Auto-unpublish after 30 days | Operational discipline; **Founder** |
| **Q10** | Standard agreement, notice & deposit deduction rules | Standardise 1-month notice & photo-evidenced deposit deductions | Protects both owner and resident; enforced in `WF12` (`F42`) | Case-by-case custom clauses | Legal enforceability; **Founder + Legal** |
| **Q11** | Vendor vetting, rate cards & emergency replacement | Admin-vetted onboarding + independent QA (`SELF_QA_PROHIBITED`) | Ensures workmanship quality (`R10`, `WF10`) | Open vendor marketplace (out of scope) | Vendor SLA & liability; **Founder** |
| **Q12** | Backup retention, RPO/RTO & support ownership | Daily automated DB + `.vault/` snapshot (`RPO <= 24h`), founder + operator on-call | Matches pilot scale; `scripts/backup-restore.ts` verified | Hourly WAL archiving (for paid tier) | Operational continuity; **Founder / Technical Owner** |
| **Q13** | Property sales/resale eligibility (`F57`, P2) | Keep Sales routes/UI disabled until separate regulatory & RERA review | Prevents unapproved brokerage promises (`§2.1`) | Enable after separate P2 gate | **Does NOT block G5**; **Founder + Legal (P2)** |
