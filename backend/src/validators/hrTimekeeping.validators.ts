import { z } from "zod";
import { optionalText, pageQuery } from "./common";

const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const clockTime = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
const timeZone = z.string().trim().min(1).max(80);
export const shiftCreateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{2,24}$/),
  startTime: clockTime, endTime: clockTime, timeZone,
  graceMinutes: z.coerce.number().int().min(0).max(240).default(0),
  breakMinutes: z.coerce.number().int().min(0).max(600).default(0),
  weeklyOffDays: z.array(z.coerce.number().int().min(0).max(6)).max(7).default([]),
});
export const shiftUpdateSchema = shiftCreateSchema.partial().extend({ isActive: z.boolean().optional() });
export const shiftAssignmentSchema = z.object({
  employeeProfileId: z.string().uuid(), shiftId: z.string().uuid(),
  effectiveFrom: dateKey, effectiveTo: dateKey.optional(),
});
export const punchSchema = z.object({
  eventType: z.enum(["IN", "OUT", "BREAK_START", "BREAK_END"]),
  idempotencyKey: z.string().trim().min(8).max(128).optional(),
  note: optionalText(500),
});
export const attendanceQuery = z.object({
  ...pageQuery,
  fromDate: dateKey.optional(), toDate: dateKey.optional(),
  employeeProfileId: z.string().uuid().optional(), departmentId: z.string().uuid().optional(),
  status: z.enum(["INCOMPLETE", "PRESENT", "HALF_DAY"]).optional(),
}).refine((value) => !value.fromDate || !value.toDate || value.fromDate <= value.toDate, "fromDate must be on or before toDate");
export const overtimeQuery = z.object({
  ...pageQuery,
  status: z.enum(["PENDING", "APPROVED", "REJECTED"]).optional(),
});
export const overtimeCreateSchema = z.object({
  attendanceDayId: z.string().uuid(),
  requestedMinutes: z.coerce.number().int().min(1).max(1440),
  reason: z.string().trim().min(5).max(1000),
});
export const overtimeReviewSchema = z.object({
  status: z.enum(["APPROVED", "REJECTED"]),
  approvedMinutes: z.coerce.number().int().min(0).max(1440).optional(),
  reviewNote: optionalText(1000),
});
