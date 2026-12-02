"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { Button, Card, EmptyState, ErrorState, LoadingState, PageContainer, PageHeader } from "@/components/ui/AcadlyxDesignSystem";
import { getCurrentUser } from "@/lib/auth";
import { Employee } from "@/lib/hrApi";
import {
  assignEmployeeShift, AttendanceDay, createEmployeeShift, createOvertimeRequest,
  EmployeeShift, getMyAttendance, listEmployeeAttendanceDays, listEmployeeShifts,
  listEmployeesForShift, listMyOvertimeRequests, listOvertimeRequests,
  MyAttendanceOverview, OvertimeRequest, PunchType, recordAttendancePunch,
  reviewOvertimeRequest,
} from "@/lib/hrTimekeepingApi";

const punchLabels: Record<PunchType, string> = {
  IN: "Clock in", BREAK_START: "Start break", BREAK_END: "End break", OUT: "Clock out",
};
const statusTone: Record<string, string> = {
  PRESENT: "bg-emerald-50 text-emerald-700", HALF_DAY: "bg-amber-50 text-amber-700",
  INCOMPLETE: "bg-slate-100 text-slate-600", PENDING: "bg-amber-50 text-amber-700",
  APPROVED: "bg-emerald-50 text-emerald-700", REJECTED: "bg-rose-50 text-rose-700",
};
const emptyShift = { name: "", code: "", startTime: "09:00", endTime: "17:00", timeZone: "Asia/Kolkata", graceMinutes: "10", breakMinutes: "30", weeklyOffDays: ["0"] };

function minutesLabel(value: number) {
  const hours = Math.floor(value / 60), minutes = value % 60;
  return hours ? hours + "h " + minutes + "m" : minutes + "m";
}
function localTime(value: string | null) {
  return value ? new Date(value).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—";
}

export default function HrTimekeepingPage() {
  const [overview, setOverview] = useState<MyAttendanceOverview | null>(null);
  const [days, setDays] = useState<AttendanceDay[]>([]);
  const [shifts, setShifts] = useState<EmployeeShift[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [overtime, setOvertime] = useState<OvertimeRequest[]>([]);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [shiftForm, setShiftForm] = useState(emptyShift);
  const [showShiftForm, setShowShiftForm] = useState(false);
  const [assignEmployeeId, setAssignEmployeeId] = useState("");
  const [assignShiftId, setAssignShiftId] = useState("");
  const [effectiveFrom, setEffectiveFrom] = useState(new Date().toISOString().slice(0, 10));
  const [overtimeDay, setOvertimeDay] = useState("");
  const [overtimeMinutes, setOvertimeMinutes] = useState("");
  const [overtimeReason, setOvertimeReason] = useState("");
  const canRead = permissions.includes("hr.attendance.read");
  const canManage = permissions.includes("hr.shifts.manage");
  const canReviewOvertime = permissions.includes("hr.overtime.approve");

  const reload = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [current, user] = await Promise.all([getMyAttendance(), getCurrentUser()]);
      setOverview(current);
      setPermissions(user?.permissions ?? []);
      const isManager = (user?.permissions ?? []).includes("hr.attendance.read");
      if (isManager) {
        const [dayResult, shiftRows, people, overtimeRows] = await Promise.all([
          listEmployeeAttendanceDays({ page: 1, pageSize: 100, fromDate: fromDate || undefined, toDate: toDate || undefined }),
          listEmployeeShifts(),
          listEmployeesForShift(),
          listOvertimeRequests(),
        ]);
        setDays(dayResult.items);
        setShifts(shiftRows);
        setEmployees(people);
        setOvertime(overtimeRows.items);
      } else {
        const ownOvertime = await listMyOvertimeRequests();
        setOvertime(ownOvertime.items);
        setDays(current.items);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load employee timekeeping");
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate]);

  useEffect(() => { void reload(); }, [reload]);

  const pendingOvertime = useMemo(() => overtime.filter((item) => item.status === "PENDING"), [overtime]);

  async function punch(type: PunchType) {
    setSaving(true); setError("");
    try {
      await recordAttendancePunch(type);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to record attendance punch");
    } finally { setSaving(false); }
  }

  async function saveShift(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError("");
    try {
      await createEmployeeShift({
        name: shiftForm.name, code: shiftForm.code.toUpperCase(),
        startTime: shiftForm.startTime, endTime: shiftForm.endTime,
        timeZone: shiftForm.timeZone, graceMinutes: Number(shiftForm.graceMinutes),
        breakMinutes: Number(shiftForm.breakMinutes), weeklyOffDays: shiftForm.weeklyOffDays.map(Number),
      });
      setShiftForm(emptyShift); setShowShiftForm(false); await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create shift");
    } finally { setSaving(false); }
  }

  async function saveAssignment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError("");
    try {
      await assignEmployeeShift({ employeeProfileId: assignEmployeeId, shiftId: assignShiftId, effectiveFrom });
      setAssignEmployeeId(""); setAssignShiftId(""); await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to assign shift");
    } finally { setSaving(false); }
  }

  async function submitOvertime(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError("");
    try {
      await createOvertimeRequest({ attendanceDayId: overtimeDay, requestedMinutes: Number(overtimeMinutes), reason: overtimeReason });
      setOvertimeDay(""); setOvertimeMinutes(""); setOvertimeReason(""); await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to request overtime");
    } finally { setSaving(false); }
  }

  async function reviewOvertime(item: OvertimeRequest, status: "APPROVED" | "REJECTED") {
    const note = status === "REJECTED" ? window.prompt("Reason for rejection") || "" : undefined;
    if (status === "REJECTED" && !(note ?? "").trim()) return;
    setError("");
    try {
      await reviewOvertimeRequest(item.id, { status, approvedMinutes: status === "APPROVED" ? item.requestedMinutes : 0, reviewNote: note });
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to review overtime");
    }
  }

  const myAvailableDays = overview?.items.filter((day) => day.overtimeMinutes > 0) ?? [];

  return (
    <DashboardShell title="Timekeeping" subtitle="Employee attendance, work shifts and overtime" allowedRoles={["HR", "FACULTY", "STAFF"]}>
      <PageContainer className="space-y-5">
        <PageHeader
          title="Timekeeping"
          breadcrumb={<><Link href="/hr/people-operations" className="hover:underline">People Operations</Link><span className="mx-2 text-slate-400">/</span><span>Timekeeping</span></>}
          actions={<Button variant="secondary" onClick={() => void reload()}>Refresh</Button>}
        />
        {error ? <ErrorState description={error} action={<Button variant="secondary" onClick={() => void reload()}>Retry</Button>} /> : null}

        <Card title="My attendance" action={overview?.activeAssignment ? <span className="text-xs text-slate-500">{overview.activeAssignment.shift.name} · {overview.activeAssignment.shift.startTime}–{overview.activeAssignment.shift.endTime} · {overview.activeAssignment.shift.timeZone}</span> : null}>
          {loading ? <LoadingState label="Loading attendance" /> : overview ? (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {overview.availablePunches.map((type) => (
                  <Button key={type} loading={saving} disabled={saving} onClick={() => void punch(type)}>{punchLabels[type]}</Button>
                ))}
                {!overview.activeAssignment ? <span className="text-sm text-slate-500">No shift is assigned for today. Contact HR to configure your schedule.</span> : !overview.availablePunches.length ? <span className="text-sm text-slate-500">Today’s attendance punches are complete.</span> : null}
              </div>
              <div className="flex flex-wrap gap-4 text-xs text-slate-500">
                <span>{overview.employee.employeeCode} · {overview.employee.designation}</span>
                <span>{overview.todayEvents.length} recorded punch(es)</span>
                <span>Device attendance: pending device integration</span>
              </div>
              {overview.todayEvents.length ? <ol className="flex flex-wrap gap-3">{overview.todayEvents.map((event) => <li key={event.id} className="rounded-lg border border-slate-200 px-3 py-2"><span className="font-semibold text-slate-800">{punchLabels[event.eventType]}</span><span className="ml-2 text-xs text-slate-500">{localTime(event.recordedAt)}</span></li>)}</ol> : <EmptyState title="No punches recorded today" description="Use Clock in when you begin your assigned shift." />}
            </div>
          ) : <EmptyState title="Employee profile unavailable" description="An active employee profile and assigned shift are required for timekeeping." />}
        </Card>

        {myAvailableDays.length ? (
          <Card title="Overtime request">
            <form onSubmit={submitOvertime} className="grid gap-3 md:grid-cols-3">
              <select className="input" required value={overtimeDay} onChange={(event) => setOvertimeDay(event.target.value)}>
                <option value="">Choose attendance date</option>
                {myAvailableDays.map((day) => <option key={day.id} value={day.id}>{new Date(day.workDate).toLocaleDateString()} · {minutesLabel(day.overtimeMinutes)} available</option>)}
              </select>
              <input className="input" type="number" min="1" max="1440" required placeholder="Minutes requested" value={overtimeMinutes} onChange={(event) => setOvertimeMinutes(event.target.value)} />
              <input className="input" required minLength={5} maxLength={1000} placeholder="Reason for overtime" value={overtimeReason} onChange={(event) => setOvertimeReason(event.target.value)} />
              <div className="md:col-span-3"><Button type="submit" loading={saving}>Submit overtime request</Button></div>
            </form>
          </Card>
        ) : null}

        {canManage ? (
          <Card title="Work shifts" action={<Button onClick={() => setShowShiftForm((value) => !value)}>{showShiftForm ? "Close" : "Create shift"}</Button>}>
            {showShiftForm ? <form onSubmit={saveShift} className="mb-5 grid gap-3 rounded-xl border border-slate-200 p-4 md:grid-cols-3">
              <label className="grid gap-1 text-sm">Shift name<input required className="input" value={shiftForm.name} onChange={(event) => setShiftForm({ ...shiftForm, name: event.target.value })} /></label>
              <label className="grid gap-1 text-sm">Code<input required className="input" value={shiftForm.code} onChange={(event) => setShiftForm({ ...shiftForm, code: event.target.value.toUpperCase() })} /></label>
              <label className="grid gap-1 text-sm">Timezone<input required className="input" value={shiftForm.timeZone} onChange={(event) => setShiftForm({ ...shiftForm, timeZone: event.target.value })} /></label>
              <label className="grid gap-1 text-sm">Start time<input type="time" required className="input" value={shiftForm.startTime} onChange={(event) => setShiftForm({ ...shiftForm, startTime: event.target.value })} /></label>
              <label className="grid gap-1 text-sm">End time<input type="time" required className="input" value={shiftForm.endTime} onChange={(event) => setShiftForm({ ...shiftForm, endTime: event.target.value })} /></label>
              <label className="grid gap-1 text-sm">Grace minutes<input type="number" min="0" max="240" className="input" value={shiftForm.graceMinutes} onChange={(event) => setShiftForm({ ...shiftForm, graceMinutes: event.target.value })} /></label>
              <label className="grid gap-1 text-sm">Break minutes<input type="number" min="0" max="600" className="input" value={shiftForm.breakMinutes} onChange={(event) => setShiftForm({ ...shiftForm, breakMinutes: event.target.value })} /></label>
              <fieldset className="grid gap-2 text-sm md:col-span-2"><legend>Weekly off days</legend><div className="flex flex-wrap gap-3">{["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map((label,index) => <label key={label} className="flex items-center gap-1"><input type="checkbox" checked={shiftForm.weeklyOffDays.includes(String(index))} onChange={(event) => setShiftForm({ ...shiftForm, weeklyOffDays: event.target.checked ? [...shiftForm.weeklyOffDays,String(index)] : shiftForm.weeklyOffDays.filter((d) => d !== String(index)) })} />{label}</label>)}</div></fieldset>
              <div className="flex items-center gap-2 md:col-span-3"><Button type="submit" loading={saving}>Save shift</Button><Button type="button" variant="secondary" onClick={() => setShowShiftForm(false)}>Cancel</Button></div>
            </form> : null}
            {shifts.length ? <div className="overflow-x-auto"><table className="min-w-full text-left text-sm"><thead className="text-xs text-slate-500"><tr><th className="py-2 pr-4">Shift</th><th className="py-2 pr-4">Hours</th><th className="py-2 pr-4">Timezone</th><th className="py-2 pr-4">Grace</th><th className="py-2">Assignments</th></tr></thead><tbody className="divide-y divide-slate-100">{shifts.map((shift) => <tr key={shift.id}><td className="py-3 pr-4"><span className="font-semibold">{shift.name}</span><span className="block text-xs text-slate-500">{shift.code}</span></td><td className="py-3 pr-4">{shift.startTime}–{shift.endTime}</td><td className="py-3 pr-4">{shift.timeZone}</td><td className="py-3 pr-4">{shift.graceMinutes} min</td><td className="py-3">{shift._count?.assignments ?? "—"}</td></tr>)}</tbody></table></div> : <EmptyState title="No work shifts configured" description="Create a shift before assigning employees." />}
          </Card>
        ) : null}

        {canManage ? (
          <Card title="Assign a shift">
            <form onSubmit={saveAssignment} className="grid gap-3 md:grid-cols-4">
              <select required className="input" value={assignEmployeeId} onChange={(event) => setAssignEmployeeId(event.target.value)}><option value="">Select employee</option>{employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.employeeCode} · {employee.user.firstName} {employee.user.lastName}</option>)}</select>
              <select required className="input" value={assignShiftId} onChange={(event) => setAssignShiftId(event.target.value)}><option value="">Select shift</option>{shifts.filter((shift) => shift.isActive).map((shift) => <option key={shift.id} value={shift.id}>{shift.name} ({shift.startTime}–{shift.endTime})</option>)}</select>
              <input required className="input" type="date" value={effectiveFrom} onChange={(event) => setEffectiveFrom(event.target.value)} />
              <Button type="submit" loading={saving}>Assign shift</Button>
            </form>
            <p className="mt-2 text-xs text-slate-500">An employee cannot have overlapping active shift assignments. Close the current assignment before moving to a new shift.</p>
          </Card>
        ) : null}

        {canRead ? (
          <Card title="Employee attendance">
            <div className="mb-4 flex flex-wrap gap-3"><label className="grid gap-1 text-xs text-slate-500">From<input type="date" className="input" value={fromDate} onChange={(event) => setFromDate(event.target.value)} /></label><label className="grid gap-1 text-xs text-slate-500">To<input type="date" className="input" value={toDate} onChange={(event) => setToDate(event.target.value)} /></label></div>
            {days.length ? <div className="overflow-x-auto"><table className="min-w-full text-left text-sm"><thead className="text-xs text-slate-500"><tr><th className="py-2 pr-4">Employee</th><th className="py-2 pr-4">Date</th><th className="py-2 pr-4">Shift</th><th className="py-2 pr-4">In / Out</th><th className="py-2 pr-4">Work</th><th className="py-2 pr-4">Late / Early</th><th className="py-2 pr-4">Overtime</th><th className="py-2">Status</th></tr></thead><tbody className="divide-y divide-slate-100">{days.map((day) => <tr key={day.id}><td className="py-3 pr-4"><span className="font-semibold">{day.employeeProfile?.user.firstName} {day.employeeProfile?.user.lastName}</span><span className="block text-xs text-slate-500">{day.employeeProfile?.employeeCode} · {day.employeeProfile?.department?.name ?? "—"}</span></td><td className="py-3 pr-4">{new Date(day.workDate).toLocaleDateString()}</td><td className="py-3 pr-4">{day.shift.name}</td><td className="py-3 pr-4">{localTime(day.firstIn)} / {localTime(day.lastOut)}</td><td className="py-3 pr-4">{minutesLabel(day.totalWorkMinutes)}</td><td className="py-3 pr-4">{minutesLabel(day.lateMinutes)} / {minutesLabel(day.earlyLeaveMinutes)}</td><td className="py-3 pr-4">{minutesLabel(day.overtimeMinutes)}</td><td className="py-3"><span className={"rounded-full px-2 py-1 text-xs font-semibold "+statusTone[day.status]}>{day.status}</span></td></tr>)}</tbody></table></div> : <EmptyState title="No attendance records" description="Records appear after employees make their first punch. No sample attendance is generated." />}
          </Card>
        ) : null}

        <Card title="Overtime requests">
          {overtime.length ? <div className="overflow-x-auto"><table className="min-w-full text-left text-sm"><thead className="text-xs text-slate-500"><tr><th className="py-2 pr-4">Date</th>{canRead ? <th className="py-2 pr-4">Employee</th> : null}<th className="py-2 pr-4">Requested</th><th className="py-2 pr-4">Reason</th><th className="py-2 pr-4">Status</th>{canReviewOvertime ? <th className="py-2">Review</th> : null}</tr></thead><tbody className="divide-y divide-slate-100">{overtime.map((item) => <tr key={item.id}><td className="py-3 pr-4">{new Date(item.attendanceDay.workDate).toLocaleDateString()}</td>{canRead ? <td className="py-3 pr-4">{item.employeeProfile?.user.firstName} {item.employeeProfile?.user.lastName}</td> : null}<td className="py-3 pr-4">{minutesLabel(item.requestedMinutes)}{item.approvedMinutes !== null ? <span className="block text-xs text-slate-500">Approved: {minutesLabel(item.approvedMinutes)}</span> : null}</td><td className="py-3 pr-4 max-w-xs truncate">{item.reason}</td><td className="py-3 pr-4"><span className={"rounded-full px-2 py-1 text-xs font-semibold "+statusTone[item.status]}>{item.status}</span></td>{canReviewOvertime ? <td className="py-3">{item.status==="PENDING" ? <div className="flex gap-2"><Button className="px-3 py-1.5 text-xs" onClick={() => void reviewOvertime(item,"APPROVED")}>Approve</Button><Button variant="secondary" className="px-3 py-1.5 text-xs" onClick={() => void reviewOvertime(item,"REJECTED")}>Reject</Button></div> : "—"}</td> : null}</tr>)}</tbody></table></div> : <EmptyState title="No overtime requests" description="Approved or pending overtime requests appear here once submitted." />}
        </Card>
      </PageContainer>
    </DashboardShell>
  );
}
