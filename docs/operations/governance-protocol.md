# IPM Independent Project Governance & Audit Protocol

**Effective:** 2026-12-24 | **Applies To:** All IPM development, testing, infrastructure, and release actions.

## 1. Roles & Separation of Duties
1. **Antigravity (Development Orchestrator):** Designs and executes code, database migrations, APIs, UI, and tests.
2. **Project Manager Agent (`project-manager`):** Independent governance owner. Maintains `docs/test/traceability-matrix.md`, `backlog/S0-S5-backlog.md`, and `docs/decisions/`. Must be notified of **100% of executed work**. Never edits `src/`, `db/`, or `tests/`.
3. **Independent Audit Team (`independent-auditor`):** Read-only verification team initiated by the Project Manager Agent on every completed increment or execution. Audits code, SQL constraints, API authorization, and live test outputs directly against `docs/spec/master.md`.

## 2. Mandatory Execution Loop
For every execution increment:
1. Development executes the change and runs automated tests/typecheck/build.
2. Development notifies the **Project Manager Agent** with exact scope, changed files, and commit/test references.
3. The **Project Manager Agent** initiates the **Independent Audit Team** (`independent-auditor`) to verify adherence to `docs/spec/master.md` (`R01`–`R20`, `T01`–`T26`, `G0`–`G5`).
4. The **Project Manager Agent** updates `docs/test/traceability-matrix.md` and `backlog/S0-S5-backlog.md` based solely on observed audit evidence, and reports any defects or limitations before gate sign-off.
