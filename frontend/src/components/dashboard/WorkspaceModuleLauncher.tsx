"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import {
  navigationIconKey,
  SvgIcon,
} from "./UnifiedDashboardFrame";
import type {
  DashboardNavigationItem,
} from "./UnifiedDashboardFrame";

function flattenNavigation(
  items: DashboardNavigationItem[],
): DashboardNavigationItem[] {
  return items.flatMap((item) => {
    if (item.children?.length) {
      return flattenNavigation(item.children).map((child) => ({
        ...child,
        group: child.group || item.group,
      }));
    }

    return [item];
  });
}

export function WorkspaceModuleLauncher({
  navigation,
}: {
  navigation: DashboardNavigationItem[];
}) {
  const pathname = usePathname();

  const modules = flattenNavigation(navigation).filter((item) => {
    if (item.disabled || !item.href.startsWith("/")) {
      return false;
    }

    const [destination, query] = item.href.split("?");
    // The current workspace overview is the landing page itself, not a
    // separate module tile. Query-based modules remain visible even when
    // they share the same pathname as the landing page.
    return destination !== pathname || Boolean(query);
  });

  if (!modules.length) {
    return null;
  }

  return (
    <section
      aria-label="Workspace modules"
      className="w-full"
    >
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
        {modules.map((item) => (
          <Link
            key={`${item.href}:${item.label}`}
            href={item.href}
            aria-label={item.label}
            className="group flex min-h-[148px] flex-col items-center justify-center gap-4 rounded-xl border border-[#e5ddd1] bg-white px-4 py-6 text-center shadow-[0_1px_2px_rgba(35,45,38,0.04)] transition-colors hover:border-[#315c4a] hover:bg-[#315c4a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#315c4a]"
          >
            <span className="grid h-12 w-12 place-items-center rounded-xl bg-[#edf3ee] text-[#315c4a] group-hover:bg-white/15 group-hover:text-white">
              <SvgIcon
                name={navigationIconKey(item)}
                className="h-6 w-6"
              />
            </span>
            <span className="text-sm font-bold leading-5 text-[#252c27] group-hover:text-white">
              {item.label}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
