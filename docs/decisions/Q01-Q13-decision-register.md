# IPM Founder Decision Register (`Q01`–`Q13`)

**Purpose:** Classify unresolved business, legal, integration, and deployment decisions so unaffected MVP engineering proceeds without artificial blockers while live-release gates remain strictly enforced.

| ID | Decision Required | Classification | Current Safe Default | Must Resolve Before |
|---|---|---|---|---|
| **Q08** | Hosting, identity, storage, and production database provider | **Blocks Deployment / Infra** | Next.js + local `.vault/` + PGlite locally; `DATABASE_URL` ready for Neon/Postgres | Gate G1 (Staging/Prod Deploy) |
| **Q06** | Zoho CRM Free account entitlements & OAuth credentials | **Blocks Integration Verification** | `MockZohoCrmAdapter` + durable outbox (`D30`) | Gate G2 (Live CRM Sync) |
| **Q07** | External ERP selection (`INT-02`) | **Blocks P1 Integration** | Embedded vendor/financial modules inside PMS core | P1 (`F54`) |
| **Q01** | Service packages, management fee %, brokerage & GST treatment | **Affects Commercial Operations** | Configurable draft terms (`fee_type`, `fee_value`); no public unconfirmed pricing | Gate G2 / G5 |
| **Q02** | Rent & deposit collection model (custodial vs direct-to-owner) | **Affects Commercial Operations** | Direct owner payments recorded/reconciled manually; no custodial wallet | Gate G3 / G5 |
| **Q03** | Maintenance approval limits, emergency spend & cost liability policy | **Affects Commercial Operations** | Fail-closed: no automatic spend; operator/owner explicit approval required | Gate G3 / G5 |
| **Q04** | Preventive inspection frequency, business calendar & SLA targets | **Affects Commercial Operations** | Configurable `recurring_schedules` & priority classes; no public SLA guarantee | Gate G3 / G5 |
| **Q11** | Vendor vetting criteria, rate cards, QA thresholds & emergency replacement | **Affects Commercial Operations** | Manual admin vendor approval; independent QA required (`SELF_QA_PROHIBITED`) | Gate G4 / G5 |
| **Q05** | Owner & tenant verification evidence retention & police verification process | **Required Before Live Onboarding** | Consent-gated `verification_cases` (`D15`); synthetic data only | Gate G2 / G5 |
| **Q09** | Public listing approval & staleness refresh window | **Required Before Live Onboarding** | Manual admin approval + explicit `last_verified_at` | Gate G2 / G5 |
| **Q10** | Standard agreement terms, notice period, renewal & deposit deduction rules | **Required Before Live Onboarding** | Configurable fields; no automated legal/rejection decisions | Gate G3 / G5 |
| **Q12** | Production RPO/RTO targets, backup retention & support ownership | **Required Before Live Onboarding** | Daily JSON + `.vault/` snapshot verified via `scripts/backup-restore.ts` | Gate G5 |
| **Q13** | Property sales/resale regulatory eligibility (`F57`) | **Required Before Live Onboarding (P2)** | Sales tab & routes disabled in MVP | Separate P2 Gate |
