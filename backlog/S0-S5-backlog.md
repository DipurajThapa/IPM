# IPM Execution Backlog

## S0: Foundation (Gate G1: CONDITIONAL)
- [x] **S0-01** Project scaffold: Next.js App Router + TypeScript + Tailwind + Vitest + PGlite DB adapter (`ADR-001`) — `pnpm typecheck` & `pnpm test` verified
- [x] **S0-02** Core PostgreSQL migrations (`0001_s0_foundation.sql`): `persons`, `accounts`, `role_grants`, `sessions`, `organisations`, `documents`, `audit_events`, `outbox_events`, `integration_inbox`, `rule_configs`
- [x] **S0-03** Auth & server-side RBAC (`F04`, `F05`, `R01`): password hashing, invite tokens (single-use + expiry), session cookies, `hasScopedAccess()` relationship guard, fail-closed default deny *(Note: HTTP route tests & login IP/UA logging pending)*
- [x] **S0-04** Append-only Audit Log & Outbox (`F49`, `D29`, `D30`): transactional `recordAudit()` & `enqueueOutbox()` helpers *(Note: array recursion in `redactMetadata` pending)*
- [x] **S0-05** Private Document Vault (`F48`, `D27`): MIME/size validation, SHA-256 hash, `.vault/` storage, per-request authorization check *(Note: non-`property` entity scopes to be added in S1–S4)*
- [ ] **S0-06** UI Primitives & Design System (`F52`): PrimeStay-inspired navy/white theme, accessible form/loading/empty/error/forbidden states, responsive shell, NO Sales tab *(UI components built; `T26` Playwright check not yet run)*
- [ ] **S0-07** Backup/Restore script (`F53`, `T25`) & S0 acceptance tests (`T20`, `T21`, `T25`, `T26`) + Independent PM Audit *(`T20/T21/T22/T25` core tests passed; `F53` backup/restore script & `T26` Playwright pending)*

## S1: Owner Acquisition & Onboarding (Gate G2: CONDITIONAL Domain/DB)
- [x] **S1-01** Public pages (`UI-P01`, `UI-P02`, `UI-P03`, `UI-P06`, `UI-P07`, `UI-P08`, `F01`) *(Pages built; `T26` Playwright not yet run)*
- [x] **S1-02** Enquiry intake (`POST /api/v1/leads`) with idempotency key + consent + durable outbox (`F02`, `WF01`, `T01`) *(Domain `T01` passed & route built; HTTP route test pending)*
- [ ] **S1-03** Zoho CRM Free mock/sandbox adapter + retry/quarantine worker (`F46`, `INT-01`, `WF15`, `T19`) *(`MockZohoCrmAdapter` `T19` passed; live Zoho Free sandbox pending `Q06`)*
- [ ] **S1-04** Admin lead pipeline (`UI-A02`, `F03`, `T02`): qualification, duplicate detection, supervised merge, conversion *(Domain `T02` passed; `/admin` interactive UI pending)*
- [ ] **S1-05** Owner profile, ownership/authority verification & management agreements (`F06`, `F07`, `F08`, `WF02`, `T03`) *(Domain `T03` passed; interactive UI pending)*
- [x] **S1-06** Complex & private unit registry (`F09`, `D04`, `D05`, `D06`, `T04`) *(Domain `T04` passed & `/api/v1/properties` built; HTTP test pending)*

## S2: Property Readiness & Rentals (Gate G2: CONDITIONAL Domain/DB)
- [ ] **S2-01** Inspections, key register & readiness gate (`F10`, `F11`, `F12`, `WF03`, `T04`) *(Domain `T04` passed; `property_assets` CRUD, HTTP routes & UI pending)*
- [ ] **S2-02** Approved public listing projection (`D12`, `D34`, `F13`, `F14`, `F15`, `UI-P04`, `UI-P05`, `T05`) — strict unit redaction *(Domain `T05` passed & `/rentals` + `/api/v1/listings` built; `/admin` editor & Playwright pending)*
- [ ] **S2-03** Viewing appointments, rental applications, verification cases & exclusive reservation (`F16`–`F19`, `WF05`, `T06`–`T08`, `T14`) *(Domain `T06`/`T07`/`T14` passed; `T08`, HTTP routes & UI pending)*

## S3: Tenancy & Financial Core (Gate G3: CONDITIONAL Domain/DB)
- [ ] **S3-01** Tenancy agreement & move-in activation (`F20`, `F21`, `WF06`, `T07`) — no overlap constraint *(Domain `T07` passed; HTTP routes & UI pending)*
- [ ] **S3-02** Rent charge schedule, payment evidence/allocation, deposit ledger (`F22`–`F24`, `WF07`, `D17`–`D19`, `D36`, `T09`, `T17`) *(Domain `T09`/`T17` + immutable ledger passed; HTTP routes & UI pending)*
- [ ] **S3-03** Owner & Tenant self-service portals (`F25`, `F26`, `UI-O01`, `UI-T01`, `T20`) *(Server-guarded shells built; interactive views pending)*
- [ ] **S3-04** Renewal, notice, move-out exit & owner offboarding + exports (`F42`, `F43`, `F47`, `WF12`, `WF14`, `T10`, `T22`) *(Domain `T10` exit passed; renewal, `F43` owner offboarding & `F47` exports pending)*

## S4: Service & Vendor Operations (Gate G4: CONDITIONAL Domain/DB)
- [ ] **S4-01** Service request intake, triage & liability (`F27`, `F28`, `WF08`, `T11`) *(Domain `T11` passed; triage helper, HTTP routes & UI pending)*
- [ ] **S4-02** Parent/child work orders, vendor onboarding & technician mapping (`F29`–`F31`, `WF09`, `WF10`, `T12`, `T13`) *(Domain `T12`/`T13` passed; HTTP routes & UI pending)*
- [ ] **S4-03** Quote revisions, approvals, scheduling & vendor/technician queues (`F32`–`F36`, `UI-V01`, `UI-V02`, `T14`, `T16`, `T20`, `T21`) *(Domain `T14`/`T16`/`T21` passed; `/vendor` guarded shell built; interactive queues & HTTP routes pending)*
- [ ] **S4-04** Completion QA, request closure/reopening, preventive tasks (`F37`–`F39`, `WF11`, `T15`, `T23`) *(Domain `T15`/`T23` passed; reopen, HTTP routes & UI pending)*
- [ ] **S4-05** Vendor invoices/payables & owner settlements (`F40`, `F41`, `WF13`, `T18`) *(Domain `T18` passed; HTTP routes & UI pending)*

## S5: Unified Operations & S6: Pilot (Gate G5: NOT_STARTED)
- [ ] **S5-01** Admin queues, Kanban, KPIs/scorecards, notifications, settings (`F44`, `F45`, `F50`, `F51`, `UI-A01`, `UI-A05`, `UI-A08`, `T24`) *(`/admin` guarded shell & `rule_configs` created; interactive UI, `F45`, `F51`, `T24` pending)*
- [ ] **S6-01** 5-property synthetic pilot fixture & end-to-end verification (`T01`–`T26`) + Independent PM Gate G5 audit *(1-property domain E2E `tests/s2-s5-pilot-e2e.test.ts` passed; 5-property pilot, `T24`/`T26`, full-table + `.vault/` backup/restore, & `Q01`–`Q13` pending)*
