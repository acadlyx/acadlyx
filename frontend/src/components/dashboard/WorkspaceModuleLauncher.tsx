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

function groupModules(items: DashboardNavigationItem[]) {
  const groups = new Map<string, DashboardNavigationItem[]>();

  for (const item of items) {
    const label = item.group?.trim() || "Workspace";
    const group = groups.get(label) || [];
    group.push(item);
    groups.set(label, group);
  }

  return Array.from(groups, ([label, modules]) => ({
    label,
    modules,
  }));
}

function ModuleArrow() {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
      className="h-4 w-4 shrink-0 transition-transform duration-150 group-hover:translate-x-0.5"
    >
      <path
        d="M4.5 10h10.75M10.5 5.25 15.25 10l-4.75 4.75"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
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
    // separate module tile. Query-based modules remain available as launchers.
    return destination !== pathname || Boolean(query);
  });

  if (!modules.length) {
    return null;
  }

  const groups = groupModules(modules);
  let sequence = 0;

  return (
    <section
      aria-label="Workspace modules"
      className="w-full border-t border-[#d9d1c5] pt-7"
    >
      <div className="mb-7 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-[#282820]">
            Modules
          </h2>
          <p className="mt-1 text-xs text-[#746b60]">
            Open a workspace area
          </p>
        </div>
        <p className="text-xs tabular-nums text-[#746b60]">
          {modules.length} {modules.length === 1 ? "module" : "modules"}
        </p>
      </div>

      <div className="space-y-8">
        {groups.map((group) => (
          <section
            key={group.label}
            aria-label={group.label}
            className="space-y-3"
          >
            <div className="flex items-center gap-3">
              <h3 className="shrink-0 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#6e665c]">
                {group.label}
              </h3>
              <div className="h-px flex-1 bg-[#e4ddd2]" />
              <span className="shrink-0 text-[11px] tabular-nums text-[#8b8175]">
                {String(group.modules.length).padStart(2, "0")}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {group.modules.map((item) => {
                sequence += 1;
                const index = String(sequence).padStart(2, "0");

                return (
                  <Link
                    key={`${item.href}:${item.label}`}
                    href={item.href}
                    aria-label={item.label}
                    className="group flex min-h-[76px] items-center gap-3 border-b border-[#e5ded3] px-2 py-4 text-left transition-colors duration-150 hover:border-[#315c4a] hover:bg-[#f8f6f0] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#315c4a]"
                  >
                    <span className="w-7 shrink-0 font-mono text-[10px] tabular-nums tracking-wide text-[#978d80] transition-colors group-hover:text-[#315c4a]">
                      {index}
                    </span>
                    <span className="grid h-8 w-8 shrink-0 place-items-center text-[#68756a] transition-colors group-hover:text-[#315c4a]">
                      <SvgIcon
                        name={navigationIconKey(item)}
                        className="h-[19px] w-[19px]"
                      />
                    </span>
                    <span className="min-w-0 flex-1 text-[14px] font-semibold leading-5 text-[#302e28] transition-colors group-hover:text-[#244638]">
                      {item.label}
                    </span>
                    <span className="text-[#9b9286] transition-colors group-hover:text-[#315c4a]">
                      <ModuleArrow />
                    </span>
                  </Link>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </section>
  );
}
