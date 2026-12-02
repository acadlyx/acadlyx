"use client";

import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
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

const PUBLIC_SITE_DESTINATIONS = [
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
];

function matchesRoute(pathname: string, patterns: RegExp[]) {
  return patterns.some((pattern) => pattern.test(pathname));
}

function pageTitle(pathname: string) {
  const leaf = pathname.split("/").filter(Boolean).at(-1) || "Workspace";
  return decodeURIComponent(leaf)
    .replace(/[-_]/g, " ")
    .replace(/\b\w/g, (m) => m.toUpperCase());
}

export function PersistentDashboardRoute({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [leavingDashboard, setLeavingDashboard] = useState(false);

  useEffect(() => {
    // The destination has committed; the public route now owns the screen.
    setLeavingDashboard(false);
  }, [pathname]);

  useEffect(() => {
    const removeDashboardForPublicDestination = (destinationPath: string) => {
      if (!matchesRoute(destinationPath, PUBLIC_SITE_DESTINATIONS)) return;

      // Unmount the actual DashboardShell synchronously before Next.js starts
      // the route transition. Do not replace it with another visual loader.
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
      removeDashboardForPublicDestination(destination.pathname);
    };

    const handlePopState = () => {
      removeDashboardForPublicDestination(window.location.pathname);
    };

    document.addEventListener("click", handleClick, true);
    window.addEventListener("popstate", handlePopState);
    return () => {
      document.removeEventListener("click", handleClick, true);
      window.removeEventListener("popstate", handlePopState);
    };
  }, []);

  if (matchesRoute(pathname, OUTSIDE_DASHBOARD)) return <>{children}</>;

  return (
    <DashboardShell
      forceShell
      title={pageTitle(pathname)}
      subtitle="ACADLYX • Institutional workspace"
    >
      {leavingDashboard ? (
        <div
          role="status"
          aria-live="polite"
          className="min-h-[45vh] px-5 py-8 text-sm text-slate-500 sm:px-7"
        >
          Loading page…
        </div>
      ) : children}
    </DashboardShell>
  );
}
