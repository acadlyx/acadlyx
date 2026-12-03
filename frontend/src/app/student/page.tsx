"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { ClassSchedule } from "@/components/dashboard/ClassSchedule";
import { DashboardCard } from "@/components/dashboard/DashboardCard";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { ErrorState, LoadingState } from "@/components/ui/AcadlyxDesignSystem";
import { AuthRequiredError, isAuthenticated } from "@/lib/auth";
import { getMyDashboard } from "@/lib/studentApi";
import type { StudentDashboardData } from "@/types/dashboard";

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

  async function load() {
    setLoading(true);
    setError("");

    try {
      if (!isAuthenticated()) {
        router.replace("/login");
        return;
      }

      setData(await getMyDashboard());
    } catch (err) {
      if (err instanceof AuthRequiredError) {
        router.replace("/login");
        return;
      }

      setError(err instanceof Error ? err.message : "Unable to load your workspace.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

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
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[#315c4a]">{greeting()}, {student.firstName}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
            Wishing you a good day.
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            {[program?.name, sectionLabel, student.rollNumber ? `Roll no. ${student.rollNumber}` : null]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <Link href="/student/profile" className="acadlyx-button acadlyx-button-secondary">
          My profile
        </Link>
      </header>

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
