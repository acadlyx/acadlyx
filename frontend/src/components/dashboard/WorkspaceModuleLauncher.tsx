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

function flattenNavigation(items: DashboardNavigationItem[]): DashboardNavigationItem[] {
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
  return Array.from(groups, ([label, modules]) => ({ label, modules }));
}

export function WorkspaceModuleLauncher({ navigation }: { navigation: DashboardNavigationItem[] }) {
  const pathname = usePathname();
  const modules = flattenNavigation(navigation).filter((item) => {
    if (item.disabled || !item.href.startsWith("/")) return false;
    const [destination, query] = item.href.split("?");
    // The current workspace overview is the landing page itself, not a
    // separate module tile. Query-based modules remain available as launchers.
    return destination !== pathname || Boolean(query);
  });

  if (!modules.length) return null;

  const groups = groupModules(modules);
  return (
    <section aria-label="Workspace modules" className="w-full border-t border-[#d9d1c5] pt-7">
      <div className="mb-7 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-[#282820]">Modules</h2>
          <p className="mt-1 text-xs text-[#746b60]">Open a workspace area</p>
        </div>
        <p className="text-xs tabular-nums text-[#746b60]">
          {modules.length} {modules.length === 1 ? "module" : "modules"}
        </p>
      </div>

      <div className="space-y-8">
        {groups.map((group) => (
          <section key={group.label} aria-label={group.label} className="space-y-3">
            <div className="flex items-center gap-3">
              <h3 className="shrink-0 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#6e665c]">
                {group.label}
              </h3>
              <div className="h-px flex-1 bg-[#e4ddd2]" />
              <span className="shrink-0 text-[11px] tabular-nums text-[#8b8175]">
                {String(group.modules.length).padStart(2, "0")}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {group.modules.map((item) => (
                <Link key={`${item.href}:${item.label}`} href={item.href} aria-label={item.label}
                  className="group flex min-h-[76px] items-center gap-3 rounded-xl border border-[#e2dbd0] bg-white px-4 py-4 text-left transition-colors duration-150 hover:border-[#315c4a] hover:bg-[#f8f7f2] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#315c4a]">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[#f2f4ef] text-[#68756a] transition-colors group-hover:bg-[#eaf0e9] group-hover:text-[#315c4a]">
                    <SvgIcon name={navigationIconKey(item)} className="h-[19px] w-[19px]" />
                  </span>
                  <span className="min-w-0 flex-1 text-[14px] font-semibold leading-5 text-[#302e28] transition-colors group-hover:text-[#244638]">
                    {item.label}
                  </span>
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>
    </section>
  );
}
