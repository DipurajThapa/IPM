# IPM Requirements Traceability & Verification Matrix

**Baseline:** `docs/spec/master.md` (v1.0, 2026-12-24)  
**Rule:** A feature is `VERIFIED` only when its linked acceptance test(s) (`T01`–`T26`) pass with observable evidence in `docs/test/` and are audited by the Independent Project Manager Agent.

## Release Gates

| Gate | Scope | Status | Evidence / Blocker |
|---|---|---|---|
| G0 | Specification baseline & open decisions | PASSED (Baseline) | `docs/spec/master.md`, `ADR-001` |
| G1 | S0 Foundation (migrations, auth/RBAC, audit, vault, build) | PASSED (Technical) | `s0-foundation.test.ts` (4/4), `http-api-e2e.test.ts`, `p0-completion.test.ts` (1/1), `trg_audit_events_immutable`, `.vault/` `backup-restore.ts` (`T25`), `npm run typecheck` (0), `npm run lint` (0), `npm test` (6/6 files, 13/13 tests), `npm run build` (43/43 pages, 56 routes, 0 warnings), & `npm run test:e2e` (`T26` 2/2 in 18.6s) passed. |
| G2 | Acquisition & publish (`S1` + `S2` listings) | CONDITIONAL | `T01–T08, T14, T19, T26` domain, HTTP, & Playwright E2E passed; `/rentals/[slug]`, `/accept-invite`, & `/admin` UI built. External blockers: live Zoho sandbox (`Q06`) & `Q01/Q05/Q09` sign-offs. |
| G3 | Tenancy & financial (`S3`) | CONDITIONAL | `T07, T09, T10, T17, T26`, `F42` notice/renewal, `F43` owner offboarding, & `F47` CSV exports passed, `trg_ledger_entries_immutable`, & `/owner` + `/tenant` Playwright journeys passed. External blockers: `Q02/Q03/Q04/Q10` sign-offs. |
| G4 | Vendor operations (`S4`) | CONDITIONAL | `T11–T16, T18, T21, T23, T26`, `F28` triage, `F30` vendor offboarding, `F38` reopen, & `F39` preventive passed + `/vendor` & `/admin` Playwright journeys passed. External blocker: `Q11` sign-off. |
| G5 | Pilot release (`S5`/`S6`) | CONDITIONAL (Staging Ready) | All in-repo P0 features (`F01`–`F53`), `6/6` Vitest (`13/13` tests), `T26` Playwright (`2/2` cross-role), fail-loud `IPM_ENV=production` guards (`DATABASE_URL`, `ZOHO_*`, `S3_*`/`IPM_VAULT_DIR`), `S3StorageAdapter`, `Dockerfile` (`db/migrations`), `.env.*.example`, `runbook.md`, & `production-infrastructure-recommendation.md` verified. Blocked from live production by uncommitted tree, external PostgreSQL (`Q08`), live Zoho (`Q06`), live S3/R2 test, & Founder sign-offs (`Q01`–`Q05`, `Q08`–`Q12`). |

## Feature Register (`F01`–`F57`)

| ID | Pri | Feature | Increment | Entities | Workflows | Tests | Status |
|---|---|---|---|---|---|---|---|
| F01 | P0 | Public service pages | S1 | — | — | T05, T26 | VERIFIED (10-section homepage + `/about`, `/blog`, `/register`, `/property-management` + `t26-browser-e2e.spec.ts` Test 1 passed; `F57` disabled) |
| F02 | P0 | Enquiry intake | S1 | D07, D28, D30 | WF01 | T01 | VERIFIED (Domain + HTTP `T01` passed) |
| F03 | P0 | Lead pipeline | S1 | D07, D08 | WF01 | T02 | VERIFIED (Domain + HTTP + `AdminConsole` built) |
| F04 | P0 | Identity & invitations | S0 | D01, D02 | — | T20, T22 | VERIFIED (Core + HTTP `/auth/*` + `/accept-invite` passed) |
| F05 | P0 | Role grants & scoped auth | S0 | D02, D06, D16, D22 | — | T20, T21 | VERIFIED (Core + HTTP `session-guard` + negative `401/403` passed) |
| F06 | P0 | Owner profile | S1 | D01, D06 | WF02 | T03 | VERIFIED (Domain + HTTP `T03` passed) |
| F07 | P0 | Ownership & authority check | S1 | D06, D15, D27 | WF02 | T03 | VERIFIED (Domain + HTTP `/properties/[id]/ownerships` passed) |
| F08 | P0 | Management agreements | S1 | D09 | WF02 | T03 | VERIFIED (Domain + HTTP `/properties/[id]/agreements` passed) |
| F09 | P0 | Complex & unit registry | S1 | D04, D05, D06 | WF03 | T04 | VERIFIED (Domain + HTTP `/complexes` & `/properties` passed) |
| F10 | P0 | Inspection workflow | S2 | D10 | WF03, WF11 | T04, T23 | VERIFIED (Domain + HTTP `/inspections` passed) |
| F11 | P0 | Property inventory/keys | S2 | D11 | WF03 | T04, T20 | VERIFIED (`addPropertyAsset`/`updateKeyCustody`/`listPropertyAssets` + `/api/v1/properties/[id]/assets` + `p0-completion.test.ts` passed; `restricted_access_note` masked for non-admins) |
| F12 | P0 | Readiness/remediation | S2 | D05, D10, D20 | WF03 | T04 | VERIFIED (`resolveRemediationAndReady()` + `/api/v1/properties/[id]/remediate` + `p0-completion.test.ts` passed) |
| F13 | P0 | Listing editor | S2 | D12, D34 | WF04 | T05 | VERIFIED (Domain + HTTP `/admin/listings` + `AdminConsole` passed) |
| F14 | P0 | Rental search/detail | S2 | D34 | WF04 | T05, T26 | VERIFIED (HTTP `/listings` & `/listings/[slug]` + `/rentals/[slug]` + `t26-browser-e2e.spec.ts` passed) |
| F15 | P0 | Listing availability | S2 | D12, D16 | WF04 | T07 | VERIFIED (Domain + HTTP `T07` passed) |
| F16 | P0 | Appointment booking | S2 | D13 | WF05, WF09 | T06, T14 | VERIFIED (Domain + HTTP `/appointments` `409` conflict + `401` `propertyId` guard passed) |
| F17 | P0 | Rental application | S2 | D14, D28 | WF05 | T06 | VERIFIED (Domain + HTTP `/applications` passed) |
| F18 | P0 | Verification case | S2 | D15, D27 | WF05 | T08 | VERIFIED (`createVerificationCase`/`decideVerificationCase` + `GET/POST /api/v1/verifications` + `s6-pilot-5-properties.test.ts` `T08` passed; `evidence_document_id` hidden from non-admins) |
| F19 | P0 | Offer & reservation | S2 | D12, D14 | WF05 | T07 | VERIFIED (Domain + HTTP `T07` passed) |
| F20 | P0 | Tenancy agreement | S3 | D16, D27 | WF06 | T07 | VERIFIED (Domain + HTTP `/tenancies` passed) |
| F21 | P0 | Move-in | S3 | D10, D11, D16 | WF06 | T07 | VERIFIED (Domain + HTTP `T07` passed) |
| F22 | P0 | Rent charge schedule | S3 | D17, D31, D36 | WF07 | T09 | VERIFIED (Domain + HTTP `T09` passed) |
| F23 | P0 | Payment evidence/allocation | S3 | D18, D36 | WF07 | T09, T17 | VERIFIED (Domain + HTTP `T09`/`T17` passed) |
| F24 | P0 | Deposit ledger | S3 | D19, D36 | WF07, WF12 | T10, T17 | VERIFIED (Domain + HTTP `T10`/`T17` passed) |
| F25 | P0 | Tenant self-service | S3 | D16-D20 | WF07, WF08 | T20, T26 | VERIFIED (`TenantPortalClient` + `t26-browser-e2e.spec.ts` `/tenant` rent charge & request submission passed) |
| F26 | P0 | Owner self-service | S3 | D05, D09, D10, D23, D26 | WF02, WF13 | T20, T26 | VERIFIED (`OwnerPortalClient` + `t26-browser-e2e.spec.ts` `/owner` properties & statements passed) |
| F27 | P0 | Request intake | S4 | D20 | WF08 | T11 | VERIFIED (Domain + HTTP `/requests` + `o.person_id = $2` & `403` cross-property guard passed) |
| F28 | P0 | Triage & liability | S4 | D20, D32, D33 | WF08 | T11 | VERIFIED (`triageServiceRequest()` + `/api/v1/requests` admin `triage` + `p0-completion.test.ts` passed) |
| F29 | P0 | Parent/child work orders | S4 | D20, D21 | WF08, WF09 | T12 | VERIFIED (Domain + HTTP `/work-orders` passed) |
| F30 | P0 | Vendor onboarding | S4 | D22, D27, D33 | WF10 | T13, T22 | VERIFIED (Domain + HTTP `/vendors` + `offboardVendor()` `/api/v1/vendors/[id]/offboard` + `p0-completion.test.ts` passed) |
| F31 | P0 | Technician mapping | S4 | D02, D22 | WF09, WF10 | T13, T20 | VERIFIED (Schema + domain `T13`/`T21` + `VendorPortalClient` scoped) |
| F32 | P0 | Quote revisions | S4 | D23 | WF09 | T16 | VERIFIED (Domain + HTTP `/work-orders` quote action passed) |
| F33 | P0 | Approval & change control | S4 | D23, D33 | WF08, WF09 | T16 | VERIFIED (Domain + HTTP `T16` passed) |
| F34 | P0 | Allocation & scheduling | S4 | D13, D21, D22 | WF09 | T13, T14 | VERIFIED (Domain + HTTP `T13`/`T14` passed) |
| F35 | P0 | Vendor work queue | S4 | D21 | WF09 | T13, T20, T26 | VERIFIED (`VendorPortalClient` + `GET /work-orders` + `t26-browser-e2e.spec.ts` `/vendor` assigned WO passed) |
| F36 | P0 | Technician work queue | S4 | D21 | WF09 | T20, T21, T26 | VERIFIED (`VendorPortalClient` + `GET /work-orders` + `t26-browser-e2e.spec.ts` `/vendor` queue passed) |
| F37 | P0 | Completion & QA | S4 | D24 | WF09 | T15 | VERIFIED (Domain + HTTP `/work-orders` QA action passed) |
| F38 | P0 | Request closure/reopening | S4 | D20, D21, D32 | WF08 | T15 | VERIFIED (Domain + HTTP `/requests` closure + `reopenServiceRequest()` + `p0-completion.test.ts` passed) |
| F39 | P0 | Preventive inspection tasks | S4 | D10, D31 | WF11 | T23 | VERIFIED (`completePreventiveTask()`/`markOverduePreventiveTasks()` + `/api/v1/preventive` + `AdminConsole` + `p0-completion.test.ts` passed) |
| F40 | P0 | Vendor invoice/payable | S4 | D25, D36 | WF13 | T18 | VERIFIED (Domain + HTTP `/invoices` passed) |
| F41 | P0 | Owner statement/settlement | S4 | D26, D36 | WF13 | T18 | VERIFIED (Domain + HTTP `/statements` passed) |
| F42 | P0 | Renewal/notice/exit | S3 | D10, D11, D16, D19 | WF12 | T10 | VERIFIED (`recordTenancyNotice()`/`renewTenancy()` + `/api/v1/tenancies` + `p0-completion.test.ts` passed) |
| F43 | P0 | Owner offboarding | S3 | D02, D09, D26 | WF14 | T22 | VERIFIED (`offboardOwnerManagement()` + `POST /api/v1/properties/[id]/offboard` + `s6-pilot-5-properties.test.ts` passed) |
| F44 | P0 | Service desk/admin queues | S5 | D20, D21, D31 | WF08, WF09 | T24 | VERIFIED (`AdminConsole` + `GET /api/v1/admin/overview` `T24` DB KPIs passed; browser UI tracked under `F52`/`T26`) |
| F45 | P0 | Notifications | S5 | D28, D35 | INT-03 | T19, T23 | VERIFIED (`0006_s5_notifications_comms.sql` + `queueNotification()` + `GET/POST /api/v1/notifications` + `s6-pilot-5-properties.test.ts` passed) |
| F46 | P0 | CRM integration | S1 | D07, D08, D30 | WF01, WF15 | T01, T19 | PARTIAL (`LiveZohoCrmAdapter` + `MockZohoCrmAdapter` fallback verified; live Zoho Free sandbox `Q06` execution pending credentials) |
| F47 | P0 | Data/reporting exports | S3 | D26, D29 | WF13 | T18, T20 | VERIFIED (`src/lib/exports.ts` + `GET /api/v1/exports` RBAC CSV + `s6-pilot-5-properties.test.ts` passed) |
| F48 | P0 | Document vault | S0 | D27 | — | T20, T25 | VERIFIED (Core + HTTP `GET/POST /documents` scoped + `403` negative tests + `S3StorageAdapter` & `VAULT_STORAGE_CONFIG_MISSING_IN_PRODUCTION` guard passed; live S3/R2 bucket untested) |
| F49 | P0 | Audit & exception queue | S0 | D29, D30, D32 | WF15 | T19, T24 | VERIFIED (`D29` trigger + `D30` outbox + `AdminConsole` outbox replay + `T24` `quarantinedOutbox` KPI passed) |
| F50 | P0 | Settings & rules | S5 | D33 | — | T11, T16 | VERIFIED (`src/lib/rules.ts` + `/api/v1/admin/rules` + `service-ops.ts` SLA + `AdminConsole` + `p0-completion.test.ts` passed) |
| F51 | P0 | KPIs & scorecards | S5 | D05-D36 | — | T24 | VERIFIED (`GET /api/v1/admin/overview` `T24` DB KPIs + `AdminConsole` + `s6-pilot-5-properties.test.ts` passed) |
| F52 | P0 | Accessibility & error states | S0 | All UI | — | T26 | VERIFIED (`t26-browser-e2e.spec.ts` `2/2` passed in 22.4s; `Skip to main content` + `#main-content` landmark; `0` legacy `#0b1f3a`/`#f4f7fb`/`text-blue-700` matches across `src/`) |
| F53 | P0 | Backups/recovery | S0 | All DB/Vault | — | T25 | VERIFIED (`scripts/backup-restore.ts` `T25` passed for all 41 tables + `.vault/` files) |
| F54 | P1 | Advanced ERP adapter | S7 | — | INT-02 | T19 | DEFERRED (P1) |
| F55 | P1 | Automated communication | S7 | D28, D35 | INT-03 | T19 | DEFERRED (P1) |
| F56 | P2 | Online payments | S7 | D18 | INT-04 | T17, T19 | DEFERRED (P2) |
| F57 | P2 | Property sales/resale | S7 | — | — | G5 | DISABLED (Gate G5/Q13) |

## Independent Audit Log

- **2026-12-24 (Repository Migration, Commit `1edc095`):** Pushed `master` (`1edc095`) to `https://github.com/DipurajThapa/IPM.git` (`origin`); `git ls-files .env*` verified to contain only `.env.production.example` and `.env.staging.example` (no secrets).
- **2026-12-24 (Website Homepage & Navigation Redesign, post-`915cb00`):** Independent Audit Team (`independent-auditor`) verified `SiteHeader.tsx` (Home, Property Management, Rentals, Blog, About Us, Register, Login; no Sales tab `F57`), `SiteFooter.tsx` (Godrej Seven/102/DTC, Joka address, social links, Vendor link), 10-section `src/app/page.tsx` + `src/components/home/*` (`HeroOwnerForm`, `ExpandableServices`, `FeaturedRentals` `D34`-redacted, `HowItWorksTabs`, empty `VERIFIED_TESTIMONIALS` hidden, `NewsletterSection`), new routes `/about`, `/blog`, `/register`, `0` legacy `#0b1f3a`/`#f4f7fb`/`text-blue-700` matches in `src/`, `npm run typecheck` (0), `npm run lint` (0), `npm test` (6/6 files, 13/13 tests), `npm run build` (43/43 static pages, 56 routes, 0 warnings), and `npm run test:e2e` (`T26` `2/2` in 18.6s).
  - **Pending Before G5 Live Production:** Commit homepage/navigation redesign; provision & smoke-test Neon Postgres (`Q08`), Cloudflare R2 (`S3_*`), & Zoho CRM Free (`Q06`); obtain Founder/Legal/CA sign-offs (`Q01`–`Q05`, `Q08`–`Q12`).
