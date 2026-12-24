# IPM Execution Backlog

## S0: Foundation (Gate G1: PASSED Technical)
- [x] **S0-01** Project scaffold: Next.js App Router + TypeScript + Tailwind v3 + ESLint + Vitest + PGlite DB adapter (`ADR-001`) — `npm run typecheck`, `npm run lint`, `npm test`, & `npm run build` verified
- [x] **S0-02** Core PostgreSQL migrations (`0001_s0_foundation.sql`): `persons`, `accounts`, `role_grants`, `sessions`, `organisations`, `documents`, `audit_events`, `outbox_events`, `integration_inbox`, `rule_configs`
- [x] **S0-03** Auth & server-side RBAC (`F04`, `F05`, `R01`): password hashing, invite tokens (single-use + expiry), session cookies, `session-guard.ts` & `hasScopedAccess()`, fail-closed default deny (HTTP `401`/`403` verified)
- [x] **S0-04** Append-only Audit Log & Outbox (`F49`, `D29`, `D30`): transactional `recordAudit()` & `enqueueOutbox()` + `trg_audit_events_immutable`
- [x] **S0-05** Private Document Vault (`F48`, `D27`): MIME/size validation, SHA-256 hash, `.vault/` + AWS SigV4 `S3StorageAdapter`, `VAULT_STORAGE_CONFIG_MISSING_IN_PRODUCTION` guard, per-request authorization check (`GET/POST` scopes & `403` negative tests verified over HTTP)
- [x] **S0-06** UI Primitives & Design System (`F52`): Ibhan Brand Guidelines v1.0 (Warm Linen `#F5F3EE`, Deep Plaster `#262924`, Slate `#5B7186`, Brushed Brass `#D4943A`, self-hosted fonts, p. 24 architectural photography), accessible form/loading/empty/error/forbidden states, skip-to-content + `#main-content`, responsive shell (`lg:` breakpoint), NO Sales tab *(`npm run test:e2e` `T26` `2/2` passed in 22.4s; `0` legacy `#0b1f3a`/`#f4f7fb`/`text-blue-700` tokens across `src/`)*
- [x] **S0-07** Backup/Restore script (`F53`, `T25`) & S0 acceptance tests (`T20`, `T21`, `T25`) + Independent PM Audit *(`scripts/backup-restore.ts` verified for all 41 tables + `.vault/`; `T26` Playwright pending)*

## S1: Owner Acquisition & Onboarding (Gate G2: CONDITIONAL)
- [x] **S1-01** Public pages (`UI-P01`, `UI-P02`, `UI-P03`, `UI-P06`, `UI-P07`, `UI-P08`, `F01`) *(10-section homepage, `/about`, `/blog`, `/register`, `/property-management`, `/accept-invite`, & `T26` Playwright `2/2` in 18.6s passed)*
- [x] **S1-02** Enquiry intake (`POST /api/v1/leads`) with idempotency key + consent + durable outbox (`F02`, `WF01`, `T01`) *(Domain + HTTP `T01` passed)*
- [ ] **S1-03** Zoho CRM Free mock/sandbox adapter + retry/quarantine worker (`F46`, `INT-01`, `WF15`, `T19`) *(`LiveZohoCrmAdapter` + `MockZohoCrmAdapter` fallback verified; live Zoho Free sandbox `Q06` execution pending credentials)*
- [x] **S1-04** Admin lead pipeline (`UI-A02`, `F03`, `T02`): qualification, duplicate detection, supervised merge, conversion *(Domain + HTTP + `AdminConsole` passed)*
- [x] **S1-05** Owner profile, ownership/authority verification & management agreements (`F06`, `F07`, `F08`, `WF02`, `T03`) *(Domain + HTTP `/properties/[id]/{ownerships,agreements}` passed)*
- [x] **S1-06** Complex & private unit registry (`F09`, `D04`, `D05`, `D06`, `T04`) *(Domain + HTTP `/complexes` & `/properties` passed)*

## S2: Property Readiness & Rentals (Gate G2: CONDITIONAL)
- [x] **S2-01** Inspections, key register & readiness gate (`F10`, `F11`, `F12`, `WF03`, `T04`) *(Domain + HTTP `/inspections`, `/properties/[id]/assets` (`F11`), `/properties/[id]/remediate` (`F12`), & `p0-completion.test.ts` passed)*
- [x] **S2-02** Approved public listing projection (`D12`, `D34`, `F13`, `F14`, `F15`, `UI-P04`, `UI-P05`, `T05`) — strict unit redaction *(Domain + HTTP `/admin/listings` + `/listings/[slug]` + `/rentals/[slug]` passed)*
- [x] **S2-03** Viewing appointments, rental applications, verification cases & exclusive reservation (`F16`–`F19`, `WF05`, `T06`–`T08`, `T14`) *(Domain + HTTP `/appointments`, `/applications`, `/verifications` + `T08` in `s6-pilot-5-properties.test.ts` passed)*

## S3: Tenancy & Financial Core (Gate G3: CONDITIONAL)
- [x] **S3-01** Tenancy agreement & move-in activation (`F20`, `F21`, `WF06`, `T07`) — no overlap constraint *(Domain + HTTP `/tenancies` passed)*
- [x] **S3-02** Rent charge schedule, payment evidence/allocation, deposit ledger (`F22`–`F24`, `WF07`, `D17`–`D19`, `D36`, `T09`, `T17`) *(Domain + HTTP + immutable ledger passed)*
- [x] **S3-03** Owner & Tenant self-service portals (`F25`, `F26`, `UI-O01`, `UI-T01`, `T20`) *(`OwnerPortalClient` & `TenantPortalClient` wired to `/api/v1/*`; Playwright pending)*
- [x] **S3-04** Renewal, notice, move-out exit & owner offboarding + exports (`F42`, `F43`, `F47`, `WF12`, `WF14`, `T10`, `T22`) *(`F42` notice/renewal, `F43` owner offboarding, `F47` CSV exports, `T10` exit, & `p0-completion.test.ts` passed)*

## S4: Service & Vendor Operations (Gate G4: CONDITIONAL)
- [x] **S4-01** Service request intake, triage & liability (`F27`, `F28`, `WF08`, `T11`) *(Domain + HTTP `/requests` + `triageServiceRequest()` + `p0-completion.test.ts` passed)*
- [x] **S4-02** Parent/child work orders, vendor onboarding & technician mapping (`F29`–`F31`, `WF09`, `WF10`, `T12`, `T13`) *(Domain + HTTP `/vendors` & `/work-orders` passed)*
- [x] **S4-03** Quote revisions, approvals, scheduling & vendor/technician queues (`F32`–`F36`, `UI-V01`, `UI-V02`, `T14`, `T16`, `T20`, `T21`) *(Domain + HTTP + `VendorPortalClient` wired)*
- [x] **S4-04** Completion QA, request closure/reopening, preventive tasks (`F37`–`F39`, `WF11`, `T15`, `T23`) *(Domain + HTTP QA/closure + `reopenServiceRequest()` + `/api/v1/preventive` + `p0-completion.test.ts` passed)*
- [x] **S4-05** Vendor invoices/payables & owner settlements (`F40`, `F41`, `WF13`, `T18`) *(Domain + HTTP `/invoices` & `/statements` passed)*

## S5: Unified Operations & S6: Pilot (Gate G5: CONDITIONAL Staging Ready)
- [x] **S5-01** Admin queues, Kanban, KPIs/scorecards, notifications, settings (`F44`, `F45`, `F50`, `F51`, `UI-A01`, `UI-A05`, `UI-A08`, `T24`) *(`AdminConsole` Preventive & Rules tab, `F50` `/api/v1/admin/rules`, `T24` DB KPIs, `F45` notifications, `p0-completion.test.ts`, & `T26` `/admin` Playwright passed)*
- [ ] **S6-01** 5-property synthetic pilot fixture & end-to-end verification (`T01`–`T26`) + Independent PM Gate G5 audit *(`tests/s6-pilot-5-properties.test.ts`, `tests/p0-completion.test.ts`, `npm run test:e2e` `T26` `2/2`, fail-loud `IPM_ENV=production` guards, `S3StorageAdapter` + `backup-restore.ts`, `Dockerfile` `pnpm@9.15.4` + `ipm-platform:local-check` image, `.env.*.example`, `runbook.md`, & `production-infrastructure-recommendation.md` verified; live production gated on git commit, Neon Postgres `Q08`, Cloudflare R2 `S3_*`, Zoho `Q06`, & Founder/Legal/CA sign-offs `Q01`–`Q05`, `Q08`–`Q12`)*
