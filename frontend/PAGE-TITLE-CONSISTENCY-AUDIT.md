# ACADLYX route-title and page-layout consistency audit

Implementation branch: `platform-wide-page-title-consistency-2026-12-02`
Base branch: `production-upgrade-2026-09-20`

## Standard page contract

Authenticated workspace pages use one route-level title component: `DashboardPageHeader`.

- One page-level H1 is rendered by the shared route header.
- Optional breadcrumbs sit above the H1.
- Page actions are aligned in the same header row, on the right on desktop and below the title on narrow screens.
- Section headings are H2; individual card/list headings use the appropriate lower level.
- Route titles do not live inside large custom hero cards, empty-state panels, KPI panels, or one-off header blocks.
- Loading, error, empty, and populated states keep the same route title in the same position.
- The app shell's institution/context breadcrumb remains separate from the page's local breadcrumb.

`PageHeader` from the design system now uses the same route-title classes, and `SectionHeader` renders an H2 rather than creating another H1.

## Routes and shared workspaces standardized

### Student workspace

- Documents
- Assignments and assignment detail
- Academic record
- Attendance
- Academic enrollment
- Calendar
- Timetable
- Fees and payments
- Profile, results, and examinations views using the shared student record component
- Notifications
- Placement overview and placement profile
- OBE workspace
- LMS workspace
- Certificates
- Notices
- Leave, Library, and Course Registration through the shared StudentSelfServiceModule
- Examination subroutes through the shared StudentExaminationsModule

### Institutional and cross-role workspaces

- Director dashboard
- Chairman dashboard
- Dean dashboard
- Faculty dashboard and shared Faculty/Parent profile page
- Parent dashboard
- Super Admin
- Data Import & Export
- Placement Command Center
- ERP Operations
- Website CMS
- Institutional Intelligence
- Phase 1 and Phase 2 module templates
- Admin module and Institution Admin workspaces

## Structural corrections

- Removed page-specific title cards from the student Documents, Assignments, Attendance, Timetable, Academic Record, OBE, and Placement views.
- Replaced the OBE eyebrow/hero/description treatment with the shared title and course-offering action.
- Removed the LMS page's standalone H1 in loading, denied, and populated states.
- Moved actions such as Refresh, Print, Publish notice, Data Export, and Super Admin create actions into the shared header action slot.
- Replaced competing H1s in student profile/records, notifications, enrolment, and assignment detail views with section-level headings or metadata.
- Corrected nested main landmarks in the touched dashboard pages; the shell owns the main landmark.
- Unified the PageHeader and DashboardPageHeader title/action structure and added explicit desktop/mobile action alignment.

## Regression coverage

`frontend/scripts/test-ui-consistency.mjs` now checks the shared title component, title/action alignment, section heading hierarchy, and representative student, leadership, administrative, and operational workspace routes.

The App Router inventory contains 312 `page.tsx` route files. Many are aliases or use shared Phase 1/Phase 2/student templates, so changing a shared component updates multiple routes. The route inventory is not the same as 312 separate visual browser inspections: the current implementation and regression coverage target the route families and bespoke pages identified in this audit. The PR's CI and browser checks must pass before these changes are treated as deployment-ready.
