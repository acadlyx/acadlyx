"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useState,
} from "react";

import { AnnouncementList } from "@/components/dashboard/AnnouncementList";
import { ClassSchedule } from "@/components/dashboard/ClassSchedule";
import { DashboardCard } from "@/components/dashboard/DashboardCard";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { DashboardPageHeader } from "@/components/dashboard/DashboardPageHeader";
import { ErrorState, LoadingState } from "@/components/ui/AcadlyxDesignSystem";
import { SectionHeader } from "@/components/dashboard/SectionHeader";

import { AttendanceOverviewList } from "@/components/faculty/AttendanceOverviewList";
import { PendingList } from "@/components/faculty/PendingList";
import { SmartInsightsList } from "@/components/faculty/SmartInsightsList";

import {
  AuthRequiredError,
  authedFetch,
  isAuthenticated,
  logout,
} from "@/lib/auth";

import {
  getMyFacultyDashboard,
} from "@/lib/facultyApi";

import {
  FacultyDashboardData,
} from "@/types/faculty";

type ViewState =
  | "loading"
  | "ready"
  | "error";

type ScopedStudent = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  profile?: { admissionNumber?: string | null } | null;
  currentEnrollment?: {
    rollNumber?: string | null;
    section?: { name: string } | null;
    program?: { name: string; code: string } | null;
  } | null;
};

export default function FacultyDashboardPage() {
  const router = useRouter();

  const [state, setState] =
    useState<ViewState>("loading");

  const [data, setData] =
    useState<FacultyDashboardData | null>(
      null,
    );

  const [errorMessage, setErrorMessage] =
    useState("");

  const [students, setStudents] = useState<ScopedStudent[]>([]);

  const load = useCallback(async () => {
    if (!isAuthenticated()) {
      router.replace("/login");
      return;
    }

    setState("loading");
    setErrorMessage("");

    try {
      const [dashboard, studentResponse] = await Promise.all([
        getMyFacultyDashboard(),
        authedFetch<{ success: boolean; data: ScopedStudent[] }>(
          "/students?page=1&pageSize=12",
        ),
      ]);

      setData(dashboard);
      setStudents(studentResponse.data ?? []);
      setState("ready");
    } catch (err) {
      if (err instanceof AuthRequiredError) {
        router.replace("/login");
        return;
      }

      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Unable to load your faculty dashboard.",
      );

      setState("error");
    }
  }, [router]);

  useEffect(() => {
    void load();
  }, [load]);

  if (state === "loading") {
    return <LoadingState label="Loading faculty workspace" />;
  }

  if (state === "error" || !data) {
    return (
      <ErrorState
        title="Couldn’t load the faculty workspace"
        description={errorMessage || "An unexpected error occurred while loading the faculty workspace."}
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
    );
  }

  const {
    faculty,
    todaysClassCount,
    todaysClasses,
    attendanceOverview,
    pending,
    smartInsights,
  } = data;

  return (
    <DashboardShell
      title="Faculty Workspace"
      subtitle="Teaching, attendance and learner progress"
      allowedRoles={["FACULTY"]}
    >
      <div className="w-full pb-10">
        <div className="acadlyx-content-dashboard space-y-6 py-6">
          <DashboardPageHeader
            title="Faculty Dashboard"
            actions={
              <span className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-600">
                {todaysClassCount} class{todaysClassCount !== 1 ? "es" : ""} today
              </span>
            }
          />

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            <DashboardCard title="Today&apos;s Classes">
              <ClassSchedule
                classes={todaysClasses.map(
                  (item) => ({
                    time: item.time,
                    courseCode:
                      item.courseCode,
                    courseName:
                      item.courseName,
                    location: `Section ${item.sectionName}`,
                  }),
                )}
              />
            </DashboardCard>

            <DashboardCard
              title="Attendance"
              className="md:col-span-2 lg:col-span-1"
            >
              <AttendanceOverviewList
                items={attendanceOverview}
              />
            </DashboardCard>

            <DashboardCard title="Pending">
              <PendingList pending={pending} />
            </DashboardCard>

            <DashboardCard
              title="Smart Insights"
              className="md:col-span-2 lg:col-span-3"
            >
              <SmartInsightsList
                insights={smartInsights}
              />
            </DashboardCard>
          </div>

          <section id="students" className="mt-8">
            <SectionHeader
              title="My Students"
              subtitle="Students connected to your active teaching assignments"
            />
            <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {students.map((student) => (
                <Link
                  key={student.id}
                  href={`/students/${encodeURIComponent(student.id)}`}
                  className="rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-slate-300 hover:shadow-sm"
                >
                  <p className="font-bold text-slate-900">
                    {student.firstName} {student.lastName}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {student.profile?.admissionNumber || student.email}
                    {student.currentEnrollment?.rollNumber
                      ? ` · Roll ${student.currentEnrollment.rollNumber}`
                      : ""}
                  </p>
                  <span className="mt-3 inline-flex text-xs font-bold text-blue-700">
                    View Full Profile →
                  </span>
                </Link>
              ))}
              {!students.length ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-5 text-sm text-slate-500 md:col-span-2 xl:col-span-3">
                  No students are currently connected to your active teaching assignments.
                </div>
              ) : null}
            </div>
          </section>

          <div className="mt-8">
            <SectionHeader
              title="My Classes"
              subtitle="Your assigned course offerings"
            />

            {data.assignedCourseOfferings.length ===
            0 ? (
              <DashboardCard>
                <div className="py-6 text-center">
                  <p className="text-sm font-medium text-slate-700">
                    No classes assigned
                  </p>

                  <p className="mt-1 text-xs text-slate-400">
                    Your institution administrator or HOD needs to assign you to a course offering.
                  </p>
                </div>
              </DashboardCard>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {data.assignedCourseOfferings.map(
                  (offering) => (
                    <DashboardCard
                      key={offering.id}
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                            {offering.course.code}
                          </p>

                          <h2 className="mt-1 truncate text-base font-semibold text-slate-900">
                            {offering.course.name}
                          </h2>

                          <div className="mt-2 space-y-1 text-xs text-slate-500">
                            <p>
                              Section{" "}
                              {
                                offering
                                  .section
                                  .name
                              }{" "}
                              · Semester{" "}
                              {
                                offering
                                  .semester
                                  .number
                              }
                            </p>

                            <p>
                              {
                                offering
                                  .semester
                                  .program
                                  .code
                              }{" "}
                              ·{" "}
                              {
                                offering
                                  .semester
                                  .academicYear
                                  .name
                              }
                            </p>
                          </div>
                        </div>

                        <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                          {offering.semester
                            .academicYear
                            .isCurrent
                            ? "Current"
                            : "Assigned"}
                        </span>
                      </div>

                      <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-3">
                        <Link
                          href={`/faculty/attendance/${offering.id}`}
                          className="rounded-lg border border-slate-200 px-2 py-2 text-center text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                        >
                          Attendance
                        </Link>

                        <Link
                          href={`/faculty/marks/${offering.id}`}
                          className="rounded-lg border border-slate-200 px-2 py-2 text-center text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                        >
                          Marks
                        </Link>

                        <Link
                          href={`/faculty/assignments?courseOfferingId=${offering.id}`}
                          className="rounded-lg border border-slate-200 px-2 py-2 text-center text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                        >
                          Assignments
                        </Link>
                      </div>
                    </DashboardCard>
                  ),
                )}
              </div>
            )}
          </div>

          <div className="mt-8">
            <SectionHeader
              title="At-Risk Students"
              subtitle="Below 75% attendance across your sections"
            />

            <DashboardCard>
              <AnnouncementList
                items={smartInsights.studentsBelowAttendanceThreshold.students.map(
                  (student) => ({
                    id: student.studentId,
                    title: student.name,
                    meta: `${student.percentage}% attendance`,
                  }),
                )}
                emptyLabel="No students below the attendance threshold."
              />
            </DashboardCard>
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}
