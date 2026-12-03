import { test, expect } from "@playwright/test";

const baseURL = process.env.ACADLYX_BROWSER_BASE_URL ?? "http://127.0.0.1:3000";
const permissions = [
  "reports.read", "students.read", "faculty.read", "departments.read", "courses.read",
  "exams.read", "exams.approve", "results.read", "fees.read", "fees.structure.read",
  "fees.structure.manage", "fees.structure.approve", "fees.structure.publish", "fees.assign",
  "attendance.read", "admissions.read", "placements.read", "obe.read", "lms.read", "operations.read",
  "events.read", "notices.read", "notifications.read", "intelligence.read",
  "timetable.read", "calendar.read", "fees.reports.export", "students.export",
];

async function installAuthenticatedSession(page, role) {
  await page.addInitScript(() => {
    sessionStorage.setItem("acadlyx_access_token", "browser-test-access-token");
    sessionStorage.setItem("acadlyx_refresh_token", "browser-test-refresh-token");
  });

  let metricRequests = 0;
  const user = {
    id: `browser-test-${role.toLowerCase()}`,
    institutionId: "browser-test-institution",
    email: `${role.toLowerCase()}@browser-test.invalid`,
    idNumber: `TEST-${role}`,
    firstName: "Browser",
    lastName: role === "CHAIRMAN" ? "Chairman" : role === "STUDENT" ? "Student" : "Director",
    roles: [role],
    permissions,
    tenantFeatures: ["fees", "exams", "lms", "attendance", "placements", "admissions", "obe", "cms", "students", "faculty", "timetable", "results", "reports"],
  };

  await page.route("**/api/v1/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;

    if (path.endsWith("/auth/me")) {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ success: true, data: user }) });
      return;
    }
    if (path.endsWith("/workspace/context")) {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ success: true, data: { institution: { name: "Browser Test Institution", logoUrl: null }, breadcrumbs: [] } }) });
      return;
    }
    if (path.endsWith("/students/me/dashboard") && role === "STUDENT") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            institution: { name: "Browser Test Institution", logoUrl: null, primaryColor: null, secondaryColor: null },
            student: { firstName: "Browser", lastName: "Student", email: "student@browser-test.invalid", rollNumber: "MCA-001" },
            program: { id: "program-1", name: "Master of Computer Applications", code: "MCA", level: "POSTGRADUATE" },
            academicYear: null,
            section: null,
            courseOfferings: [],
            attendancePercentage: 86,
            subjectAttendance: [],
            todaysClasses: [{ time: "10:00 AM", courseCode: "MCA301", courseName: "Cloud Computing", location: "Room 204" }],
            assignments: [{ id: "assignment-1", courseCode: "MCA301", title: "Cloud lab record", dueLabel: "Today", status: "pending" }],
            announcements: [{ id: "notice-1", title: "Semester examination notice", postedLabel: "Today" }],
            upcomingEvents: [],
            academicHealth: { attendance: 86, assignments: 70, internalMarks: 76, engagement: 80, academicHealth: 78 },
            academicRisk: "LOW",
            recommendations: ["Review upcoming coursework"],
          },
        }),
      });
      return;
    }
    if (path.endsWith("/placements/criteria-options")) {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ success: true, data: { campuses: [], departments: [], programs: [], batches: [], semesters: [], skills: [] } }) });
      return;
    }
    if (path.endsWith("/placements/metrics")) {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ success: true, data: { companies: 0, drives: 0, openDrives: 0, applications: 0, offers: 0, acceptedOffers: 0, joinedOffers: 0, placementRate: 0, offerAcceptanceRate: 0, joiningRate: 0, averagePackage: 0, highestPackage: 0 } }) });
      return;
    }
    if ((path.endsWith("/erp/me/summary") || path.endsWith("/erp/me/workspace")) && role === "DIRECTOR") {
      metricRequests += 1;
      if (metricRequests === 1) {
        await route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ success: false, message: "Synthetic temporary outage" }) });
      } else {
        await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ success: true, data: { stats: { students: 42, faculty: 7, departments: 2, courses: 12, exams: 3, examResults: 9 } } }) });
      }
      return;
    }
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ success: true, data: [] }) });
  });
}

test("Student workspace keeps daily essentials ahead of its module launcher", async ({ page }) => {
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  await installAuthenticatedSession(page, "STUDENT");

  await page.goto(baseURL + "/student", { waitUntil: "networkidle" });

  await expect(page.getByRole("heading", { name: "Wishing you a good day." })).toBeVisible();
  await expect(page.getByText(/Good (morning|afternoon|evening), Browser/)).toBeVisible();
  await expect(page.getByText("Attendance", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("86%")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Today's classes", exact: true })).toBeVisible();
  await expect(page.getByText("Cloud Computing")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Assignments to finish", exact: true })).toBeVisible();
  await expect(page.getByText("Cloud lab record")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Latest updates", exact: true })).toBeVisible();

  const modulesFollowDailyOverview = await page.locator("#acadlyx-main-content").evaluate(main => {
    const overview = main.querySelector(".acadlyx-content-dashboard");
    const modules = main.querySelector('[aria-label="Workspace modules"]');
    return Boolean(overview && modules && (overview.compareDocumentPosition(modules) & Node.DOCUMENT_POSITION_FOLLOWING));
  });
  expect(modulesFollowDailyOverview).toBe(true);
  await expect(page.locator(".acadlyx-dashboard-sidebar")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Academic health", exact: true })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Upcoming exams", exact: true })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Next actions", exact: true })).toHaveCount(0);
  expect(pageErrors, "student workspace should not throw browser exceptions").toEqual([]);
});

test("authenticated Director workspace handles failed metrics, retry, refresh and browser history", async ({ page }) => {
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  await installAuthenticatedSession(page, "DIRECTOR");

  await page.goto(baseURL + "/director", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: "Director Dashboard", exact: true })).toBeVisible();

  // Landing pages expose the module grid without a sidebar or mobile drawer.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("region", { name: "Workspace modules" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Open navigation" })).toHaveCount(0);
  await expect(page.locator(".acadlyx-dashboard-sidebar")).toHaveCount(0);

  for (const width of [320, 360, 375, 390, 430, 768, 1024, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    const dimensions = await page.evaluate(() => ({
      viewport: window.innerWidth,
      document: document.documentElement.scrollWidth,
    }));
    expect(dimensions.document, `Director workspace overflow at ${width}px`).toBeLessThanOrEqual(dimensions.viewport + 1);
  }

  await expect(page.getByRole("alert").filter({ hasText: "Campus metrics are" })).toContainText("temporarily unavailable");
  await expect(page.getByRole("link", { name: /Reports/i }).first()).toHaveAttribute("href", "/director/reports");
  await expect(page.getByRole("link", { name: /Students/i }).first()).toHaveAttribute("href", "/director/students");

  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByText("42")).toBeVisible();
  await expect(page.getByRole("alert").filter({ hasText: "Campus metrics are" })).toHaveCount(0);

  // Entering a module reveals the shared sidebar and mobile drawer.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("link", { name: "Reports", exact: true }).first().click();
  await expect(page).toHaveURL(/\/director\/reports$/);
  const mobileMenu = page.getByRole("button", { name: "Open navigation" });
  await expect(mobileMenu).toBeVisible();
  await mobileMenu.click();
  const drawer = page.getByRole("dialog", { name: "Mobile workspace navigation" });
  await expect(drawer).toBeVisible();
  expect(await drawer.evaluate(element => element.contains(document.activeElement))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(drawer).toHaveCount(0);
  expect(await page.evaluate(() => document.body.style.overflow)).toBe("");

  // The legacy Operations URL must redirect to the role-specific workspace;
  // the removed Operations page must not return as a duplicate destination.
  await page.goto(baseURL + "/director/operations", { waitUntil: "networkidle" });
  await expect(page).toHaveURL(/\/director$/);
  await page.reload({ waitUntil: "networkidle" });
  await expect(page).toHaveURL(/\/director$/);
  expect(pageErrors, "no unhandled browser exceptions").toEqual([]);
});

test("authenticated Chairman workspace keeps institution-wide navigation role-owned", async ({ page }) => {
  await installAuthenticatedSession(page, "CHAIRMAN");
  await page.goto(baseURL + "/chairman", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: "Chairman Dashboard", exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Workspace modules" })).toBeVisible();
  await expect(page.locator(".acadlyx-dashboard-sidebar")).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Reports/i }).first()).toHaveAttribute("href", "/chairman/reports");
  await expect(page.getByRole("link", { name: /Students/i }).first()).toHaveAttribute("href", "/chairman/students");
  await expect(page.locator('a[href="/chairman/fees"]')).toHaveCount(1);
});


test("placement workspace routes load with scoped authenticated session", async ({ page }) => {
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  await installAuthenticatedSession(page, "PLACEMENT");

  const routes = [
    ["/placements/calendar", "label", "Search schedule"],
    ["/placements/applications", "label", "Search applicants"],
    ["/placements/offers", "label", "Search offers"],
    ["/placements/drives", "label", "Search drives"],
    ["/placements/openings", "heading", "Create job opening"],
    ["/placements/reports", "heading", "Placement data exports"],
  ];

  for (const [path, locatorType, visibleText] of routes) {
    await page.goto(baseURL + path, { waitUntil: "networkidle" });
    const pageAnchor = locatorType === "label"
      ? page.getByLabel(visibleText, { exact: true })
      : page.getByRole("heading", { name: visibleText, exact: true });
    await expect(pageAnchor).toBeVisible();
  }
  expect(pageErrors, "placement pages should not throw browser exceptions").toEqual([]);
});


test("Dean, Management, Registrar and IT workspaces render across supported viewport sizes", async ({ browser }) => {
  const scenarios = [
    { role: "DEAN", path: "/dean", contentHeading: "Academic performance and quality" },
    { role: "MANAGEMENT", path: "/management", contentHeading: "Institutional performance" },
    { role: "REGISTRAR", path: "/registrar", contentHeading: "Student and academic records" },
    { role: "IT", path: "/it", contentHeading: "Authorized service tools" },
  ];

  for (const scenario of scenarios) {
    const page = await browser.newPage();
    const pageErrors = [];
    page.on("pageerror", error => pageErrors.push(error.message));

    try {
      await installAuthenticatedSession(page, scenario.role);
      await page.goto(baseURL + scenario.path, { waitUntil: "networkidle" });
      await expect(page.getByRole("heading", { name: scenario.contentHeading, exact: true })).toBeVisible();
      await expect(page.getByRole("region", { name: "Workspace modules" })).toBeVisible();
      await expect(page.locator(".acadlyx-dashboard-sidebar")).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Open navigation" })).toHaveCount(0);

      for (const width of [320, 360, 390, 430, 768, 1024, 1440, 1920]) {
        await page.setViewportSize({ width, height: 900 });
        const dimensions = await page.evaluate(() => ({
          viewport: window.innerWidth,
          document: document.documentElement.scrollWidth,
        }));
        expect(
          dimensions.document,
          `${scenario.role} workspace overflow at ${width}px`,
        ).toBeLessThanOrEqual(dimensions.viewport + 1);
      }

      if (scenario.role !== "IT") {
        await expect(page.getByText("Not reported").first()).toBeVisible();
      }

      expect(pageErrors, `${scenario.role} workspace runtime exceptions`).toEqual([]);
    } finally {
      await page.close();
    }
  }
});
