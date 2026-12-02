import { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma";
import { AppError } from "../middleware/errorHandler";
import { AuthenticatedUser } from "../types/auth";
import { PaginationParams } from "../utils/pagination";
import { recordAuditLog } from "./audit.service";
import {
  AttendanceEventType, AttendanceMetrics, ShiftRule, calculateAttendanceMetrics,
  canAcceptPunch, isOvernightShift, localDateKey, parseDateKey, resolveWorkDate,
  validateShiftRule,
} from "./hrTimekeeping.domain";

type Meta = { ipAddress?: string; userAgent?: string };
type ShiftInput = ShiftRule & { name: string; code: string; weeklyOffDays: number[] };
type AssignmentInput = { employeeProfileId: string; shiftId: string; effectiveFrom: string; effectiveTo?: string };
const dateOnly = (value: string) => new Date(value + "T00:00:00.000Z");
const dateKey = (value: Date) => value.toISOString().slice(0, 10);

function validateShift(input: ShiftInput) {
  try { validateShiftRule(input); } catch (error) { throw new AppError(error instanceof Error ? error.message : "Invalid shift", 422); }
  if (!input.name.trim() || input.name.length > 120) throw new AppError("Shift name must be 1 to 120 characters", 422);
  if (!/^[A-Z0-9_-]{2,24}$/.test(input.code)) throw new AppError("Shift code must contain 2 to 24 uppercase letters, numbers, hyphens or underscores", 422);
  if (input.weeklyOffDays.length > 7 || input.weeklyOffDays.some((day) => !Number.isInteger(day) || day < 0 || day > 6)
    || new Set(input.weeklyOffDays).size !== input.weeklyOffDays.length) {
    throw new AppError("Weekly off days must be unique values from 0 (Sunday) to 6 (Saturday)", 422);
  }
}

async function assertEmployee(institutionId: string, employeeProfileId: string) {
  const employee = await prisma.employeeProfile.findFirst({
    where: { id: employeeProfileId, institutionId },
    select: { id: true },
  });
  if (!employee) throw new AppError("Employee record not found in this institution", 404);
}

export async function listShifts(institutionId: string) {
  return prisma.workShift.findMany({
    where: { institutionId }, orderBy: [{ isActive: "desc" }, { name: "asc" }],
    include: { _count: { select: { assignments: true } } },
  });
}

export async function createShift(institutionId: string, actor: AuthenticatedUser, input: ShiftInput, meta: Meta) {
  validateShift(input);
  try {
    const row = await prisma.workShift.create({
      data: {
        institutionId, name: input.name.trim(), code: input.code,
        startTime: input.startTime, endTime: input.endTime, timeZone: input.timeZone,
        graceMinutes: input.graceMinutes, breakMinutes: input.breakMinutes,
        weeklyOffDays: input.weeklyOffDays,
      },
    });
    await recordAuditLog({
      institutionId, userId: actor.id, action: "hr.shift.created",
      entityType: "WorkShift", entityId: row.id,
      metadata: { code: row.code, startTime: row.startTime, endTime: row.endTime, timeZone: row.timeZone }, ...meta,
    });
    return row;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new AppError("A shift with this code already exists", 409);
    throw error;
  }
}

export async function updateShift(
  institutionId: string, actor: AuthenticatedUser, id: string,
  input: Partial<ShiftInput> & { isActive?: boolean }, meta: Meta,
) {
  const existing = await prisma.workShift.findFirst({ where: { id, institutionId } });
  if (!existing) throw new AppError("Shift not found", 404);
  const next = {
    name: input.name ?? existing.name, code: input.code ?? existing.code,
    startTime: input.startTime ?? existing.startTime, endTime: input.endTime ?? existing.endTime,
    timeZone: input.timeZone ?? existing.timeZone, graceMinutes: input.graceMinutes ?? existing.graceMinutes,
    breakMinutes: input.breakMinutes ?? existing.breakMinutes, weeklyOffDays: input.weeklyOffDays ?? existing.weeklyOffDays,
  };
  validateShift(next);
  const changed = await prisma.workShift.updateMany({
    where: { id, institutionId, updatedAt: existing.updatedAt },
    data: { ...next, isActive: input.isActive },
  });
  if (changed.count !== 1) throw new AppError("Shift changed concurrently; refresh and retry", 409);
  const row = await prisma.workShift.findFirstOrThrow({ where: { id, institutionId } });
  await recordAuditLog({
    institutionId, userId: actor.id, action: "hr.shift.updated",
    entityType: "WorkShift", entityId: id,
    metadata: { changed: Object.keys(input) }, ...meta,
  });
  return row;
}

export async function assignShift(
  institutionId: string, actor: AuthenticatedUser, input: AssignmentInput, meta: Meta,
) {
  if (!parseDateKey(input.effectiveFrom) || (input.effectiveTo && !parseDateKey(input.effectiveTo))) {
    throw new AppError("Assignment dates must be valid YYYY-MM-DD dates", 422);
  }
  if (input.effectiveTo && input.effectiveTo < input.effectiveFrom) throw new AppError("Assignment end date must not precede its start date", 422);
  await assertEmployee(institutionId, input.employeeProfileId);
  const shift = await prisma.workShift.findFirst({ where: { id: input.shiftId, institutionId, isActive: true }, select: { id: true } });
  if (!shift) throw new AppError("Active shift not found in this institution", 404);
  const newEnd = input.effectiveTo ?? "9999-12-31";
  const overlapping = await prisma.employeeShiftAssignment.findFirst({
    where: {
      institutionId, employeeProfileId: input.employeeProfileId, isActive: true,
      effectiveFrom: { lte: dateOnly(newEnd) },
      OR: [{ effectiveTo: null }, { effectiveTo: { gte: dateOnly(input.effectiveFrom) } }],
    },
    select: { id: true },
  });
  if (overlapping) throw new AppError("This employee already has an overlapping active shift assignment; close the previous assignment first", 409);
  const row = await prisma.employeeShiftAssignment.create({
    data: {
      institutionId, employeeProfileId: input.employeeProfileId, shiftId: input.shiftId,
      effectiveFrom: dateOnly(input.effectiveFrom),
      effectiveTo: input.effectiveTo ? dateOnly(input.effectiveTo) : null,
      assignedById: actor.id,
    },
    include: { shift: true, employeeProfile: { include: { user: { select: { firstName: true, lastName: true } } } } },
  });
  await recordAuditLog({
    institutionId, userId: actor.id, action: "hr.shift.assigned",
    entityType: "EmployeeShiftAssignment", entityId: row.id,
    metadata: { employeeProfileId: input.employeeProfileId, shiftId: input.shiftId, effectiveFrom: input.effectiveFrom, effectiveTo: input.effectiveTo ?? null }, ...meta,
  });
  return row;
}

export async function listAssignments(institutionId: string, pagination: PaginationParams, employeeProfileId?: string) {
  const where = { institutionId, ...(employeeProfileId ? { employeeProfileId } : {}) };
  const [items, total] = await Promise.all([
    prisma.employeeShiftAssignment.findMany({
      where, include: {
        shift: true,
        employeeProfile: { include: { user: { select: { id: true, firstName: true, lastName: true, email: true } }, department: { select: { id: true, name: true, code: true } } } },
      },
      orderBy: [{ effectiveFrom: "desc" }, { createdAt: "desc" }],
      skip: pagination.skip, take: pagination.take,
    }),
    prisma.employeeShiftAssignment.count({ where }),
  ]);
  return { items, total };
}

async function getCurrentAssignment(institutionId: string, employeeProfileId: string, now: Date) {
  const rows = await prisma.employeeShiftAssignment.findMany({
    where: { institutionId, employeeProfileId, isActive: true },
    include: { shift: true },
    orderBy: { effectiveFrom: "desc" },
    take: 100,
  });
  const matches = rows.filter((row) => {
    const date = resolveWorkDate(now, row.shift);
    return dateKey(row.effectiveFrom) <= date && (!row.effectiveTo || dateKey(row.effectiveTo) >= date);
  });
  if (matches.length !== 1) {
    if (matches.length > 1) throw new AppError("Multiple active shift assignments overlap this work date; HR must resolve them", 409);
    throw new AppError("No active shift is assigned for the current work date", 409);
  }
  return matches[0];
}

async function refreshAttendanceDay(
  tx: Prisma.TransactionClient, institutionId: string, employeeProfileId: string,
  shiftId: string, workDate: string, events: Array<{ eventType: string; recordedAt: Date }>,
) {
  const shift = await tx.workShift.findFirstOrThrow({ where: { id: shiftId, institutionId } });
  const metrics = calculateAttendanceMetrics(workDate, shift, events as Array<{ eventType: AttendanceEventType; recordedAt: Date }>);
  return tx.employeeAttendanceDay.upsert({
    where: { institutionId_employeeProfileId_workDate: { institutionId, employeeProfileId, workDate: dateOnly(workDate) } },
    create: {
      institutionId, employeeProfileId, shiftId, workDate: dateOnly(workDate),
      firstIn: metrics.firstIn, lastOut: metrics.lastOut,
      totalWorkMinutes: metrics.totalWorkMinutes, breakMinutes: metrics.breakMinutes,
      lateMinutes: metrics.lateMinutes, earlyLeaveMinutes: metrics.earlyLeaveMinutes,
      overtimeMinutes: metrics.overtimeMinutes, status: metrics.status,
    },
    update: {
      shiftId, firstIn: metrics.firstIn, lastOut: metrics.lastOut,
      totalWorkMinutes: metrics.totalWorkMinutes, breakMinutes: metrics.breakMinutes,
      lateMinutes: metrics.lateMinutes, earlyLeaveMinutes: metrics.earlyLeaveMinutes,
      overtimeMinutes: metrics.overtimeMinutes, status: metrics.status,
    },
  });
}

export async function recordOwnPunch(
  institutionId: string, actor: AuthenticatedUser,
  eventType: AttendanceEventType, idempotencyKey: string | undefined, note: string | undefined, meta: Meta,
) {
  const employee = await prisma.employeeProfile.findFirst({
    where: { institutionId, userId: actor.id, status: "ACTIVE" }, select: { id: true },
  });
  if (!employee) throw new AppError("An active employee profile is required to record attendance", 404);
  const now = new Date();
  const assignment = await getCurrentAssignment(institutionId, employee.id, now);
  const shift = assignment.shift;
  const workDate = resolveWorkDate(now, shift);
  if (shift.weeklyOffDays.includes(dateOnly(workDate).getUTCDay())) {
    throw new AppError("Attendance punching is not enabled for this shift's weekly off day", 409);
  }

  const result = await prisma.$transaction(async (tx) => {
    if (idempotencyKey) {
      const previous = await tx.employeeAttendanceEvent.findFirst({
        where: { institutionId, idempotencyKey },
      });
      if (previous) {
        if (previous.employeeProfileId !== employee.id || previous.eventType !== eventType) throw new AppError("Idempotency key was already used for a different attendance event", 409);
        return { event: previous, duplicate: true };
      }
    }
    const previousEvents = await tx.employeeAttendanceEvent.findMany({
      where: { institutionId, employeeProfileId: employee.id, workDate: dateOnly(workDate) },
      orderBy: [{ recordedAt: "asc" }, { id: "asc" }],
      select: { eventType: true, recordedAt: true },
    });
    const lastEvent = previousEvents.at(-1)?.eventType as AttendanceEventType | undefined;
    if (!canAcceptPunch(lastEvent ?? null, eventType)) {
      throw new AppError("Invalid attendance punch sequence. Check your last punch before continuing.", 409);
    }
    const event = await tx.employeeAttendanceEvent.create({
      data: {
        institutionId, employeeProfileId: employee.id, workDate: dateOnly(workDate),
        eventType, source: "MANUAL", recordedById: actor.id,
        idempotencyKey, note: note?.trim() || null,
      },
    });
    const events = [...previousEvents, { eventType, recordedAt: event.recordedAt }];
    const day = await refreshAttendanceDay(tx, institutionId, employee.id, shift.id, workDate, events);
    return { event, day, duplicate: false };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  if (!result.duplicate) {
    await recordAuditLog({
      institutionId, userId: actor.id, action: "hr.attendance.punch",
      entityType: "EmployeeAttendanceEvent", entityId: result.event.id,
      metadata: { employeeProfileId: employee.id, eventType, workDate, source: "MANUAL" }, ...meta,
    });
  }
  return result;
}

export async function getMyAttendance(
  institutionId: string, actor: AuthenticatedUser, pagination: PaginationParams,
  filters: { fromDate?: string; toDate?: string },
) {
  const employee = await prisma.employeeProfile.findFirst({ where: { institutionId, userId: actor.id }, select: { id: true, employeeCode: true, designation: true } });
  if (!employee) throw new AppError("Employee profile not found", 404);
  const where: Prisma.EmployeeAttendanceDayWhereInput = {
    institutionId, employeeProfileId: employee.id,
    ...(filters.fromDate || filters.toDate ? { workDate: { ...(filters.fromDate ? { gte: dateOnly(filters.fromDate) } : {}), ...(filters.toDate ? { lte: dateOnly(filters.toDate) } : {}) } } : {}),
  };
  const [items, total] = await Promise.all([
    prisma.employeeAttendanceDay.findMany({
      where, include: { shift: { select: { name: true, code: true, startTime: true, endTime: true, timeZone: true } } },
      orderBy: { workDate: "desc" }, skip: pagination.skip, take: pagination.take,
    }),
    prisma.employeeAttendanceDay.count({ where }),
  ]);
  let activeAssignment: Awaited<ReturnType<typeof getCurrentAssignment>> | null = null;
  let todayEvents: Array<{ id: string; eventType: string; recordedAt: Date; source: string }> = [];
  try {
    activeAssignment = await getCurrentAssignment(institutionId, employee.id, new Date());
    const todayWorkDate = resolveWorkDate(new Date(), activeAssignment.shift);
    todayEvents = await prisma.employeeAttendanceEvent.findMany({
      where: { institutionId, employeeProfileId: employee.id, workDate: dateOnly(todayWorkDate) },
      orderBy: [{ recordedAt: "asc" }, { id: "asc" }],
      select: { id: true, eventType: true, recordedAt: true, source: true },
    });
  } catch (error) {
    if (!(error instanceof AppError) || error.statusCode !== 409) throw error;
  }
  const last = todayEvents[todayEvents.length - 1];
  const nextPunch = canAcceptPunch((last?.eventType as AttendanceEventType | undefined) ?? null, "IN") ? "IN"
    : canAcceptPunch((last?.eventType as AttendanceEventType | undefined) ?? null, "BREAK_START") ? "BREAK_START"
    : canAcceptPunch((last?.eventType as AttendanceEventType | undefined) ?? null, "BREAK_END") ? "BREAK_END"
    : canAcceptPunch((last?.eventType as AttendanceEventType | undefined) ?? null, "OUT") ? "OUT" : null;
  return { employee, items, total, activeAssignment, todayEvents, nextPunch };
}

export async function listAttendanceDays(
  institutionId: string, pagination: PaginationParams,
  filters: { fromDate?: string; toDate?: string; employeeProfileId?: string; departmentId?: string; status?: string },
) {
  const where: Prisma.EmployeeAttendanceDayWhereInput = {
    institutionId,
    ...(filters.employeeProfileId ? { employeeProfileId: filters.employeeProfileId } : {}),
    ...(filters.departmentId ? { employeeProfile: { departmentId: filters.departmentId } } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.fromDate || filters.toDate ? { workDate: { ...(filters.fromDate ? { gte: dateOnly(filters.fromDate) } : {}), ...(filters.toDate ? { lte: dateOnly(filters.toDate) } : {}) } } : {}),
  };
  const [items, total] = await Promise.all([
    prisma.employeeAttendanceDay.findMany({
      where,
      include: {
        shift: { select: { name: true, code: true } },
        employeeProfile: {
          select: {
            id: true, employeeCode: true, designation: true,
            user: { select: { firstName: true, lastName: true, email: true } },
            department: { select: { id: true, name: true, code: true } },
          },
        },
      },
      orderBy: [{ workDate: "desc" }, { employeeProfile: { employeeCode: "asc" } }],
      skip: pagination.skip, take: pagination.take,
    }),
    prisma.employeeAttendanceDay.count({ where }),
  ]);
  return { items, total };
}

export async function createOvertimeRequest(
  institutionId: string, actor: AuthenticatedUser,
  input: { attendanceDayId: string; requestedMinutes: number; reason: string }, meta: Meta,
) {
  const employee = await prisma.employeeProfile.findFirst({
    where: { institutionId, userId: actor.id }, select: { id: true },
  });
  if (!employee) throw new AppError("Employee profile not found", 404);
  const day = await prisma.employeeAttendanceDay.findFirst({
    where: { id: input.attendanceDayId, institutionId, employeeProfileId: employee.id },
    select: { id: true, overtimeMinutes: true, status: true },
  });
  if (!day) throw new AppError("Attendance day not found", 404);
  if (input.requestedMinutes > day.overtimeMinutes || day.overtimeMinutes < 1) {
    throw new AppError("Requested overtime cannot exceed overtime calculated from recorded punches", 422);
  }
  try {
    const request = await prisma.employeeOvertimeRequest.create({
      data: { institutionId, employeeProfileId: employee.id, attendanceDayId: day.id, requestedMinutes: input.requestedMinutes, reason: input.reason.trim() },
    });
    await recordAuditLog({
      institutionId, userId: actor.id, action: "hr.overtime.requested",
      entityType: "EmployeeOvertimeRequest", entityId: request.id,
      metadata: { requestedMinutes: request.requestedMinutes, attendanceDayId: day.id }, ...meta,
    });
    return request;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new AppError("An overtime request already exists for this attendance day", 409);
    throw error;
  }
}

export async function listOvertimeRequests(
  institutionId: string, pagination: PaginationParams, employeeProfileId?: string, status?: string,
) {
  const where = { institutionId, ...(employeeProfileId ? { employeeProfileId } : {}), ...(status ? { status } : {}) };
  const [items, total] = await Promise.all([
    prisma.employeeOvertimeRequest.findMany({
      where,
      include: {
        employeeProfile: { select: { id: true, employeeCode: true, user: { select: { firstName: true, lastName: true } } } },
        attendanceDay: { select: { workDate: true, overtimeMinutes: true, totalWorkMinutes: true } },
        reviewedBy: { select: { id: true, firstName: true, lastName: true } },
      },
      orderBy: { requestedAt: "desc" }, skip: pagination.skip, take: pagination.take,
    }),
    prisma.employeeOvertimeRequest.count({ where }),
  ]);
  return { items, total };
}

export async function reviewOvertimeRequest(
  institutionId: string, actor: AuthenticatedUser, id: string,
  input: { status: "APPROVED" | "REJECTED"; approvedMinutes?: number; reviewNote?: string }, meta: Meta,
) {
  const existing = await prisma.employeeOvertimeRequest.findFirst({
    where: { id, institutionId }, select: { id: true, status: true, requestedMinutes: true, attendanceDayId: true, employeeProfileId: true },
  });
  if (!existing) throw new AppError("Overtime request not found", 404);
  if (existing.status !== "PENDING") throw new AppError("Only pending overtime requests can be reviewed", 409);
  const approvedMinutes = input.status === "APPROVED" ? (input.approvedMinutes ?? existing.requestedMinutes) : 0;
  if (approvedMinutes < 0 || approvedMinutes > existing.requestedMinutes) throw new AppError("Approved minutes must be between zero and the requested duration", 422);
  if (input.status === "REJECTED" && !input.reviewNote?.trim()) throw new AppError("A reason is required when rejecting overtime", 422);
  const changed = await prisma.employeeOvertimeRequest.updateMany({
    where: { id, institutionId, status: "PENDING" },
    data: {
      status: input.status, approvedMinutes, reviewedById: actor.id,
      reviewedAt: new Date(), reviewNote: input.reviewNote?.trim() || null,
    },
  });
  if (changed.count !== 1) throw new AppError("Overtime request changed concurrently; refresh and retry", 409);
  const row = await prisma.employeeOvertimeRequest.findFirstOrThrow({ where: { id, institutionId } });
  await recordAuditLog({
    institutionId, userId: actor.id, action: "hr.overtime.reviewed",
    entityType: "EmployeeOvertimeRequest", entityId: id,
    metadata: { employeeProfileId: existing.employeeProfileId, from: existing.status, to: row.status, approvedMinutes }, ...meta,
  });
  return row;
}
