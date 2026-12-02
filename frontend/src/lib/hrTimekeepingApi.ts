import { authedFetch } from "./auth";
import { Employee, EmployeeListResult, listEmployees } from "./hrApi";

interface Envelope<T> { success: boolean; data: T; }
interface PageEnvelope<T> { success: boolean; data: T[]; meta: { page: number; pageSize: number; total: number; totalPages: number }; }
export type PunchType = "IN" | "OUT" | "BREAK_START" | "BREAK_END";
export interface EmployeeShift {
  id: string; name: string; code: string; startTime: string; endTime: string; timeZone: string;
  graceMinutes: number; breakMinutes: number; weeklyOffDays: number[]; isActive: boolean;
  _count?: { assignments: number };
}
export interface ShiftAssignment {
  id: string; employeeProfileId: string; shiftId: string; effectiveFrom: string; effectiveTo: string | null; isActive: boolean;
  shift: EmployeeShift;
  employeeProfile: { id: string; employeeCode: string; user: { firstName: string; lastName: string }; department?: { name: string } | null };
}
export interface AttendanceDay {
  id: string; workDate: string; firstIn: string | null; lastOut: string | null;
  totalWorkMinutes: number; breakMinutes: number; lateMinutes: number; earlyLeaveMinutes: number;
  overtimeMinutes: number; status: "INCOMPLETE" | "PRESENT" | "HALF_DAY";
  shift: { name: string; code: string };
  employeeProfile?: { id: string; employeeCode: string; designation: string; user: { firstName: string; lastName: string; email: string }; department?: { name: string } | null };
}
export interface OvertimeRequest {
  id: string; requestedMinutes: number; approvedMinutes: number | null; reason: string;
  status: "PENDING" | "APPROVED" | "REJECTED"; requestedAt: string; reviewNote: string | null;
  employeeProfile?: { id: string; employeeCode: string; user: { firstName: string; lastName: string } };
  attendanceDay: { workDate: string; overtimeMinutes: number; totalWorkMinutes: number };
}
export interface MyAttendanceOverview {
  employee: { id: string; employeeCode: string; designation: string };
  items: AttendanceDay[];
  total: number;
  activeAssignment: { shift: EmployeeShift; effectiveFrom: string; effectiveTo: string | null } | null;
  todayEvents: { id: string; eventType: PunchType; recordedAt: string; source: string }[];
  availablePunches: PunchType[];
}
export interface PageResult<T> { items: T[]; total: number; page: number; pageSize: number; totalPages: number; }
function pageResult<T>(r: PageEnvelope<T>): PageResult<T> { return { items: r.data, ...r.meta }; }

export async function getMyAttendance(): Promise<MyAttendanceOverview> {
  return (await authedFetch<Envelope<MyAttendanceOverview>>("/hr/timekeeping/me?page=1&pageSize=30")).data;
}
export async function recordAttendancePunch(eventType: PunchType): Promise<{ event: { id: string; eventType: PunchType; recordedAt: string }; day?: AttendanceDay; duplicate: boolean }> {
  const response = await authedFetch<Envelope<{ event: { id: string; eventType: PunchType; recordedAt: string }; day?: AttendanceDay; duplicate: boolean }>>(
    "/hr/timekeeping/punch", { method: "POST", body: JSON.stringify({ eventType, idempotencyKey: crypto.randomUUID() }) },
  );
  return response.data;
}
export async function listEmployeeShifts(): Promise<EmployeeShift[]> {
  return (await authedFetch<Envelope<EmployeeShift[]>>("/hr/timekeeping/shifts")).data;
}
export async function createEmployeeShift(input: {
  name: string; code: string; startTime: string; endTime: string; timeZone: string;
  graceMinutes: number; breakMinutes: number; weeklyOffDays: number[];
}): Promise<EmployeeShift> {
  return (await authedFetch<Envelope<EmployeeShift>>("/hr/timekeeping/shifts", { method: "POST", body: JSON.stringify(input) })).data;
}
export async function updateEmployeeShift(id: string, input: Partial<EmployeeShift>): Promise<EmployeeShift> {
  return (await authedFetch<Envelope<EmployeeShift>>("/hr/timekeeping/shifts/" + id, { method: "PATCH", body: JSON.stringify(input) })).data;
}
export async function listEmployeesForShift(): Promise<Employee[]> {
  return (await listEmployees({ page: 1, pageSize: 100 })).items;
}
export async function assignEmployeeShift(input: { employeeProfileId: string; shiftId: string; effectiveFrom: string; effectiveTo?: string }): Promise<ShiftAssignment> {
  return (await authedFetch<Envelope<ShiftAssignment>>("/hr/timekeeping/assignments", { method: "POST", body: JSON.stringify(input) })).data;
}
export async function listEmployeeAttendanceDays(params: { page?: number; pageSize?: number; fromDate?: string; toDate?: string; status?: string } = {}): Promise<PageResult<AttendanceDay>> {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value !== undefined && value !== "") query.set(key, String(value));
  return pageResult(await authedFetch<PageEnvelope<AttendanceDay>>("/hr/timekeeping/days?" + query.toString()));
}
export async function createOvertimeRequest(input: { attendanceDayId: string; requestedMinutes: number; reason: string }): Promise<OvertimeRequest> {
  return (await authedFetch<Envelope<OvertimeRequest>>("/hr/timekeeping/overtime", { method: "POST", body: JSON.stringify(input) })).data;
}
export async function listMyOvertimeRequests(): Promise<PageResult<OvertimeRequest>> {
  return pageResult(await authedFetch<PageEnvelope<OvertimeRequest>>("/hr/timekeeping/overtime/me?page=1&pageSize=50"));
}
export async function listOvertimeRequests(status?: string): Promise<PageResult<OvertimeRequest>> {
  const query = new URLSearchParams({ page: "1", pageSize: "100" });
  if (status) query.set("status", status);
  return pageResult(await authedFetch<PageEnvelope<OvertimeRequest>>("/hr/timekeeping/overtime?" + query.toString()));
}
export async function reviewOvertimeRequest(id: string, input: { status: "APPROVED" | "REJECTED"; approvedMinutes?: number; reviewNote?: string }): Promise<OvertimeRequest> {
  return (await authedFetch<Envelope<OvertimeRequest>>("/hr/timekeeping/overtime/" + id + "/review", { method: "PATCH", body: JSON.stringify(input) })).data;
}
export async function listHrEmployeesForAssignment(): Promise<Employee[]> {
  const result: EmployeeListResult = await listEmployees({ page: 1, pageSize: 100 });
  return result.items;
}
