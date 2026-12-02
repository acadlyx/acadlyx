# ACADLYX Placement Management — Reliability Implementation Checkpoint

**Working branch:** `placement-management-reliability-2026-12-02`  
**Baseline:** `enterprise-ecosystem-completion-2026-12-02` at `2a663e2757b8292b696f8aba54d340e356c0535c`  
**Checkpoint date:** 2026-12-03

## Scope and safety

This work extends the existing Placement Management implementation. It does not create a standalone placement system or a second placement database. Work is confined to the branch above. No production branch was modified, no deployment was started, no database command was run, and no migration was applied.

The repository was inspected through the existing placement routes, service layer, automation consumer, Prisma models/migrations, student and TPO pages, RBAC tests, audience/automation/offer integration tests, and existing placement authorization/automation notes.

## Existing implementation inventory

The starting branch already contained:
- The authenticated `/api/v1/placements` router with `authenticate`, tenant feature gating, permission checks and Zod request validation.
- Placement companies and contacts, job openings, placement drives, applications and application status transitions.
- Academic snapshots and basic drive eligibility rules for campus, programme, department, batch, semester, CGPA, backlog, academic status, graduation eligibility and approved skills.
- Candidate assessment and interview scheduling, participant records, attendance/result/feedback fields, and schedule conflict checks.
- Offers, offer responses, joining-verification records and company recruitment history.
- Student placement profiles, skills, certifications, projects, resumes, a student calendar, and authenticated portal pages.
- Placement event outbox processing, deduplicated in-app notifications, failure retry endpoints and deadline reminders.
- TPO dashboards, reports/data-export entry points, and tests for RBAC, audience scoping, automation and offer/joining workflows.

This is a source inventory, not proof of a successful live deployment or full end-to-end acceptance.

## Changes made on this branch

| Area | Change | Status |
|---|---|---|
| Offer lifecycle | Staff can no longer move an accepted offer directly to `JOINED`; the joining-verification workflow is required. | Implemented but not fully verified |
| Joining verification | A verified joining requires an actual joining date; dates cannot be future-dated or precede the offer date. Rejected evidence receives a rejected audit action and updates joining status. | Implemented but not fully verified |
| Placement reporting | Joined offers, placed students and package statistics count verified joinings only. Distinct students are used for placed-student count. | Implemented but not fully verified |
| Reporting denominator | The current denominator is explicitly returned and labelled as active enrolled students; it is no longer falsely called the eligible graduating cohort. | Implemented but not fully verified |
| Package analytics | Median package added; mean/highest/lowest package values are computed from verified joined offers. | Implemented but not fully verified |
| Eligibility | Live evaluations now return evaluation time, policy/source version, evaluated criteria and passed/failed explanations. Decisions are persisted idempotently by policy version and authoritative source fingerprint; unknown required academic values fail closed. | Implemented but not fully verified |
| Eligibility bypass and exceptions | The drive-wide `allowIneligibleStudents` flag no longer bypasses criteria. Student/drive-specific overrides require Placement management authority, a reason, source/policy binding, one-active-record constraint, audit and revocation. Structural failures are non-overridable. | Implemented but not fully verified |
| Interview privacy | A student cannot replace their own interview scope using a query-string `studentId`; participant feedback is scoped to the caller's authorised population. | Implemented but not fully verified |
| Assessment privacy | Placement assessment queries and returned participant results use the same student/department scope. | Implemented but not fully verified |
| Drive/department scope | Department/campus scoping is applied in the database query for drive lists, company lists and dashboard metrics rather than filtering only after pagination. | Implemented but not fully verified |
| Compensation | Opening and offer compensation components are checked against total CTC; currency inputs are validated as three-letter alphabetic codes. | Implemented but not fully verified |
| Company contacts | Primary-contact replacement is transactional; migration reconciles legacy duplicate primary markers and adds a partial unique index per company. | Implemented but not fully verified |
| Placement seasons | Added tenant-owned season, academic-year association, batch cohort, TPO, registration/application dates, coordinator assignments, lifecycle transitions and immutable JSON policy revisions. | Implemented but not fully verified |
| Season-aware drives and eligibility | Drives can be linked to open seasons, inherit the season batch cohort, and are checked against the effective season policy revision. | Implemented but not fully verified |
| Season dashboard and reporting | Added Placement Seasons workspace, navigation, TPO filter, season-scoped applications/drives/interviews/tests and reports with season cohort denominator. Exports are still dataset-wide. | Implemented but not fully verified |
| Resume storage | Student resumes use the existing private file-storage provider and are linked to a tenant-owned file asset, rather than accepting an arbitrary URL. PDF/DOCX only. | Implemented but not fully verified |
| Resume history | Resume versions are retained; the migration normalises multiple current flags without deleting records, adds a private file-asset relation, and enforces one current resume per student. | Implemented but not fully verified |
| UI workflow | Legacy placement dashboard actions that used invalid application statuses or bypassed the offer flow were removed or replaced with canonical transitions/links. | Implemented but not fully verified |
| Tests | Added integration assertions for blocked direct joining, verified-only metrics, resume ownership and submission snapshot, interview query-scope bypass, application timeline visibility, season policy/cohort reports and eligibility override/revocation/source invalidation. Added file MIME policy assertions. | Implemented but not fully verified |

## Full requirement status

Status meanings:
- **Completed and verified** — automated or runtime evidence covers the defined requirement.
- **Implemented but not fully verified** — source changes exist, but CI/live verification is outstanding.
- **Partially implemented** — some required flows exist, but the complete business requirement is not met.
- **Awaiting external configuration** — code path exists but depends on an external provider, credential, device or approval.
- **Blocked** — required information/access is unavailable.
- **Not implemented** — no complete implementation exists on this branch.

### Placement season, policy and institutional hierarchy

| Requirement | Status | Remaining work |
|---|---|---|
| Placement seasons with academic year/batch association, deadlines, TPO assignment and historical archive/close | Implemented but not fully verified | API, migration, lifecycle service, coordinator/policy endpoints and TPO workspace exist. Still needs TypeScript/Prisma validation, database tests, coordinator removal/reassignment and end-to-end lifecycle verification. |
| Institution/campus/department/programme/academic year/semester/section/student ownership | Partially implemented | Existing enrollment and tenant scoping are reused; season batches are institution-validated and coordinator scope uses ACADLYX department/campus assignments. Finish cross-entity composite FK enforcement and adversarial tests on every route. |
| Configurable season policy and policy history | Implemented but not fully verified | Immutable, versioned JSON snapshots with effective dates and change reasons are used by eligibility and notification audience resolution. Eligibility decision snapshots, policy version pinning per submitted application and rule-group AND/OR DSL remain missing. |
| TPO/department coordinator assignments | Implemented but not fully verified | Season coordinator assignment endpoints and TPO/coordinator UI exist with assigned-department/campus validation. Removal/reassignment history and coordinator-specific report screens remain. |
| Student placement participation, undertaking and consent | Not implemented | Add consent/undertaking capture, policy version and timestamp, withdrawal and audit trail. |

### Student profile and eligibility

| Requirement | Status | Remaining work |
|---|---|---|
| Reuse institutional student records and active enrollment | Partially implemented | Current profile fetch reads enrollment and existing academic snapshot; verify synchronization/update triggers. |
| CGPA, backlog, academic status, graduation eligibility | Partially implemented | Existing snapshot criteria are checked and explained; add source freshness/version semantics and backfill/re-evaluation jobs. |
| 10th/12th marks and percentages | Not implemented | Add authoritative academic fields and source mapping only where institution records exist. |
| Skills, certifications, projects and professional profile | Partially implemented | Existing student-maintained records work; complete evidence verification, skills taxonomy and TPO verification. |
| Resume uploads | Implemented but not fully verified | PDF/DOCX uploads now use private tenant-scoped FileAsset records; migration and authenticated upload/read flows still require CI and runtime tests. |
| Profile completion score and TPO verification queue | Not implemented | Add completion definitions, verified-by/status history, reviewer queue and dashboard metrics. |
| Eligibility with AND/OR/custom rule groups | Partially implemented | Current evaluator handles selected fixed criteria and returns explanations; add persisted rule groups, versioned policy and configurable condition DSL. |
| Persisted eligibility decisions, reevaluation history and manual override | Implemented but not fully verified | Decisions are stored per policy version and authoritative source fingerprint; checks refresh matching snapshots and material changes create new history. Overrides require Placement management permission, reason, policy/source binding, audit and revocation. Automatic background reevaluation triggers on all source changes remain. |

### Company, recruiter, jobs and applications

| Requirement | Status | Remaining work |
|---|---|---|
| Company master, contacts and recruitment history | Partially implemented | Existing company/contact/history records exist; complete verification, document checks, activity history and performance evaluation. |
| External recruiter accounts and company-only portal | Not implemented | Add recruiter identity, invitation/verification, company membership and company-bound authorization. |
| Full opening/job lifecycle and approvals | Partially implemented | Opening records and drive lifecycle exist; opening submission/review/approval/publication/close lifecycle is not complete. |
| Eligibility-to-application end-to-end flow | Partially implemented | Drive applications have eligibility checks and database uniqueness; opportunity-based and drive-based application paths need consolidation and status-history tests. |
| Application timeline, remarks, resume snapshot and withdrawal policy | Partially implemented | Append-only events capture application submission, status transitions, scheduled-round progression, offer release/response and verified joining. Applications snapshot the private resume version; student timeline hides internal events/metadata. Reviewer remarks, rules for replacing a resume after submission and configurable withdrawal policies remain. |
| All requested application statuses | Partially implemented | Current application model uses canonical subset and offers are a separate entity; implement remaining states only where separate operational meaning is required. |

### Drives, rounds, tests and interviews

| Requirement | Status | Remaining work |
|---|---|---|
| On/off-campus drives and candidate audiences | Partially implemented | Existing drives support company, campus, cohort targeting, venue/link and schedules; validate full multi-campus/pool workflow. |
| Multiple openings per drive | Partially implemented | Current schema links a drive to an opening; full multi-opening drive support needs modelling and migration. |
| Configurable recruitment round history | Partially implemented | Interview round number/type and tests exist; round template registry, evaluator panels and immutable candidate round histories need completion. |
| Aptitude/coding/technical scorecards and pass rules | Partially implemented | Test participant result/score/feedback exists; add rubric, evaluator, marks validation, pass/fail configuration and candidate history. |
| Interview panel, calendar and conflict detection | Partially implemented | Interview schedules and candidate conflict checks exist; add panel member identities/availability and room/resource conflict checks. |
| Reschedule/cancel notifications | Partially implemented | In-app outbox automation exists; validate all reschedule/cancel paths and candidate history in integration tests. |

### Offers, joining and placement verification

| Requirement | Status | Remaining work |
|---|---|---|
| Offer create/revise/respond | Partially implemented | Existing offer workflow and response deadline exist; add immutable offer revision snapshots, viewed/expired/withdrawn lifecycle and employer confirmation. |
| Multiple offers and dream-company policy | Not implemented | Add institution/season-configurable policy rules; do not hard-code one-offer assumptions. |
| Joining evidence and verification | Partially implemented | Dedicated verification and verified-only outcome counting exist; add employer confirmation, proof file relation, deferred joining, non-joining reasons and correction workflow. |
| Selected/offered/accepted/joined/verified distinction | Implemented but not fully verified | Separate offer state and joiningStatus are retained; direct joined shortcut now blocked. Legacy rows and all transition edge cases still need migration/runtime review. |
| PPO, offer withdrawal and not-joined handling | Not implemented | Add explicit states and auditable transition workflows. |

### Student portal, coordinators, training and communication

| Requirement | Status | Remaining work |
|---|---|---|
| Student profile/jobs/eligibility/applications/interviews/offers/calendar | Partially implemented | Existing student pages and APIs exist; full lifecycle and browser E2E acceptance pending. |
| Department coordinator portal | Partially implemented | Backend scoping is improved; complete assignments, profile verification, departmental reporting and coordinator UI. |
| LMS/assessment reuse for preparation | Partially implemented | Existing placement tests and LMS/assessment modules exist separately; integrate practice plans, question banks, mock interviews and readiness tracking without duplicating engines. |
| In-app placement notifications | Partially implemented | Domain event outbox and stable dedupe keys exist; test delivery on every required event and retry path. |
| Email, SMS and WhatsApp | Awaiting external configuration | Provider selection, credentials, templates, consent, delivery receipts and retry policies are not implemented/verified for placement. |
| Notification consent/history | Partially implemented | Existing in-app notifications/outbox history; add channel-specific consent and delivery records. |

### Analytics, reports, permissions and operations

| Requirement | Status | Remaining work |
|---|---|---|
| Verified placement rates and package statistics | Implemented but not fully verified | Source and tests updated; run database integration tests and reconcile against independent SQL fixtures. |
| Season/academic year/campus/department/programme/batch filters | Partially implemented | Season filters now scope drive, application, interview, assessment and report-summary data; reports use season batch cohort. Academic-year/campus/department/programme/batch filters and season-aware detailed exports remain. |
| Denominator definition | Partially implemented | Institution-wide rate uses active enrolments; season rate uses active enrolments in configured season batches. Add configurable graduating/eligible cohort denominators and explicit denominator selection. |
| Company/department/batch reports and historical comparisons | Partially implemented | Basic datasets and export endpoints exist; add defined grouped reports and season comparisons. |
| PDF/Excel/CSV exports | Partially implemented | Existing generic export actions are present; verify all placement datasets, applied filters, scoped authorization and file formats. |
| Backend authorization and tenant isolation | Partially implemented | Router authorization and service scopes exist; complete adversarial tests on every read/write route, especially company, drive, interview, test, offer and documents. |
| Audit log and historical data retention | Partially implemented | Existing audit log/outbox plus file retention; add authoritative application/offer/round timelines and correction records. |
| Performance/pagination | Partially implemented | Drive query scope applied before pagination; application/company/opening/interview/test lists and aggregate query plans still need a full review. |
| Full automated business journey | Partially implemented | Tests exist for outbox/audience/offers and new cases; season, eligibility, job approval, recruiter, application, rounds, reports, notification and multi-tenant E2E tests remain. |

## Verification state

- **Not run in this checkpoint:** Prisma schema validation/generation, migration validation/deploy to disposable DB, backend TypeScript check, backend build/lint/test, frontend TypeScript/lint/build, browser E2E.
- GitHub Actions workflow files were updated to include this development branch, but GitHub returned no workflow runs or check suites for the inspected branch commits. The tests/build therefore remain unverified.
- **Not run:** live Render database inspection or production browser validation.
- **Not run:** any migration or data command against production.
- Existing integration tests are gated by `RUN_POSTGRES_INTEGRATION=1` and `DATABASE_URL`. Resume, season, application-timeline and eligibility-decision/override migrations have not been applied anywhere.

## Recommended next verified execution order

1. Run Prisma validation/generation and all backend checks against a disposable PostgreSQL database; repair type/build/test failures.
2. Run the placement audience, automation and offer integration tests, including the new privacy, resume and verified-joining assertions.
3. Finish application status timeline and resume-version snapshot, then complete the opening/drive workflow and recruiter/company authorization.
4. Implement season and versioned policy foundation; connect eligibility decisions, overrides and reevaluation.
5. Complete recruitment rounds, scorecards, interview panels, joining/employer confirmation and offer history.
6. Complete coordinator permissions, TPO filters/reports, LMS readiness, external notification channels and full browser E2E.
7. Perform adversarial cross-tenant/campus/department/student/recruiter tests and reconcile report calculations against database fixtures.

**This checkpoint is deliberately honest: it records implementation progress and the remaining scope. It is not an acceptance certificate for the entire Placement Management master specification.**
