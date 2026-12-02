"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { DashboardPageHeader } from "@/components/dashboard/DashboardPageHeader";
import { DashboardCard } from "@/components/dashboard/DashboardCard";
import { ErrorState, LoadingState } from "@/components/ui/AcadlyxDesignSystem";
import { AuthRequiredError, isAuthenticated } from "@/lib/auth";
import { getMyAttendance, getMyAttendanceHistory } from "@/lib/academicsApi";
import {
  AttendanceSummaryData,
  StudentAttendanceHistoryData,
  StudentAttendanceHistoryItem,
  StudentAttendanceStatus,
} from "@/types/academics";

type AttendanceView = "calendar" | "week" | "records" | "subjects";
type DatePreset = "all" | "30days" | "month" | "custom";
type GroupBy = "date" | "subject";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function dateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function sessionDateKey(value: string): string {
  return value.slice(0, 10);
}

function prettyDate(value: string): string {
  const date = new Date(`${sessionDateKey(value)}T00:00:00`);
  if (Number.isNaN(date.getTime())) return "N/A";
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function statusLabel(status: StudentAttendanceStatus): string {
  switch (status) {
    case "PRESENT": return "Present";
    case "ABSENT": return "Absent";
    case "LATE": return "Late";
    case "SUSPENDED": return "Class suspended";
    default: return "Not recorded";
  }
}

function statusClass(status: StudentAttendanceStatus): string {
  switch (status) {
    case "PRESENT": return "border-emerald-200 bg-emerald-100 text-emerald-800";
    case "ABSENT": return "border-red-200 bg-red-100 text-red-800";
    case "LATE": return "border-amber-200 bg-amber-100 text-amber-800";
    case "SUSPENDED": return "border-slate-300 bg-slate-200 text-slate-700";
    default: return "border-slate-200 bg-white text-slate-500";
  }
}

function StatusPill({ status }: { status: StudentAttendanceStatus }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-semibold ${statusClass(status)}`}>
      <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${status === "PRESENT" ? "bg-emerald-600" : status === "ABSENT" ? "bg-red-600" : status === "LATE" ? "bg-amber-600" : "bg-slate-500"}`} />
      {statusLabel(status)}
    </span>
  );
}

function StatTile({
  label,
  value,
  detail,
  tone = "neutral",
}: {
  label: string;
  value: string | number;
  detail: string;
  tone?: "green" | "red" | "amber" | "grey" | "neutral";
}) {
  const tones = {
    green: "text-emerald-700",
    red: "text-red-700",
    amber: "text-amber-700",
    grey: "text-slate-700",
    neutral: "text-slate-900",
  };
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className={`mt-2 text-2xl font-semibold tracking-tight ${tones[tone]}`}>{value}</p>
      <p className="mt-1 text-xs text-slate-500">{detail}</p>
    </div>
  );
}

export default function StudentAttendancePage() {
  const router = useRouter();
  const [summary, setSummary] = useState<AttendanceSummaryData | null>(null);
  const [history, setHistory] = useState<StudentAttendanceHistoryData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [view, setView] = useState<AttendanceView>("calendar");
  const [datePreset, setDatePreset] = useState<DatePreset>("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [groupBy, setGroupBy] = useState<GroupBy>("date");
  const [monthCursor, setMonthCursor] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [weekCursor, setWeekCursor] = useState(() => new Date());

  async function load() {
    setLoading(true);
    setError("");
    try {
      if (!isAuthenticated()) {
        router.replace("/login");
        return;
      }
      const [summaryResult, historyResult] = await Promise.all([
        getMyAttendance(),
        getMyAttendanceHistory(),
      ]);
      setSummary(summaryResult);
      setHistory(historyResult);
    } catch (err) {
      if (err instanceof AuthRequiredError) {
        router.replace("/login");
        return;
      }
      setError(err instanceof Error ? err.message : "Unable to load attendance.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // The student identity comes from the authenticated session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const items = history?.items ?? [];

  const subjects = useMemo(() => {
    const map = new Map<string, { id: string; code: string; name: string }>();
    for (const item of items) {
      if (!map.has(item.courseOfferingId)) {
        map.set(item.courseOfferingId, {
          id: item.courseOfferingId,
          code: item.courseCode,
          name: item.courseName,
        });
      }
    }
    for (const subject of summary?.subjects ?? []) {
      if (!map.has(subject.courseOfferingId)) {
        map.set(subject.courseOfferingId, {
          id: subject.courseOfferingId,
          code: subject.courseCode,
          name: subject.courseName,
        });
      }
    }
    return [...map.values()].sort((a, b) => a.code.localeCompare(b.code));
  }, [items, summary]);

  const filteredItems = useMemo(() => {
    const now = new Date();
    let minDate = "";
    let maxDate = "";

    if (datePreset === "30days") {
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29);
      minDate = dateKey(start);
      maxDate = dateKey(now);
    } else if (datePreset === "month") {
      minDate = dateKey(new Date(now.getFullYear(), now.getMonth(), 1));
      maxDate = dateKey(now);
    } else if (datePreset === "custom") {
      minDate = dateFrom;
      maxDate = dateTo;
    }

    return items.filter((item) => {
      const key = sessionDateKey(item.sessionDate);
      if (subjectFilter !== "all" && item.courseOfferingId !== subjectFilter) return false;
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (minDate && key < minDate) return false;
      if (maxDate && key > maxDate) return false;
      return true;
    }).sort((a, b) => sessionDateKey(b.sessionDate).localeCompare(sessionDateKey(a.sessionDate)));
  }, [items, datePreset, dateFrom, dateTo, subjectFilter, statusFilter]);

  const counts = useMemo(() => {
    const result = { present: 0, absent: 0, late: 0, suspended: 0, unmarked: 0 };
    for (const item of filteredItems) {
      if (item.status === "PRESENT") result.present += 1;
      else if (item.status === "ABSENT") result.absent += 1;
      else if (item.status === "LATE") result.late += 1;
      else if (item.status === "SUSPENDED") result.suspended += 1;
      else result.unmarked += 1;
    }
    return result;
  }, [filteredItems]);

  const recordedCount = counts.present + counts.absent + counts.late;
  const filteredPercentage = recordedCount > 0
    ? Math.round((counts.present / recordedCount) * 100)
    : 0;

  const calendarDates = useMemo(() => {
    const firstDay = new Date(monthCursor.getFullYear(), monthCursor.getMonth(), 1);
    const gridStart = new Date(firstDay.getFullYear(), firstDay.getMonth(), 1 - firstDay.getDay());
    return Array.from({ length: 42 }, (_, index) =>
      new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + index)
    );
  }, [monthCursor]);

  const weekDates = useMemo(() => {
    const start = new Date(weekCursor.getFullYear(), weekCursor.getMonth(), weekCursor.getDate() - weekCursor.getDay());
    return Array.from({ length: 7 }, (_, index) =>
      new Date(start.getFullYear(), start.getMonth(), start.getDate() + index)
    );
  }, [weekCursor]);

  const weekRecords = useMemo(() => {
    const map = new Map<string, StudentAttendanceHistoryItem>();
    for (const item of filteredItems) {
      map.set(`${item.courseOfferingId}|${sessionDateKey(item.sessionDate)}`, item);
    }
    return map;
  }, [filteredItems]);

  const weekLabel = weekDates.length
    ? `${weekDates[0].toLocaleDateString("en-IN", { day: "2-digit", month: "short" })} – ${weekDates[6].toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}`
    : "";

  const recordsByDate = useMemo(() => {
    const map = new Map<string, StudentAttendanceHistoryItem[]>();
    for (const item of filteredItems) {
      const key = sessionDateKey(item.sessionDate);
      const existing = map.get(key) ?? [];
      existing.push(item);
      map.set(key, existing);
    }
    return map;
  }, [filteredItems]);

  const subjectSummaries = useMemo(() => {
    return subjects.map((subject) => {
      const rows = filteredItems.filter((item) => item.courseOfferingId === subject.id);
      const present = rows.filter((item) => item.status === "PRESENT").length;
      const absent = rows.filter((item) => item.status === "ABSENT").length;
      const late = rows.filter((item) => item.status === "LATE").length;
      const suspended = rows.filter((item) => item.status === "SUSPENDED").length;
      const marked = present + absent + late;
      return {
        ...subject,
        total: rows.length,
        present,
        absent,
        late,
        suspended,
        percentage: marked ? Math.round((present / marked) * 100) : 0,
      };
    }).filter((subject) => subject.total > 0);
  }, [subjects, filteredItems]);

  const groupedRecords = useMemo(() => {
    const grouped = new Map<string, StudentAttendanceHistoryItem[]>();
    for (const item of filteredItems) {
      const key = groupBy === "date" ? sessionDateKey(item.sessionDate) : item.courseOfferingId;
      const rows = grouped.get(key) ?? [];
      rows.push(item);
      grouped.set(key, rows);
    }
    return [...grouped.entries()].sort((a, b) => {
      if (groupBy === "date") return b[0].localeCompare(a[0]);
      const first = subjects.find((item) => item.id === a[0])?.code ?? "";
      const second = subjects.find((item) => item.id === b[0])?.code ?? "";
      return first.localeCompare(second);
    });
  }, [filteredItems, groupBy, subjects]);

  function exportCsv() {
    const rows = [
      ["Date", "Subject code", "Subject", "Status", "Suspension reason"],
      ...filteredItems.map((item) => [
        sessionDateKey(item.sessionDate),
        item.courseCode,
        item.courseName,
        statusLabel(item.status),
        item.suspensionReason ?? "",
      ]),
    ];
    const csv = rows.map((row) =>
      row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(",")
    ).join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "acadlyx-attendance-history.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  function changeMonth(offset: number) {
    setDatePreset("all");
    setMonthCursor((current) =>
      new Date(current.getFullYear(), current.getMonth() + offset, 1)
    );
  }

  const monthLabel = monthCursor.toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });

  return (
    <DashboardShell
      title="Attendance"
      subtitle="Your class-by-class attendance record"
      allowedRoles={["STUDENT"]}
    >
      <div className="acadlyx-content-standard acadlyx-attendance-workspace space-y-5">
        <DashboardPageHeader
          title="Attendance"
          breadcrumbs={[
            { label: "Student dashboard", href: "/student" },
            { label: "Attendance" },
          ]}
          actions={
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={exportCsv} disabled={!filteredItems.length} className="acadlyx-button acadlyx-button-secondary print:hidden">
                Export CSV
              </button>
              <button type="button" onClick={() => window.print()} className="acadlyx-button acadlyx-button-secondary print:hidden">
                Print
              </button>
            </div>
          }
        />

        {loading ? <LoadingState label="Loading attendance history" /> : null}
        {!loading && error ? (
          <ErrorState
            title="Attendance could not be loaded"
            description={error}
            action={
              <button type="button" onClick={() => void load()} className="acadlyx-button acadlyx-button-primary">
                Try again
              </button>
            }
          />
        ) : null}

        {!loading && !error && summary && history ? (
          <>
            <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
              <StatTile
                label="Attendance rate"
                value={`${filteredPercentage}%`}
                detail={`${counts.present} present of ${recordedCount} marked · All-time ${summary.overallPercentage}%`}
                tone="green"
              />
              <StatTile label="Present" value={counts.present} detail="Green · Attended" tone="green" />
              <StatTile label="Absent" value={counts.absent} detail="Red · Missed class" tone="red" />
              <StatTile label="Late" value={counts.late} detail="Amber · Arrived late" tone="amber" />
              <StatTile label="Class suspended" value={counts.suspended} detail="Grey · Not counted as absent" tone="grey" />
            </section>

            <DashboardCard className="attendance-controls p-4 sm:p-5">
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">Attendance views</h2>
                    <p className="mt-1 text-xs text-slate-500">Switch between the month calendar, weekly timetable, dated records and subject performance.</p>
                  </div>
                  <div className="flex flex-wrap gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1" aria-label="Attendance view">
                    {([
                      ["calendar", "Month"],
                      ["week", "Week timetable"],
                      ["records", "Records"],
                      ["subjects", "Subjects"],
                    ] as const).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        aria-pressed={view === key}
                        onClick={() => setView(key)}
                        className={`rounded-md px-3 py-2 text-xs font-semibold transition ${view === key ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <label className="text-xs font-medium text-slate-600">
                    Show by subject
                    <select value={subjectFilter} onChange={(event) => setSubjectFilter(event.target.value)} className="mt-1 w-full">
                      <option value="all">All subjects</option>
                      {subjects.map((subject) => (
                        <option key={subject.id} value={subject.id}>{subject.code}: {subject.name}</option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs font-medium text-slate-600">
                    Show by date
                    <select value={datePreset} onChange={(event) => setDatePreset(event.target.value as DatePreset)} className="mt-1 w-full">
                      <option value="all">All available dates</option>
                      <option value="30days">Last 30 days</option>
                      <option value="month">This month</option>
                      <option value="custom">Custom date range</option>
                    </select>
                  </label>
                  <label className="text-xs font-medium text-slate-600">
                    Attendance status
                    <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="mt-1 w-full">
                      <option value="all">All statuses</option>
                      <option value="PRESENT">Present</option>
                      <option value="ABSENT">Absent</option>
                      <option value="LATE">Late</option>
                      <option value="SUSPENDED">Class suspended</option>
                    </select>
                  </label>
                  <div className="flex items-end">
                    <button
                      type="button"
                      onClick={() => {
                        setSubjectFilter("all");
                        setDatePreset("all");
                        setDateFrom("");
                        setDateTo("");
                        setStatusFilter("all");
                      }}
                      className="acadlyx-button acadlyx-button-secondary w-full"
                    >
                      Clear filters
                    </button>
                  </div>
                </div>

                {datePreset === "custom" ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="text-xs font-medium text-slate-600">
                      From date
                      <input type="date" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} className="mt-1 w-full" />
                    </label>
                    <label className="text-xs font-medium text-slate-600">
                      To date
                      <input type="date" value={dateTo} min={dateFrom || undefined} onChange={(event) => setDateTo(event.target.value)} className="mt-1 w-full" />
                    </label>
                  </div>
                ) : null}

                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
                  <span className="font-semibold text-slate-700">Legend</span>
                  <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />Present</span>
                  <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-red-600" />Absent</span>
                  <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-amber-500" />Late</span>
                  <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-slate-500" />Class suspended</span>
                </div>
              </div>
            </DashboardCard>

            {history.truncated ? (
              <p className="text-xs text-slate-500">Showing the latest {history.items.length} attendance sessions. Use the date filters to narrow your view.</p>
            ) : null}

            {view === "calendar" ? (
              <DashboardCard className="p-3 sm:p-5">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900">{monthLabel}</h2>
                    <p className="mt-1 text-xs text-slate-500">{filteredItems.length} sessions match your filters</p>
                  </div>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => changeMonth(-1)} className="acadlyx-button acadlyx-button-secondary px-3" aria-label="Previous month">‹</button>
                    <button type="button" onClick={() => { setDatePreset("all"); setMonthCursor(new Date(new Date().getFullYear(), new Date().getMonth(), 1)); }} className="acadlyx-button acadlyx-button-secondary">Today</button>
                    <button type="button" onClick={() => changeMonth(1)} className="acadlyx-button acadlyx-button-secondary px-3" aria-label="Next month">›</button>
                  </div>
                </div>

                <div className="grid grid-cols-7 border-l border-t border-slate-200">
                  {WEEKDAYS.map((day) => (
                    <div key={day} className="border-b border-r border-slate-200 bg-slate-50 px-1 py-2 text-center text-[11px] font-semibold text-slate-500 sm:px-2">{day}</div>
                  ))}
                  {calendarDates.map((date) => {
                    const key = dateKey(date);
                    const dayItems = recordsByDate.get(key) ?? [];
                    const inMonth = date.getMonth() === monthCursor.getMonth();
                    const isToday = key === dateKey(new Date());
                    return (
                      <div key={key} className={`min-h-[106px] border-b border-r border-slate-200 p-1.5 sm:min-h-[132px] sm:p-2 ${inMonth ? "bg-white" : "bg-slate-50/70"}`}>
                        <span className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs font-semibold ${isToday ? "bg-[#315c4a] text-white" : inMonth ? "text-slate-700" : "text-slate-300"}`}>{date.getDate()}</span>
                        <div className="mt-1 space-y-1">
                          {dayItems.slice(0, 3).map((item) => (
                            <div key={item.id} title={`${item.courseCode} · ${statusLabel(item.status)}${item.suspensionReason ? ` · ${item.suspensionReason}` : ""}`} className={`truncate rounded px-1 py-1 text-[9px] font-semibold sm:text-[10px] ${statusClass(item.status)}`}>
                              <span className="hidden sm:inline">{item.courseCode} · </span>{item.status === "PRESENT" ? "P" : item.status === "ABSENT" ? "A" : item.status === "LATE" ? "L" : item.status === "SUSPENDED" ? "Susp." : "N/A"}
                            </div>
                          ))}
                          {dayItems.length > 3 ? <p className="px-1 text-[9px] text-slate-500">+{dayItems.length - 3} more</p> : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
                {filteredItems.length === 0 ? (
                  <p className="py-8 text-center text-sm text-slate-500">No attendance sessions match these filters for the selected period.</p>
                ) : null}
              </DashboardCard>
            ) : null}

            {view === "week" ? (
              <DashboardCard className="p-3 sm:p-5">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900">Weekly timetable</h2>
                    <p className="mt-1 text-xs text-slate-500">{weekLabel} · Rows are subjects, columns are class dates.</p>
                  </div>
                  <div className="flex gap-2 print:hidden">
                    <button type="button" onClick={() => { setDatePreset("all"); setWeekCursor((current) => new Date(current.getFullYear(), current.getMonth(), current.getDate() - 7)); }} className="acadlyx-button acadlyx-button-secondary px-3" aria-label="Previous week">‹</button>
                    <button type="button" onClick={() => { setDatePreset("all"); setWeekCursor(new Date()); }} className="acadlyx-button acadlyx-button-secondary">This week</button>
                    <button type="button" onClick={() => { setDatePreset("all"); setWeekCursor((current) => new Date(current.getFullYear(), current.getMonth(), current.getDate() + 7)); }} className="acadlyx-button acadlyx-button-secondary px-3" aria-label="Next week">›</button>
                  </div>
                </div>
                {subjectSummaries.length ? (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[780px]">
                      <thead>
                        <tr>
                          <th className="min-w-[190px] px-3 py-3">Subject</th>
                          {weekDates.map((date) => (
                            <th key={dateKey(date)} className="px-2 py-3 text-center">
                              <span className="block">{WEEKDAYS[date.getDay()]}</span>
                              <span className="mt-1 block text-[10px] font-normal">{date.toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}</span>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {subjectSummaries.map((subject) => (
                          <tr key={subject.id}>
                            <th className="px-3 py-3 text-left">
                              <span className="block text-xs font-semibold text-slate-800">{subject.code}</span>
                              <span className="mt-1 block text-[11px] font-normal text-slate-500">{subject.name}</span>
                            </th>
                            {weekDates.map((date) => {
                              const item = weekRecords.get(`${subject.id}|${dateKey(date)}`);
                              return (
                                <td key={dateKey(date)} className="px-2 py-3 text-center">
                                  {item ? (
                                    <div className="flex justify-center">
                                      <StatusPill status={item.status} />
                                    </div>
                                  ) : (
                                    <span className="text-xs text-slate-300" aria-label="No submitted class record">: </span>
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="py-8 text-center text-sm text-slate-500">No subject records match the current filters.</p>
                )}
              </DashboardCard>
            ) : null}

            {view === "records" ? (
              <DashboardCard className="p-3 sm:p-5">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900">Attendance records</h2>
                    <p className="mt-1 text-xs text-slate-500">Detailed class records, grouped for easy review.</p>
                  </div>
                  <div className="flex gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1" aria-label="Group records by">
                    <button type="button" aria-pressed={groupBy === "date"} onClick={() => setGroupBy("date")} className={`rounded-md px-3 py-2 text-xs font-semibold ${groupBy === "date" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`}>Date</button>
                    <button type="button" aria-pressed={groupBy === "subject"} onClick={() => setGroupBy("subject")} className={`rounded-md px-3 py-2 text-xs font-semibold ${groupBy === "subject" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`}>Subject</button>
                  </div>
                </div>
                {groupedRecords.length ? (
                  <div className="space-y-4">
                    {groupedRecords.map(([groupKey, rows]) => {
                      const heading = groupBy === "date"
                        ? prettyDate(groupKey)
                        : `${rows[0]?.courseCode ?? ""}: ${rows[0]?.courseName ?? ""}`;
                      return (
                        <section key={groupKey} className="overflow-hidden rounded-xl border border-slate-200">
                          <div className="flex items-center justify-between gap-3 bg-slate-50 px-4 py-3">
                            <h3 className="text-sm font-semibold text-slate-800">{heading}</h3>
                            <span className="text-xs text-slate-500">{rows.length} {rows.length === 1 ? "class" : "classes"}</span>
                          </div>
                          <div className="divide-y divide-slate-100">
                            {rows.map((item) => (
                              <div key={item.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                                <div>
                                  <p className="text-sm font-semibold text-slate-800">{item.courseCode}: {item.courseName}</p>
                                  <p className="mt-1 text-xs text-slate-500">{prettyDate(item.sessionDate)}</p>
                                  {item.status === "SUSPENDED" && item.suspensionReason ? <p className="mt-1 text-xs text-slate-500">{item.suspensionReason}</p> : null}
                                </div>
                                <StatusPill status={item.status} />
                              </div>
                            ))}
                          </div>
                        </section>
                      );
                    })}
                  </div>
                ) : (
                  <p className="py-8 text-center text-sm text-slate-500">No records match these filters.</p>
                )}
              </DashboardCard>
            ) : null}

            {view === "subjects" ? (
              <div className="grid gap-4 lg:grid-cols-2">
                {subjectSummaries.map((subject) => (
                  <DashboardCard key={subject.id} className="p-4 sm:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold text-slate-500">{subject.code}</p>
                        <h2 className="mt-1 text-base font-semibold text-slate-900">{subject.name}</h2>
                      </div>
                      <p className="text-xl font-semibold text-emerald-700">{subject.percentage}%</p>
                    </div>
                    <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-emerald-600" style={{ width: `${subject.percentage}%` }} />
                    </div>
                    <div className="mt-4 grid grid-cols-4 gap-2 text-center">
                      <div><p className="text-lg font-semibold text-emerald-700">{subject.present}</p><p className="text-[10px] text-slate-500">Present</p></div>
                      <div><p className="text-lg font-semibold text-red-700">{subject.absent}</p><p className="text-[10px] text-slate-500">Absent</p></div>
                      <div><p className="text-lg font-semibold text-amber-700">{subject.late}</p><p className="text-[10px] text-slate-500">Late</p></div>
                      <div><p className="text-lg font-semibold text-slate-700">{subject.suspended}</p><p className="text-[10px] text-slate-500">Suspended</p></div>
                    </div>
                    <button type="button" onClick={() => { setSubjectFilter(subject.id); setView("records"); }} className="mt-4 w-full acadlyx-button acadlyx-button-secondary">
                      View subject records
                    </button>
                  </DashboardCard>
                ))}
                {subjectSummaries.length === 0 ? (
                  <DashboardCard className="p-8 text-center">
                    <p className="font-semibold text-slate-800">No subject records yet</p>
                    <p className="mt-1 text-sm text-slate-500">Your subject-wise attendance will appear once faculty submits class records.</p>
                  </DashboardCard>
                ) : null}
              </div>
            ) : null}
          </>
        ) : null}
      </div>
    </DashboardShell>
  );
}
