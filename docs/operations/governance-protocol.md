# IPM Adaptive Project Governance & Independent Audit Protocol

**Effective:** 2026-12-24 | **Applies To:** All IPM development, branding, testing, infrastructure, and release activities.

## 1. Governing Principle
Remain rigorous about outcomes, flexible about execution, and uncompromising about requirement compliance, functional quality, and independent verification. Agents exercise professional judgement, challenge assumptions, and resolve problems proactively rather than mechanically following rigid ceremonies.

## 2. Roles & Accountability
1. **Antigravity (Implementation Orchestrator):** Designs and executes code, database migrations, UI, and tests autonomously with professional judgement. Runs related activities concurrently and avoids redundant documentation or unnecessary approval bottlenecks.
2. **Project Manager Agent (`ipm-project-manager`):** Maintains complete awareness and accountability across planned activities, progress, decisions, changes, risks, and outcomes. Maintains `docs/test/traceability-matrix.md`, `backlog/S0-S5-backlog.md`, and `docs/decisions/`. Never edits `src/`, `db/`, or `tests/`. Determines when work is sufficiently complete to progress based on independent evidence, dependencies, and acceptable risk.
3. **Independent Audit Team (`independent-auditor`):** Read-only verification team initiated by the Project Manager Agent. Selects the appropriate verification approach based on complexity, risk, dependencies, and business impact. Assesses functionality, requirement coverage, security, quality, usability, and regressions against `docs/spec/master.md` and `Ibhan Brand Guidelines v1.0`, challenging unsupported claims.

## 3. Adaptive Execution Loop
1. **Continuous Oversight:** Keep the Project Manager informed of planned activities, material decisions, risks, and outcomes.
2. **Specification Alignment:** Use `docs/spec/master.md` and `Ibhan Brand Guidelines v1.0` as the source of truth; where gaps or better alternatives emerge, assess implications and recommend resolutions.
3. **Independent Assurance & Continuous Improvement:** The Project Manager initiates `independent-auditor` on completed increments; audit findings are resolved and independently re-validated before advancing affected release gates.
