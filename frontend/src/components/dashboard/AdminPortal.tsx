"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import {
  AuthRequiredError,
  AuthUser,
  getCachedCurrentUser,
} from "@/lib/auth";

import {
  AdminWorkspace,
  getAdminWorkspace,
} from "@/lib/adminApi";

import {
  getAdminNavigation,
} from "@/lib/adminNavigation";

import Link from "next/link";
import { SvgIcon } from "@/components/dashboard/UnifiedDashboardFrame";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { DashboardCard } from "@/components/dashboard/DashboardCard";
import { DashboardPageHeader } from "@/components/dashboard/DashboardPageHeader";
import { WorkspaceModuleLauncher } from "@/components/dashboard/WorkspaceModuleLauncher";
import { ErrorState, LoadingState } from "@/components/ui/AcadlyxDesignSystem";

const METRICS: [
  string,
  keyof AdminWorkspace["stats"],
  string,
][] = [
  ["People", "users", "users.read"],
  ["Students", "students", "students.read"],
  ["Departments", "departments", "departments.read"],
  ["Programs", "programs", "programs.read"],
  ["Courses", "courses", "courses.read"],
  ["Offerings", "offerings", "course-offerings.read"],
  ["Campuses", "campuses", "campuses.read"],
  ["Notices", "notices", "notices.read"],
];

export function AdminPortal() {
  const router =
    useRouter();

  const [user, setUser] =
    useState<AuthUser | null>(
      () =>
        getCachedCurrentUser(),
    );

  const [data, setData] =
    useState<AdminWorkspace | null>(
      null,
    );

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState("");

  const load =
    useCallback(
      async () => {
        setLoading(true);
        setError("");

        try {
          // DashboardShell already resolves and caches the authenticated user.
          // Do not issue a second /auth/me request just to render this page.
          const workspace = await getAdminWorkspace();
          setData(workspace);
        } catch (
          reason
        ) {
          if (
            reason instanceof
            AuthRequiredError
          ) {
            router.replace(
              "/login",
            );
            return;
          }

          setError(
            reason instanceof
              Error
              ? reason.message
              : "Unable to load the admin workspace.",
          );
        } finally {
          setLoading(false);
        }
      },
      [router],
    );

  useEffect(() => {
    void load();
  }, [load]);

  const navigation =
    useMemo(
      () =>
        getAdminNavigation(
          user,
        ).filter(
          (item) =>
            item.href !==
            "/admin",
        ),
      [user],
    );

  const metrics =
    METRICS.filter(
      ([, , permission]) =>
        user?.permissions.includes(
          permission,
        ),
    );

  return (
    <DashboardShell
      title="Institution Administration"
      subtitle="People, academic structure and institutional operations"
      allowedRoles={["INSTITUTION_ADMIN"]}
    >
      <div className="acadlyx-content-dashboard space-y-5 pb-10">
        <DashboardPageHeader
          title="Institution Administration"
          actions={
            <Link
              href="/imports"
              className="acadlyx-button acadlyx-button-primary"
            >
              <SvgIcon name="download" className="h-4 w-4" />
              Open data operations
            </Link>
          }
        />

        {error ? (
          <ErrorState
            title="Admin workspace could not load"
            description={error}
            action={
              <button
                type="button"
                onClick={() => void load()}
                className="acadlyx-button acadlyx-button-primary"
              >
                Retry
              </button>
            }
          />
        ) : null}

        {loading && !data ? (
          <LoadingState label="Loading institution administration" />
        ) : data ? (
          <>
            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Institution overview">
              {metrics.map(([label, key]) => (
                <DashboardCard key={key} title={label} className="acadlyx-metric-card">
                  <p className="acadlyx-metric-value">
                    {typeof data.stats[key] === "number" && Number.isFinite(data.stats[key])
                      ? data.stats[key].toLocaleString("en-IN")
                      : "N/A"}
                  </p>
                  <p className="acadlyx-metric-caption">
                    {typeof data.stats[key] === "number" && Number.isFinite(data.stats[key])
                      ? "Institution-scoped records"
                      : "Not reported"}
                  </p>
                </DashboardCard>
              ))}
            </section>

            <DashboardCard title="Import & export">
              <p className="max-w-2xl text-sm text-slate-600">
                Import or export institutional records from one dedicated data workspace.
              </p>
            </DashboardCard>

            <WorkspaceModuleLauncher navigation={navigation} />
          </>
        ) : null}
      </div>
    </DashboardShell>
  );
}
