"use client";

import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { usePathname } from "next/navigation";
import { DashboardShell } from "./DashboardShell";

const OUTSIDE_DASHBOARD = [
  /^\\/$/,
  /^\\/about(?:\\/|$)/,
  /^\\/about-acadlyx(?:\\/|$)/,
  /^\\/partners(?:\\/|$)/,
  /^\\/team(?:\\/|$)/,
  /^\\/updates(?:\\/|$)/,
  /^\\/contact(?:\\/|$)/,
  /^\\/platform(?:\\/|$)/,
  /^\\/solutions(?:\\/|$)/,
  /^\\/modules(?:\\/|$)/,
  /^\\/resources(?:\\/|$)/,
  /^\\/request-demo(?:\\/|$)/,
  /^\\/features(?:\\/|$)/,
  /^\\/education-erp(?:\\/|$)/,
  /^\\/college-management-system(?:\\/|$)/,
  /^\\/student-management(?:\\/|$)/,
  /^\\/admission-management(?:\\/|$)/,
  /^\\/attendance-management(?:\\/|$)/,
  /^\\/examination-management(?:\\/|$)/,
  /^\\/fee-management(?:\\/|$)/,
  /^\\/obe-management(?:\\/|$)/,
  /^\\/institutional-intelligence(?:\\/|$)/,
  /^\\/login(?:\\/|$)/,
  /^\\/forgot-password(?:\\/|$)/,
  /^\\/reset-password(?:\\/|$)/,
  /^\\/mfa(?:\\/|$)/,
  /^\\/auth(?:\\/|$)/,
  /^\\/onboarding(?:\\/|$)/,
  /^\\/setup(?:\\/|$)/,
  /^\\/admin(?:\\/|$)/,
];

function isOutsideDashboard(pathname: string) {
  return OUTSIDE_DASHBOARD.some((pattern) => pattern.test(pathname));
}

function pageTitle(pathname: string) {
  const leaf = pathname.split("/").filter(Boolean).at(-1) || "Workspace";
  return decodeURIComponent(leaf)
    .replace(/[-_]/g, " ")
    .replace(/\\b\\w/g, (m) => m.toUpperCase());
}

export function PersistentDashboardRoute({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [leavingDashboard, setLeavingDashboard] = useState(false);

  useEffect(() => {
    // Once the destination route commits, normal route ownership takes over.
    setLeavingDashboard(false);
  }, [pathname]);

  useEffect(() => {
    const hideDashboardForDestination = (destinationPath: string) => {
      if (!isOutsideDashboard(destinationPath)) return;
      // Remove the workspace shell synchronously, before Next.js starts the
      // public route transition. This prevents the outgoing blue dashboard
      // from remaining mounted while the destination page streams.
      flushSync(() => setLeavingDashboard(true));
    };

    const handleClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) return;

      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest<HTMLAnchorElement>("a[href]");
      if (!anchor || anchor.hasAttribute("download")) return;
      if (anchor.target && anchor.target !== "_self") return;

      let destination: URL;
      try {
        destination = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }

      if (destination.origin !== window.location.origin) return;
      hideDashboardForDestination(destination.pathname);
    };

    const handlePopState = () => {
      hideDashboardForDestination(window.location.pathname);
    };

    document.addEventListener("click", handleClick, true);
    window.addEventListener("popstate", handlePopState);
    return () => {
      document.removeEventListener("click", handleClick, true);
      window.removeEventListener("popstate", handlePopState);
    };
  }, []);

  if (isOutsideDashboard(pathname)) return <>{children}</>;
  if (leavingDashboard) return null;

  return (
    <DashboardShell
      forceShell
      title={pageTitle(pathname)}
      subtitle="ACADLYX • Institutional workspace"
    >
      {children}
    </DashboardShell>
  );
}
