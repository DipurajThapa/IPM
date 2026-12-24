# Ibhan Property Management (IPM) — Authoritative Master Specification

**Version:** 1.0 | **Date:** 2026-12-24 | **Status:** Approved Build Baseline (Gates G0 passed; G1–G5 tracked in `docs/test/traceability-matrix.md`)

> Start foundation and reversible design work immediately. Do not enable real customer onboarding, public listings, sensitive verification documents, payment collection or production releases before the relevant business, legal, security and integration gates pass.

## Summary of Authoritative IDs
- **Architecture Decisions:** `DEC-01`..`DEC-10` (Modular monolith, single Next.js web app, Core PMS authoritative, DB outbox, private vault, adapter interfaces, server-side RBAC + audit, INR integer paise / UTC, separate financial vs operational status, explicit human approvals).
- **Business Scope:** Joka, Kolkata residential apartment pilot (5 properties, 1 operator, empanelled vendors, Zoho CRM Free for acquisition). `F57` Sales/Resale disabled until Gate G5/Q13.
- **Data Entities:** `D01`..`D36`.
- **Workflows:** `WF01`..`WF15`.
- **Features:** `F01`..`F53` (P0), `F54`..`F55` (P1), `F56`..`F57` (P2).
- **Rules:** `R01`..`R20` (Default deny, redacted public listings `D34`, verified authority, no overlapping tenancy, atomic reservation, consent-gated verification, approval fail-closed, immutable posted financial entries).
- **Verification Tests:** `T01`..`T26`.
- **Release Gates:** `G0`..`G5`.
- **Unresolved Decisions:** `Q01`..`Q13` (Safe interim defaults active; must resolve before respective gates).
