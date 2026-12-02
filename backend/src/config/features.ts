/** Canonical tenant modules. Feature keys are intentionally independent of RBAC permission keys. */
export const TENANT_FEATURES = [
  "academics", "students", "faculty", "attendance", "timetable", "exams", "results",
  "assignments", "fees", "payments", "parent_portal", "notices",
  "notifications", "reports", "import_export", "cms", "documents",
  "analytics", "intelligence", "placements",
  "admissions", "hr", "leave", "library", "calendar", "registration",
  "promotions", "certificates", "audit",
  "lms", "operations", "obe", "accounting", "budgets", "procurement", "inventory", "scholarships",
  "hostel", "transport", "visitors", "facilities", "research", "internships", "alumni", "integrations",
] as const;

export type TenantFeature = typeof TENANT_FEATURES[number];

export function isTenantFeature(value: string): value is TenantFeature {
  return (TENANT_FEATURES as readonly string[]).includes(value);
}
