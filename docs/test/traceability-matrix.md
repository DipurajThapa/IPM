# IPM Requirements Traceability & Verification Matrix

**Baseline:** `docs/spec/master.md` (v1.0, 2026-12-24)  
**Rule:** A feature is `VERIFIED` only when its linked acceptance test(s) (`T01`–`T26`) pass with observable evidence in `docs/test/` and are audited by the Independent Project Manager Agent.

## Release Gates

| Gate | Scope | Status | Evidence / Blocker |
|---|---|---|---|
| G0 | Specification baseline & open decisions | PASSED (Baseline) | `docs/spec/master.md`, `ADR-001` |
| G1 | S0 Foundation (migrations, auth/RBAC, audit, vault, build) | CONDITIONAL | `pnpm test` (4/4 in `s0-foundation.test.ts`), `trg_audit_events_immutable`, & `pnpm typecheck` passed. Limitations: `T26` Playwright UI test not run; HTTP route tests pending; `F53` covers 14 core tables only. |
| G2 | Acquisition & publish (`S1` + `S2` listings) | CONDITIONAL (Domain/DB) | `T01–T07, T14, T19` domain/DB tests passed; public pages & `/api/v1/{leads,properties,listings}` built. Limitations: admin/owner interactive UI, HTTP route tests, `T08` test, live Zoho sandbox (`Q06`), & `Q01/Q05/Q09` pending. |
| G3 | Tenancy & financial (`S3`) | CONDITIONAL (Domain/DB) | `T07, T09, T10, T17` domain/DB tests passed; `trg_ledger_entries_immutable` verified. Limitations: owner/tenant interactive UI, HTTP routes, `F43`/`F47`, & `Q02/Q03/Q04/Q10` pending. |
| G4 | Vendor operations (`S4`) | CONDITIONAL (Domain/DB) | `T11–T16, T18, T21, T23` domain/DB tests passed. Limitations: vendor/technician/admin interactive UI queues, HTTP routes, & `Q11` pending. |
| G5 | Pilot release (`S5`/`S6`) | NOT_STARTED | Blocked by G1–G4 conditions, `T24`/`T26` browser E2E, full-table + `.vault/` restore drill (`F53`), & `Q12`. |

## Feature Register (`F01`–`F57`)

| ID | Pri | Feature | Increment | Entities | Workflows | Tests | Status |
|---|---|---|---|---|---|---|---|
| F01 | P0 | Public service pages | S1 | — | — | T05 | PARTIAL (Pages built; `T26`/`T05` Playwright UI pending) |
| F02 | P0 | Enquiry intake | S1 | D07, D28, D30 | WF01 | T01 | PARTIAL (Domain `T01` passed & `/api/v1/leads` built; HTTP route test pending) |
| F03 | P0 | Lead pipeline | S1 | D07, D08 | WF01 | T02 | PARTIAL (Domain `T02` passed; `/admin` interactive UI pending) |
| F04 | P0 | Identity & invitations | S0 | D01, D02 | — | T20, T22 | PARTIAL (Core `T20`/`T22` passed; HTTP route tests pending) |
| F05 | P0 | Role grants & scoped auth | S0 | D02, D06, D16, D22 | — | T20, T21 | PARTIAL (Core `T20`/`T21` passed; HTTP route tests pending) |
| F06 | P0 | Owner profile | S1 | D01, D06 | WF02 | T03 | PARTIAL (DB/Domain `T03` passed; interactive UI pending) |
| F07 | P0 | Ownership & authority check | S1 | D06, D15, D27 | WF02 | T03 | PARTIAL (Domain `T03` passed; interactive UI pending) |
| F08 | P0 | Management agreements | S1 | D09 | WF02 | T03 | PARTIAL (Domain `T03` passed; interactive UI pending) |
| F09 | P0 | Complex & unit registry | S1 | D04, D05, D06 | WF03 | T04 | PARTIAL (Domain `T04` passed & `/api/v1/properties` built; HTTP test pending) |
| F10 | P0 | Inspection workflow | S2 | D10 | WF03, WF11 | T04, T23 | PARTIAL (Domain `T04`/`T23` passed; HTTP routes & UI pending) |
| F11 | P0 | Property inventory/keys | S2 | D11 | WF03 | T04, T20 | PARTIAL (Schema `property_assets` created; CRUD/UI/tests pending) |
| F12 | P0 | Readiness/remediation | S2 | D05, D10, D20 | WF03 | T04 | PARTIAL (Domain `T04` passed; HTTP routes & UI pending) |
| F13 | P0 | Listing editor | S2 | D12, D34 | WF04 | T05 | PARTIAL (Domain `T05` passed; `/admin` UI pending) |
| F14 | P0 | Rental search/detail | S2 | D34 | WF04 | T05 | PARTIAL (Domain `T05` passed & `/rentals` + `/api/v1/listings` built; Playwright pending) |
| F15 | P0 | Listing availability | S2 | D12, D16 | WF04 | T07 | PARTIAL (Domain `T07` passed; HTTP routes & UI pending) |
| F16 | P0 | Appointment booking | S2 | D13 | WF05, WF09 | T06, T14 | PARTIAL (Domain `T06`/`T14` passed; HTTP routes & UI pending) |
| F17 | P0 | Rental application | S2 | D14, D28 | WF05 | T06 | PARTIAL (Domain `T06` passed; HTTP routes & UI pending) |
| F18 | P0 | Verification case | S2 | D15, D27 | WF05 | T08 | PARTIAL (Schema `verification_cases` created; `T08` test, routes & UI pending) |
| F19 | P0 | Offer & reservation | S2 | D12, D14 | WF05 | T07 | PARTIAL (Domain `T07` passed; HTTP routes & UI pending) |
| F20 | P0 | Tenancy agreement | S3 | D16, D27 | WF06 | T07 | PARTIAL (Domain `T07` passed; HTTP routes & UI pending) |
| F21 | P0 | Move-in | S3 | D10, D11, D16 | WF06 | T07 | PARTIAL (Domain `T07` passed; HTTP routes & UI pending) |
| F22 | P0 | Rent charge schedule | S3 | D17, D31, D36 | WF07 | T09 | PARTIAL (Domain `T09` passed; HTTP routes & UI pending) |
| F23 | P0 | Payment evidence/allocation | S3 | D18, D36 | WF07 | T09, T17 | PARTIAL (Domain `T09`/`T17` passed; HTTP routes & UI pending) |
| F24 | P0 | Deposit ledger | S3 | D19, D36 | WF07, WF12 | T10, T17 | PARTIAL (Domain `T10`/`T17` passed; HTTP routes & UI pending) |
| F25 | P0 | Tenant self-service | S3 | D16-D20 | WF07, WF08 | T20 | IN_PROGRESS (`/tenant` guarded shell built; interactive views pending) |
| F26 | P0 | Owner self-service | S3 | D05, D09, D10, D23, D26 | WF02, WF13 | T20 | IN_PROGRESS (`/owner` guarded shell built; interactive views pending) |
| F27 | P0 | Request intake | S4 | D20 | WF08 | T11 | PARTIAL (Domain `T11` passed; HTTP routes & UI pending) |
| F28 | P0 | Triage & liability | S4 | D20, D32, D33 | WF08 | T11 | PARTIAL (Schema `service_requests`/`disputes` created; triage helper/UI pending) |
| F29 | P0 | Parent/child work orders | S4 | D20, D21 | WF08, WF09 | T12 | PARTIAL (Domain `T12` passed; HTTP routes & UI pending) |
| F30 | P0 | Vendor onboarding | S4 | D22, D27, D33 | WF10 | T13, T22 | PARTIAL (Domain `T13` passed; `T22` vendor offboard, routes & UI pending) |
| F31 | P0 | Technician mapping | S4 | D02, D22 | WF09, WF10 | T13, T20 | PARTIAL (Schema `technicians` & domain `T13`/`T21` passed; routes & UI pending) |
| F32 | P0 | Quote revisions | S4 | D23 | WF09 | T16 | PARTIAL (Domain `T16` passed; HTTP routes & UI pending) |
| F33 | P0 | Approval & change control | S4 | D23, D33 | WF08, WF09 | T16 | PARTIAL (Domain `T16` passed; HTTP routes & UI pending) |
| F34 | P0 | Allocation & scheduling | S4 | D13, D21, D22 | WF09 | T13, T14 | PARTIAL (Domain `T13`/`T14` passed; HTTP routes & UI pending) |
| F35 | P0 | Vendor work queue | S4 | D21 | WF09 | T13, T20 | IN_PROGRESS (`/vendor` guarded shell built; interactive queue pending) |
| F36 | P0 | Technician work queue | S4 | D21 | WF09 | T20, T21 | IN_PROGRESS (`/vendor` guarded shell built; interactive queue pending) |
| F37 | P0 | Completion & QA | S4 | D24 | WF09 | T15 | PARTIAL (Domain `T15`/`T21` passed; HTTP routes & UI pending) |
| F38 | P0 | Request closure/reopening | S4 | D20, D21, D32 | WF08 | T15 | PARTIAL (Domain `T15` closure passed; reopen & UI pending) |
| F39 | P0 | Preventive inspection tasks | S4 | D10, D31 | WF11 | T23 | PARTIAL (Domain `T23` passed; HTTP routes & UI pending) |
| F40 | P0 | Vendor invoice/payable | S4 | D25, D36 | WF13 | T18 | PARTIAL (Domain `T18` passed; HTTP routes & UI pending) |
| F41 | P0 | Owner statement/settlement | S4 | D26, D36 | WF13 | T18 | PARTIAL (Domain `T18` passed; HTTP routes & UI pending) |
| F42 | P0 | Renewal/notice/exit | S3 | D10, D11, D16, D19 | WF12 | T10 | PARTIAL (Domain `T10` exit passed; renewal/notice & UI pending) |
| F43 | P0 | Owner offboarding | S3 | D02, D09, D26 | WF14 | T22 | ABSENT (Account revocation `T22` exists; owner offboard workflow pending) |
| F44 | P0 | Service desk/admin queues | S5 | D20, D21, D31 | WF08, WF09 | T24 | IN_PROGRESS (`/admin` guarded shell built; `T24` & interactive queues pending) |
| F45 | P0 | Notifications | S5 | D28, D35 | INT-03 | T19, T23 | ABSENT |
| F46 | P0 | CRM integration | S1 | D07, D08, D30 | WF01, WF15 | T01, T19 | PARTIAL (`MockZohoCrmAdapter` `T19` passed; live Zoho Free sandbox pending) |
| F47 | P0 | Data/reporting exports | S3 | D26, D29 | WF13 | T18, T20 | ABSENT |
| F48 | P0 | Document vault | S0 | D27 | — | T20, T25 | PARTIAL (Core `T20`/`T25` passed; HTTP route & non-property scopes pending) |
| F49 | P0 | Audit & exception queue | S0 | D29, D30, D32 | WF15 | T19, T24 | PARTIAL (`D29` trigger + `D30` outbox passed; admin exception UI `T24` pending) |
| F50 | P0 | Settings & rules | S5 | D33 | — | T11, T16 | PARTIAL (`rule_configs` table created; admin UI & rule evaluation pending) |
| F51 | P0 | KPIs & scorecards | S5 | D05-D36 | — | T24 | ABSENT |
| F52 | P0 | Accessibility & error states | S0 | All UI | — | T26 | IN_PROGRESS (`SiteHeader`/`StatePanel` built; `T26` Playwright not run) |
| F53 | P0 | Backups/recovery | S0 | All DB/Vault | — | T25 | PARTIAL (`scripts/backup-restore.ts` `T25` passed for 14 core tables; S2–S5 tables & `.vault/` archive pending) |
| F54 | P1 | Advanced ERP adapter | S7 | — | INT-02 | T19 | DEFERRED (P1) |
| F55 | P1 | Automated communication | S7 | D28, D35 | INT-03 | T19 | DEFERRED (P1) |
| F56 | P2 | Online payments | S7 | D18 | INT-04 | T17, T19 | DEFERRED (P2) |
| F57 | P2 | Property sales/resale | S7 | — | — | G5 | DISABLED (Gate G5/Q13) |
