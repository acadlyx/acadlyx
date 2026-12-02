import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const read = (file) => readFileSync(resolve(process.cwd(), file), "utf8");

const layout = read("src/app/layout.tsx");
const unifiedCss = read("src/app/acadlyx-unified-design.css");
const phase1 = read("src/components/phase1/Phase1ModulePage.tsx");
const phase2 = read("src/components/phase2/Phase2ModulePage.tsx");
const student = read("src/app/student/page.tsx");
const studentCalendar = read("src/app/student/calendar/page.tsx");
const studentNotifications = read("src/components/student/StudentNotificationsPage.tsx");
const studentManagement = read("src/components/dashboard/StudentManagement.tsx");
const parent = read("src/app/parent/page.tsx");
const faculty = read("src/app/faculty/page.tsx");
const intelligence = read("src/app/intelligence/page.tsx");
const adminModule = read("src/components/admin/AdminModulePage.tsx");
const adminPortal = read("src/components/dashboard/AdminPortal.tsx");
const login = read("src/app/login/page.tsx");
const forgotPassword = read("src/app/forgot-password/page.tsx");
const resetPassword = read("src/app/reset-password/page.tsx");
const accountMenu = read("src/components/auth/AccountMenu.tsx");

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
assert.match(student, /SharedErrorState/, "student errors must use the shared error component");
assert.doesNotMatch(student, /\b(?:bg|text|border)-blue-\d{2,3}\b|hover:(?:bg|text|border)-blue-\d{2,3}\b/, "student page must not retain page-specific blue utility styles");
assert.doesNotMatch(studentCalendar, /indigo-/, "student calendar must use the shared brand selection and event colours");
assert.doesNotMatch(studentNotifications, /indigo-/, "student notifications must use the shared brand action and unread-state colours");
assert.match(studentManagement, /DashboardPageHeader/, "student management must use the shared page header");
assert.match(studentManagement, /DashboardCard/, "student form sections must use the shared card pattern");
assert.match(studentManagement, /acadlyx-form-control/, "student management fields must use shared form controls");
assert.doesNotMatch(studentManagement, /blue-|bg-amber-600/, "student management actions must use the shared primary style; status chips remain semantic");

assert.match(parent, /DashboardPageHeader/, "parent portal must use the shared page header");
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
assert.match(unifiedCss, /focus-visible\\:ring-blue-500/, "legacy keyboard focus rings must be mapped to the shared green focus colour");

process.stdout.write("Frontend design consistency source checks passed.\n");
