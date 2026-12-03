"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { ClassSchedule } from "@/components/dashboard/ClassSchedule";
import { DashboardPageHeader } from "@/components/dashboard/DashboardPageHeader";
import { DashboardCard } from "@/components/dashboard/DashboardCard";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { ErrorState, LoadingState } from "@/components/ui/AcadlyxDesignSystem";
import {
  AuthRequiredError,
  getCurrentUser,
  isAuthenticated,
  restoreCachedCurrentUser,
  STUDENT_DASHBOARD_CACHE_KEY,
} from "@/lib/auth";
import { getMyDashboard } from "@/lib/studentApi";
import type { StudentDashboardData } from "@/types/dashboard";

const STUDENT_DAY_CACHE_VERSION = 1;
const STUDENT_DAY_CACHE_TTL_MS = 12 * 60 * 60 * 1000;

type StudentDaySnapshot = {
  version: typeof STUDENT_DAY_CACHE_VERSION;
  userId: string;
  dateKey: string;
  fetchedAt: number;
  data: StudentDashboardData;
};

function localDateKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function isStudentDashboardData(value: unknown): value is StudentDashboardData {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<StudentDashboardData>;
  return Boolean(
    candidate.student &&
    typeof candidate.student.firstName === "string" &&
    typeof candidate.student.lastName === "string" &&
    Array.isArray(candidate.todaysClasses) &&
    Array.isArray(candidate.assignments) &&
    Array.isArray(candidate.announcements) &&
    typeof candidate.attendancePercentage === "number"
  );
}

function readStudentDaySnapshot(userId: string): StudentDashboardData | null {
  try {
    const raw = window.sessionStorage.getItem(STUDENT_DASHBOARD_CACHE_KEY);
    if (!raw) return null;

    const snapshot = JSON.parse(raw) as Partial<StudentDaySnapshot>;
    const isFreshEnough =
      typeof snapshot.fetchedAt === "number" &&
      Date.now() - snapshot.fetchedAt <= STUDENT_DAY_CACHE_TTL_MS;

    if (
      snapshot.version !== STUDENT_DAY_CACHE_VERSION ||
      snapshot.userId !== userId ||
      snapshot.dateKey !== localDateKey() ||
      !isFreshEnough ||
      !isStudentDashboardData(snapshot.data)
    ) {
      window.sessionStorage.removeItem(STUDENT_DASHBOARD_CACHE_KEY);
      return null;
    }

    return snapshot.data;
  } catch {
    try {
      window.sessionStorage.removeItem(STUDENT_DASHBOARD_CACHE_KEY);
    } catch {
      // Ignore unavailable session storage.
    }
    return null;
  }
}

function persistStudentDaySnapshot(userId: string, data: StudentDashboardData): void {
  try {
    const snapshot: StudentDaySnapshot = {
      version: STUDENT_DAY_CACHE_VERSION,
      userId,
      dateKey: localDateKey(),
      fetchedAt: Date.now(),
      data,
    };
    window.sessionStorage.setItem(STUDENT_DASHBOARD_CACHE_KEY, JSON.stringify(snapshot));
  } catch {
    // Dashboard data caching is an enhancement; the live API remains authoritative.
  }
}

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export default function StudentDashboardPage() {
  const router = useRouter();
  const [data, setData] = useState<StudentDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async (options: { background?: boolean; isActive?: () => boolean } = {}) => {
    const background = options.background ?? false;
    const isActive = options.isActive ?? (() => true);

    if (!isAuthenticated()) {
      router.replace("/login");
      return;
    }

    if (!background) setLoading(true);
    setError("");

    try {
      const [currentUser, dashboard] = await Promise.all([
        getCurrentUser(),
        getMyDashboard(),
      ]);

      if (!isActive()) return;
      setData(dashboard);
      persistStudentDaySnapshot(currentUser.id, dashboard);
    } catch (err) {
      if (!isActive()) return;
      if (err instanceof AuthRequiredError) {
        router.replace("/login");
        return;
      }

      // When a same-day snapshot is visible, keep it on screen if the
      // background refresh fails. A cold load still reports the real error.
      if (!background) {
        setError(err instanceof Error ? err.message : "Unable to load your workspace.");
      }
    } finally {
      if (isActive()) setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    let active = true;
    const cachedUser = restoreCachedCurrentUser();
    const cachedData = cachedUser ? readStudentDaySnapshot(cachedUser.id) : null;

    if (cachedData) {
      setData(cachedData);
      setLoading(false);
    }

    void load({
      background: Boolean(cachedData),
      isActive: () => active,
    });

    return () => {
      active = false;
    };
  }, [load]);

  return (
    <DashboardShell
      title="Student workspace"
      subtitle="Your day at a glance"
      allowedRoles={["STUDENT"]}
      moduleLauncherPosition="after-content"
    >
      {loading && !data ? (
        <LoadingState label="Loading your day" />
      ) : error && !data ? (
        <ErrorState
          title="Your workspace could not load"
          description={error}
          action={
            <button
              type="button"
              onClick={() => void load()}
              className="acadlyx-button acadlyx-button-primary"
            >
              Try again
            </button>
          }
        />
      ) : data ? (
        <StudentDayOverview data={data} />
      ) : null}
    </DashboardShell>
  );
}

function StudentDayOverview({ data }: { data: StudentDashboardData }) {
  const { student, program, section, todaysClasses, assignments, announcements, attendancePercentage } = data;
  const assignmentsToFinish = assignments
    .filter((assignment) => assignment.status !== "submitted")
    .slice(0, 4);
  const latestAnnouncements = announcements.slice(0, 3);
  const sectionLabel = section
    ? `${section.name} · Semester ${section.semester.number}`
    : null;

  return (
    <div className="acadlyx-content-dashboard space-y-6">
      <div className="space-y-3">
        <DashboardPageHeader
          title={`${greeting()}, ${student.firstName}. Wishing you a good day.`}
          actions={
            <Link href="/student/profile" className="acadlyx-button acadlyx-button-secondary">
              My profile
            </Link>
          }
        />
        <p className="text-sm text-slate-600">
          {[program?.name, sectionLabel, student.rollNumber ? `Roll no. ${student.rollNumber}` : null]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>

      <section aria-label="Today's summary" className="grid gap-3 sm:grid-cols-3">
        <SummaryMetric
          label="Attendance"
          value={`${Math.round(attendancePercentage)}%`}
          detail="Overall attendance"
          href="/student/attendance"
        />
        <SummaryMetric
          label="Today's classes"
          value={String(todaysClasses.length)}
          detail="Classes on your timetable"
          href="/student/timetable"
        />
        <SummaryMetric
          label="Assignments to finish"
          value={String(assignments.filter((assignment) => assignment.status !== "submitted").length)}
          detail="Pending or overdue"
          href="/student/assignments"
        />
      </section>

      <div className="grid gap-5 xl:grid-cols-2">
        <DashboardCard
          title="Today's classes"
          action={
            <Link href="/student/timetable" className="text-xs font-semibold text-[#315c4a] hover:text-[#244638]">
              View timetable
            </Link>
          }
        >
          <ClassSchedule classes={todaysClasses} />
        </DashboardCard>

        <DashboardCard
          title="Assignments to finish"
          action={
            <Link href="/student/assignments" className="text-xs font-semibold text-[#315c4a] hover:text-[#244638]">
              View all
            </Link>
          }
        >
          {assignmentsToFinish.length ? (
            <ul className="divide-y divide-slate-100">
              {assignmentsToFinish.map((assignment) => (
                <li key={assignment.id} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">{assignment.title}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      {assignment.courseCode} · Due {assignment.dueLabel}
                    </p>
                  </div>
                  <span className={`shrink-0 rounded-md px-2 py-1 text-[10px] font-bold uppercase ${assignment.status === "overdue" ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-800"}`}>
                    {assignment.status === "overdue" ? "Overdue" : "Pending"}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">You are all caught up.</p>
          )}
        </DashboardCard>
      </div>

      {latestAnnouncements.length ? (
        <DashboardCard title="Latest updates" action={
          <Link href="/student/notices" className="text-xs font-semibold text-[#315c4a] hover:text-[#244638]">
            All notices
          </Link>
        }>
          <ul className="divide-y divide-slate-100">
            {latestAnnouncements.map((announcement) => (
              <li key={announcement.id} className="py-2.5 first:pt-0 last:pb-0">
                <p className="text-sm font-semibold text-slate-900">{announcement.title}</p>
                <p className="mt-1 text-xs text-slate-500">{announcement.postedLabel}</p>
              </li>
            ))}
          </ul>
        </DashboardCard>
      ) : null}
    </div>
  );
}

function SummaryMetric({
  label,
  value,
  detail,
  href,
}: {
  label: string;
  value: string;
  detail: string;
  href: string;
}) {
  return (
    <Link
      href={href}
      className="rounded-xl border border-slate-200 bg-white px-5 py-4 transition-colors hover:border-[#315c4a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#315c4a]"
    >
      <p className="text-xs font-semibold text-slate-500">{label}</p>
      <p className="mt-2 text-3xl font-semibold tabular-nums tracking-tight text-slate-950">{value}</p>
      <p className="mt-1 text-xs text-slate-500">{detail}</p>
    </Link>
  );
}
