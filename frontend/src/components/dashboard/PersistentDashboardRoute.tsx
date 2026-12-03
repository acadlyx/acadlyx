"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { DashboardShell } from "./DashboardShell";

const OUTSIDE_DASHBOARD = [
  /^\/$/,
  /^\/about(?:\/|$)/,
  /^\/about-acadlyx(?:\/|$)/,
  /^\/partners(?:\/|$)/,
  /^\/team(?:\/|$)/,
  /^\/updates(?:\/|$)/,
  /^\/contact(?:\/|$)/,
  /^\/platform(?:\/|$)/,
  /^\/solutions(?:\/|$)/,
  /^\/modules(?:\/|$)/,
  /^\/resources(?:\/|$)/,
  /^\/request-demo(?:\/|$)/,
  /^\/features(?:\/|$)/,
  /^\/education-erp(?:\/|$)/,
  /^\/college-management-system(?:\/|$)/,
  /^\/student-management(?:\/|$)/,
  /^\/admission-management(?:\/|$)/,
  /^\/attendance-management(?:\/|$)/,
  /^\/examination-management(?:\/|$)/,
  /^\/fee-management(?:\/|$)/,
  /^\/obe-management(?:\/|$)/,
  /^\/institutional-intelligence(?:\/|$)/,
  /^\/login(?:\/|$)/,
  /^\/forgot-password(?:\/|$)/,
  /^\/reset-password(?:\/|$)/,
  /^\/mfa(?:\/|$)/,
  /^\/auth(?:\/|$)/,
  /^\/onboarding(?:\/|$)/,
  /^\/setup(?:\/|$)/,
  /^\/admin(?:\/|$)/,
];

function isOutsideDashboard(pathname: string) {
  return OUTSIDE_DASHBOARD.some((pattern) => pattern.test(pathname));
}

function pageTitle(pathname: string) {
  const leaf = pathname.split("/").filter(Boolean).at(-1) || "Workspace";
  return decodeURIComponent(leaf)
    .replace(/[-_]/g, " ")
    .replace(/\b\w/g, (m) => m.toUpperCase());
}

/**
 * Keep this frame outside the route authorization boundary. The boundary may
 * temporarily withhold a destination page while its access check runs, but
 * this component and DashboardShell must remain mounted across route changes
 * so the sidebar, header, and active navigation never disappear.
 */
export function PersistentDashboardRoute({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  if (isOutsideDashboard(pathname)) return <>{children}</>;

  return (
    <DashboardShell
      forceShell
      title={pageTitle(pathname)}
      subtitle="ACADLYX • Institutional workspace"
      moduleLauncherPosition="after-content"
    >
      {children}
    </DashboardShell>
  );
}
