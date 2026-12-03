import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const read = (file) => readFileSync(resolve(process.cwd(), file), "utf8");

const layout = read("src/app/layout.tsx");
const unifiedCss = read("src/app/acadlyx-unified-design.css");
const phase1 = read("src/components/phase1/Phase1ModulePage.tsx");
const phase2 = read("src/components/phase2/Phase2ModulePage.tsx");
const student = read("src/app/student/page.tsx");
const admissions = read("src/app/admissions/page.tsx");
const studentCalendar = read("src/app/student/calendar/page.tsx");
const studentNotifications = read("src/components/student/StudentNotificationsPage.tsx");
const studentManagement = read("src/components/dashboard/StudentManagement.tsx");
const parent = read("src/app/parent/page.tsx");

const hrPage = read("src/app/hr/page.tsx");
const leaveManagementPage = read("src/app/leave-management/page.tsx");
const auth = read("src/lib/auth.ts");
const protectedRouteBoundary = read("src/components/auth/ProtectedRouteBoundary.tsx");
const dashboardShell = read("src/components/dashboard/DashboardShell.tsx");
const roleWorkspaceLanding = read("src/components/dashboard/RoleWorkspaceLanding.tsx");
const dataTransferActions = read("src/components/dashboard/DataTransferActions.tsx");
const workspaceModuleLauncher = read("src/components/dashboard/WorkspaceModuleLauncher.tsx");
const workspaceFrame = read("src/components/dashboard/UnifiedDashboardFrame.tsx");

const faculty = read("src/app/faculty/page.tsx");
const intelligence = read("src/app/intelligence/page.tsx");
const adminModule = read("src/components/admin/AdminModulePage.tsx");
const adminPortal = read("src/components/dashboard/AdminPortal.tsx");
const login = read("src/app/login/page.tsx");
const forgotPassword = read("src/app/forgot-password/page.tsx");
const resetPassword = read("src/app/reset-password/page.tsx");
const accountMenu = read("src/components/auth/AccountMenu.tsx");
const routeHeader = read("src/components/dashboard/DashboardPageHeader.tsx");
const sectionHeader = read("src/components/dashboard/SectionHeader.tsx");
const designSystem = read("src/components/ui/AcadlyxDesignSystem.tsx");
const studentDocuments = read("src/app/student/documents/page.tsx");
const studentAssignments = read("src/app/student/assignments/page.tsx");
const studentAcademic = read("src/app/student/academic/page.tsx");
const studentAttendance = read("src/app/student/attendance/page.tsx");
const studentEnrollment = read("src/app/student/enrollment/page.tsx");
const studentTimetable = read("src/app/student/timetable/page.tsx");
const studentAssignmentDetail = read("src/app/student/assignments/[id]/page.tsx");
const studentFinance = read("src/components/student/StudentFinancePage.tsx");
const studentRecord = read("src/components/student/StudentRecordPage.tsx");
const studentPlacements = read("src/app/student/placements/page.tsx");
const studentPlacementProfile = read("src/app/student/placements/profile/page.tsx");
const studentNotificationsPage = read("src/components/student/StudentNotificationsPage.tsx");
const obePage = read("src/app/obe/page.tsx");
const lmsPage = read("src/app/lms/page.tsx");
const certificatePage = read("src/app/certificates/page.tsx");
const noticesPage = read("src/app/notices/page.tsx");
const directorDashboard = read("src/components/dashboard/DirectorDashboard.tsx");
const chairmanDashboard = read("src/components/dashboard/ChairmanDashboard.tsx");
const deanDashboard = read("src/components/dashboard/DeanDashboard.tsx");
const importsPage = read("src/app/imports/page.tsx");
const placementsPage = read("src/app/placements/page.tsx");
const superadminPage = read("src/app/superadmin/page.tsx");
const erpPage = read("src/app/erp/page.tsx");
const siteContentPage = read("src/app/site-content/page.tsx");
const workspaceProfilePage = read("src/components/profile/WorkspaceProfilePage.tsx");
const facultyAssignments = read("src/app/faculty/assignments/page.tsx");
const facultyAssignmentDetail = read("src/app/faculty/assignments/[id]/page.tsx");
const facultyMarksEntry = read("src/app/faculty/marks/[courseOfferingId]/page.tsx");
const facultyAttendanceEntry = read("src/app/faculty/attendance/[courseOfferingId]/page.tsx");
const parentStudentDetail = read("src/app/parent/students/[studentId]/page.tsx");

assert.ok(
  layout.indexOf('import "./acadlyx-unified-design.css";') >
    layout.indexOf('import "./public-site.css";'),
  "the unified design layer must load after the legacy global stylesheets",
);

for (const [name, source] of [["Phase 1", phase1], ["Phase 2", phase2]]) {
  assert.match(source, /DashboardPageHeader/, `${name} modules must use the shared page header`);
  assert.match(source, /DashboardCard/, `${name} modules must use the shared card pattern`);
  assert.match(source, /acadlyx-form-control/, `${name} forms must use the shared form controls`);
  assert.doesNotMatch(source, /text-sky-|bg-sky-|border-sky-|focus:border-sky-/, `${name} must not retain a separate sky-blue theme`);
  assert.doesNotMatch(source, /text-indigo-|bg-indigo-|border-indigo-|focus:border-indigo-/, `${name} must not retain a separate indigo theme`);
  assert.doesNotMatch(source, /rounded-3xl|font-black/, `${name} must use the common card radius and type weight`);
}

assert.match(student, /LoadingState/, "student loading must use the shared loading component");

assert.equal((hrPage.match(/<DataExportActions\b/g) || []).length, 1, "HR employee management must show only its employee export toolbar");
assert.ok(hrPage.includes("canManageHr ? listEligibleUsers() : Promise.resolve([])"), "HR read-only access must not require employee-creation lookup permissions");
assert.ok(leaveManagementPage.includes('user?.permissions.includes("leave.read") ? <DataExportActions type="leave-requests" compact /> : null'), "leave exports must appear in Leave Management, not as a duplicate HR toolbar");

assert.match(student, /STUDENT_DASHBOARD_CACHE_KEY/, "student day data must be cached in the current browser tab");
assert.match(student, /readStudentDaySnapshot\(cachedUser\.id\)/, "student dashboard must restore only the current student's snapshot");
assert.ok(student.includes("setData(cachedData);") && student.includes("setLoading(false);"), "a saved same-day student snapshot must render before the refresh request finishes");
assert.match(student, /background: Boolean\(cachedData\)/, "student dashboard refresh must run quietly when a saved snapshot exists");
assert.match(student, /persistStudentDaySnapshot\(currentUser\.id, dashboard\)/, "fresh student dashboard data must replace the saved snapshot");
assert.match(auth, /removeStudentDashboardSnapshot\(\)/, "logout and account changes must clear cached student dashboard data");
assert.match(auth, /CURRENT_USER_CACHE_KEY/, "same-tab current-user snapshot must persist across full page refreshes");
assert.match(auth, /preserveUserCache: true/, "access-token rotation must preserve the same user's session snapshot");
assert.match(auth, /export function restoreCachedCurrentUser/, "the auth layer must synchronously restore the per-tab user snapshot");
assert.ok(auth.includes("persistCurrentUserSnapshot(user)"), "freshly verified identities must refresh the per-tab snapshot");
assert.ok(auth.includes("removeCurrentUserSnapshot();"), "logout and account changes must clear the cached identity snapshot");
assert.match(protectedRouteBoundary, /restoreCachedCurrentUser/, "protected routing must restore same-tab identity before its live auth request");
assert.match(protectedRouteBoundary, /cachedRouteAllowed/, "cached route display must be limited to routes allowed by the last verified snapshot");
assert.ok(protectedRouteBoundary.includes("getCurrentUser()"), "cached route display must still be reconciled with the live authenticated user");
assert.match(dashboardShell, /restoreCachedCurrentUser/, "the persistent dashboard shell must hydrate its identity from the same-tab snapshot");
assert.doesNotMatch(dashboardShell, /WorkspaceContextHeader|workspaceContext|breadcrumbs/, "dashboard shells must not render the institution/program/semester directory trail");

assert.match(dashboardShell, /moduleLauncherPosition = "after-content"/, "workspace module tiles must default below the workspace overview");
assert.doesNotMatch(dashboardShell, /before-content/, "workspace module tiles must never render before the overview");
assert.match(dashboardShell, /children\}\{isWorkspaceLanding && moduleLauncherPosition === "after-content"/, "workspace modules must render after dashboard content");
assert.doesNotMatch(roleWorkspaceLanding, /Everything assigned to this workspace|ROLE_NAVIGATION|<Link/, "role workspace landing must not render a second module grid");
assert.match(roleWorkspaceLanding, /Current workspace activity/, "role workspace landing must preserve its activity snapshot");
assert.match(workspaceModuleLauncher, /groupModules/, "module launchers must be grouped by their workspace category");
assert.doesNotMatch(workspaceModuleLauncher, /\{modules\.length\}|group\.modules\.length|padStart\(2, "0"\)/, "workspace module launchers must not display total or per-group module counts");
assert.doesNotMatch(workspaceModuleLauncher, /font-mono text-\[10px\]|ModuleArrow|sequence \+=|\{index\}/, "module cards must not show sequence numbers or arrow indicators");
assert.match(workspaceModuleLauncher, /rounded-xl border border-\[#e2dbd0\]/, "module launchers must render each module inside a rounded bordered card");
assert.doesNotMatch(workspaceModuleLauncher, /min-h-\[148px\]|items-center justify-center gap-4|border-b border-\[#e5ded3\]/, "module launchers must not regress to oversized centered tiles or divider-only rows");
assert.match(workspaceModuleLauncher, /aria-label="Workspace modules"/, "the module collection must remain accessible");
for (const icon of ["attendance", "timetable", "library", "reports", "procurement", "communication", "accreditation"]) {
  assert.match(workspaceFrame, new RegExp(`return "${icon}"`), `workspace navigation must use a distinct ${icon} icon`);
}


assert.equal((dataTransferActions.match(/>Export<\/button>/g) || []).length, 1, "workspace data transfer must expose exactly one Export action");
assert.match(dataTransferActions, /aria-label="Export format"/, "workspace export formats must be selected from one format control");

assert.match(student, /DashboardPageHeader/, "student dashboard must use the shared route title");
assert.doesNotMatch(student, /<h1\b|rounded-2xl border border-slate-200 bg-white p-6 shadow-sm/, "student dashboard must not wrap its route title in a bespoke hero card");
assert.match(admissions, /DashboardPageHeader/, "Admissions must use the shared route title");
assert.doesNotMatch(admissions, /<h1\b|rounded-3xl border border-slate-200 bg-white p-6 shadow-sm/, "Admissions must not render a bespoke page title card");
assert.match(student, /ErrorState/, "student errors must use the shared error component");
assert.doesNotMatch(student, /\b(?:bg|text|border)-blue-\d{2,3}\b|hover:(?:bg|text|border)-blue-\d{2,3}\b/, "student page must not retain page-specific blue utility styles");
assert.doesNotMatch(studentCalendar, /indigo-/, "student calendar must use the shared brand selection and event colours");
assert.doesNotMatch(studentNotifications, /indigo-/, "student notifications must use the shared brand action and unread-state colours");
assert.match(studentManagement, /DashboardPageHeader/, "student management must use the shared page header");
assert.match(studentManagement, /DashboardCard/, "student form sections must use the shared card pattern");
assert.match(studentManagement, /acadlyx-form-control/, "student management fields must use shared form controls");
assert.doesNotMatch(studentManagement, /blue-|bg-amber-600/, "student management actions must use the shared primary style; status chips remain semantic");

assert.match(parent, /DashboardPageHeader/, "parent portal must use the shared page header");
assert.match(parent, /SectionHeader/, "parent page sections must use the shared section header");
assert.equal((parent.match(/<DashboardPageHeader\b/g) || []).length, 1, "parent portal must have exactly one route-level H1 header");
assert.match(parent, /LoadingState/, "parent portal must use the shared loading component");
assert.match(parent, /SharedErrorState/, "parent portal must use the shared error component");
assert.doesNotMatch(parent, /handleLogout|bg-slate-950 p-6 text-white|Parent Portal<\/h1>/, "parent portal must not duplicate shell controls or its old dark hero");

assert.match(faculty, /DashboardPageHeader/, "faculty dashboard must use the shared page header");
assert.match(faculty, /LoadingState/, "faculty loading must use the shared loading component");
assert.match(faculty, /ErrorState/, "faculty errors must use the shared error component");
assert.doesNotMatch(faculty, /handleLogout|ACADLYX Faculty Portal/, "faculty page must not duplicate shell sign-out or branding");

assert.match(intelligence, /DashboardPageHeader/, "intelligence page must use the shared page header");
assert.match(intelligence, /acadlyx-ai-workspace/, "intelligence composer must use the shared light workspace surface");
assert.doesNotMatch(intelligence, /violet-|bg-slate-950 p-5 text-white/, "intelligence page must not retain its separate violet/dark theme");

assert.match(adminModule, /DashboardPageHeader/, "admin modules must use the shared page header");
assert.doesNotMatch(adminModule, /blue-|violet-|indigo-|bg-gradient/, "admin module template must not retain its separate accent theme or decorative gradient");
assert.match(adminModule, /acadlyx-button-primary/, "admin module primary actions must use the shared button");
assert.match(adminPortal, /DashboardPageHeader/, "admin portal must use the shared page header");
assert.match(adminPortal, /LoadingState/, "admin portal must use the shared loading state");
assert.match(adminPortal, /DashboardCard/, "admin portal must use the shared card pattern");
assert.doesNotMatch(adminPortal, /bg-blue-|text-blue-|bg-\[#244638\]/, "admin portal must not retain the old blue or dark hero treatment");

for (const [name, source] of [
  ["login", login],
  ["forgot password", forgotPassword],
  ["reset password", resetPassword],
]) {
  assert.match(source, /acadlyx-auth-screen/, `${name} must use the shared authentication surface`);
}

assert.doesNotMatch(accountMenu, /bg-blue-600|bg-blue-700|focus:border-blue-/, "account menu actions and focus states must not retain the old blue theme");
assert.match(unifiedCss, /\.acadlyx-dashboard-root :where\(button, a\[href\], \[role="button"\]\)/, "the unified design layer must normalize shell-menu actions, not only page-body controls");
assert.match(unifiedCss, /button\[class~="bg-blue-600"\]/, "body-level modal portal primary actions must use the institutional action mapping");
assert.match(unifiedCss, /\.acadlyx-ai-workspace/, "the intelligence workspace must have an explicit shared-surface contract");
assert.match(unifiedCss, /\.acadlyx-form-control/, "shared form control tokens must be defined");
assert.match(unifiedCss, /\.acadlyx-metric-card/, "shared metric-card tokens must be defined");
assert.match(unifiedCss, /--acadlyx-primary: #315c4a/, "the brand primary must remain the institutional green");
assert.ok(unifiedCss.includes(":has(> div > h1)"), "legacy title panels must be normalized to the shared route-header treatment");
assert.ok(unifiedCss.includes(":has(> h1)"), "direct route title wrappers must be normalized");
assert.match(unifiedCss, /Route title normalization/, "the route-title normalization layer must remain present");
assert.ok(unifiedCss.includes(".acadlyx-dashboard-root :is(h1, h2, h3, h4, h5, h6) {") && unifiedCss.includes("color: var(--acadlyx-text) !important"), "authenticated headings must not preserve route-specific white title colours");
assert.match(unifiedCss, /focus-visible\\:ring-blue-500/, "legacy keyboard focus rings must be mapped to the shared green focus colour");

assert.match(routeHeader, /<h1 className="acadlyx-route-title">\{title\}<\/h1>/, "every route header must render the canonical page-level H1");
assert.match(routeHeader, /acadlyx-route-header-main/, "route title and actions must share one aligned header row");
assert.match(unifiedCss, /\.acadlyx-route-header-main\s*\{[\s\S]*?justify-content:\s*space-between/, "route title actions must use consistent right-aligned layout");
assert.match(designSystem, /acadlyx-route-title/, "design-system PageHeader must share the route title typography");
assert.match(sectionHeader, /<h2 className="text-lg font-semibold/, "section headers must use H2 hierarchy rather than introducing another page H1");

for (const [name, source] of [
  ["student documents", studentDocuments],
  ["student assignments", studentAssignments],
  ["student academic record", studentAcademic],
  ["student attendance", studentAttendance],
  ["student enrollment", studentEnrollment],
  ["student timetable", studentTimetable],
  ["student assignment detail", studentAssignmentDetail],
  ["student finance", studentFinance],
  ["student record", studentRecord],
  ["student placement", studentPlacements],
  ["student placement profile", studentPlacementProfile],
  ["student notifications", studentNotificationsPage],
  ["OBE", obePage],
  ["LMS", lmsPage],
  ["certificates", certificatePage],
  ["notices", noticesPage],
]) {
  assert.match(source, /DashboardPageHeader/, `${name} must use the shared route title component`);
}

assert.doesNotMatch(studentDocuments, /<h1\b|No documents available<\/h1>/, "student documents must not hide the route title inside an empty-state card");
assert.doesNotMatch(studentAssignments, /<h1\b|bg-blue-|text-blue-|rounded-2xl border border-slate-200 bg-white p-6 shadow-sm/, "student assignments must not use a bespoke title card or blue actions");
assert.doesNotMatch(studentAcademic, /<h1\b|uppercase tracking-\[0\.16em\].*Current enrollment/, "student academic record must not use a bespoke title or eyebrow");
assert.doesNotMatch(studentAttendance, /<h1\b|My attendance/, "student attendance must not add a second custom title panel");
assert.match(studentAttendance, /getMyAttendanceHistory/, "student attendance must load date-wise submitted session history");
assert.match(studentAttendance, /Not recorded/, "missing individual marks must remain visible as not recorded");
assert.match(studentAttendance, /"calendar"|"records"|"subjects"/, "student attendance must provide calendar, records and subject views");
assert.match(studentAttendance, /Weekly timetable/, "student attendance must include a subject-by-date weekly timetable");
assert.match(studentAttendance, /Show by subject/, "student attendance must filter by subject");
assert.match(studentAttendance, /Show by date/, "student attendance must filter by date range");
assert.match(studentAttendance, /Attendance status/, "student attendance must filter by status");
assert.match(studentAttendance, /bg-emerald-100/, "present sessions must use green");
assert.match(studentAttendance, /bg-red-100/, "absent sessions must use red");
assert.match(studentAttendance, /bg-slate-200/, "suspended classes must use grey");
assert.match(studentAttendance, /Export CSV/, "student attendance must export the filtered records");
assert.match(studentAttendance, /Print/, "student attendance must support a print format");
assert.match(facultyAttendanceEntry, /updateAttendanceSuspension/, "Faculty attendance must support class suspension and resumption");
assert.match(facultyAttendanceEntry, /Class suspended/, "Faculty must see the session-level suspended state");
assert.doesNotMatch(studentEnrollment, /<h1\b|uppercase tracking-\[0\.16em\]/, "student enrollment status must not become a competing route title");
assert.doesNotMatch(studentTimetable, /<h1\b|My weekly timetable/, "student timetable must not render its own competing title panel");
assert.doesNotMatch(studentAssignmentDetail, /<h1\b|uppercase tracking-\[0\.18em\].*Assignment/, "assignment details must use the shared route header");
assert.doesNotMatch(obePage, /Academic outcomes|OBE workspace|<h1\b/, "OBE must not retain the bespoke hero heading and eyebrow");
assert.match(obePage, /LoadingState/, "OBE must use the shared loading state");
assert.doesNotMatch(lmsPage, /<h1\b|acadlyx-page-title/, "LMS route title must be rendered only by the shared route header");
assert.doesNotMatch(studentRecord, /<h1\b/, "student record subviews must not introduce nested page-level H1 elements");
assert.doesNotMatch(studentNotificationsPage, /<h1\b/, "notifications inbox title must remain a section heading");
assert.doesNotMatch(studentFinance, /<h1\b/, "finance content must not repeat the route title in loading, error and success states");
assert.doesNotMatch(studentTimetable, /blue-/, "student timetable must not retain a separate blue event accent");
assert.doesNotMatch(studentPlacements, /blue-/, "student placement must use the institutional accent palette");
assert.doesNotMatch(obePage, /blue-/, "OBE controls and actions must use the institutional accent palette");
for (const [name, source] of [
  ["Director dashboard", directorDashboard],
  ["Chairman dashboard", chairmanDashboard],
  ["Dean dashboard", deanDashboard],
  ["Data import/export", importsPage],
  ["Placement command center", placementsPage],
  ["Super Admin", superadminPage],
  ["ERP Operations", erpPage],
  ["Website CMS", siteContentPage],
  ["Faculty/Parent profile", workspaceProfilePage],
]) {
  assert.match(source, /DashboardPageHeader/, `${name} must use the shared route title component`);
}
assert.doesNotMatch(directorDashboard, /<h1\b/, "Director dashboard must use the shared page H1");
assert.doesNotMatch(chairmanDashboard, /<h1\b/, "Chairman dashboard must use the shared page H1");
assert.doesNotMatch(deanDashboard, /<h1\b/, "Dean dashboard must use the shared page H1");
assert.doesNotMatch(importsPage, /<h1\b|Excel\s+\/\s+CSV Data Center/, "Data Import must not retain its custom title panel");
assert.doesNotMatch(placementsPage, /<h1\b/, "Placement Command Center must render its title through the shared header");
assert.doesNotMatch(placementsPage, /blue-/, "Placement Command Center must not retain a separate blue accent theme");
assert.doesNotMatch(superadminPage, /<h1\b|Super Admin<\/h1>/, "Super Admin must use the shared route title");
assert.doesNotMatch(erpPage, /<h1\b|Operations Center<\/h1>/, "ERP Operations must use the shared route title");
assert.doesNotMatch(siteContentPage, /<h1\b|Public website content<\/h1>/, "Website CMS must use the shared route title");
assert.doesNotMatch(workspaceProfilePage, /<h1\b/, "Faculty and Parent profiles must not repeat a page-level heading within the profile card");

for (const [name, source] of [
  ["faculty assignments", facultyAssignments],
  ["faculty assignment review", facultyAssignmentDetail],
  ["faculty internal marks", facultyMarksEntry],
  ["faculty attendance entry", facultyAttendanceEntry],
  ["parent student detail", parentStudentDetail],
]) {
  assert.match(source, /DashboardShell/, `${name} must use the authenticated workspace shell`);
  assert.match(source, /DashboardPageHeader/, `${name} must use the canonical route title`);
  assert.doesNotMatch(source, /<h1\b/, `${name} must not render a page-specific H1 outside the shared header`);
}
assert.doesNotMatch(parentStudentDetail, /bg-slate-950 p-6 text-white|uppercase tracking-\[0\.2em\]/, "parent student detail must not retain its bespoke dark hero and eyebrow");

process.stdout.write("Frontend design consistency source checks passed.\n");
