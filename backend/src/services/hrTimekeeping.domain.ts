export const ATTENDANCE_EVENT_TYPES = ["IN", "OUT", "BREAK_START", "BREAK_END"] as const;
export type AttendanceEventType = (typeof ATTENDANCE_EVENT_TYPES)[number];

export interface ShiftRule {
  startTime: string;
  endTime: string;
  timeZone: string;
  graceMinutes: number;
  breakMinutes: number;
}
export interface PunchLike { eventType: AttendanceEventType; recordedAt: Date; }
export interface AttendanceMetrics {
  firstIn: Date | null;
  lastOut: Date | null;
  totalWorkMinutes: number;
  breakMinutes: number;
  lateMinutes: number;
  earlyLeaveMinutes: number;
  overtimeMinutes: number;
  status: "INCOMPLETE" | "PRESENT" | "HALF_DAY";
}

function timeMinutes(value: string): number {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) throw new Error("Time must use HH:mm format");
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) throw new Error("Time must be a valid 24-hour time");
  return hour * 60 + minute;
}

export function validateShiftRule(shift: ShiftRule): void {
  const start = timeMinutes(shift.startTime);
  const end = timeMinutes(shift.endTime);
  if (start === end) throw new Error("Shift start and end times cannot be the same");
  if (!Number.isInteger(shift.graceMinutes) || shift.graceMinutes < 0 || shift.graceMinutes > 240) {
    throw new Error("Grace period must be between 0 and 240 minutes");
  }
  if (!Number.isInteger(shift.breakMinutes) || shift.breakMinutes < 0 || shift.breakMinutes > 600) {
    throw new Error("Break duration must be between 0 and 600 minutes");
  }
  try {
    new Intl.DateTimeFormat("en", { timeZone: shift.timeZone }).format(new Date());
  } catch {
    throw new Error("Unknown IANA time zone");
  }
}

export function isOvernightShift(shift: Pick<ShiftRule, "startTime" | "endTime">): boolean {
  return timeMinutes(shift.endTime) < timeMinutes(shift.startTime);
}

interface ZonedParts { year: number; month: number; day: number; hour: number; minute: number; second: number; }
function zonedParts(date: Date, timeZone: string): ZonedParts {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(date);
  const part = (type: string) => Number(parts.find((item) => item.type === type)?.value ?? 0);
  return { year: part("year"), month: part("month"), day: part("day"), hour: part("hour"), minute: part("minute"), second: part("second") };
}
function dateKey(parts: Pick<ZonedParts, "year" | "month" | "day">): string {
  return [parts.year, String(parts.month).padStart(2, "0"), String(parts.day).padStart(2, "0")].join("-");
}
function addDateDays(dateKeyValue: string, days: number): string {
  const [year, month, day] = dateKeyValue.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return date.toISOString().slice(0, 10);
}
function localDateTimeToUtc(date: string, time: string, timeZone: string): Date {
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  const desired = Date.UTC(year, month - 1, day, hour, minute, 0);
  let guess = desired;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const seen = zonedParts(new Date(guess), timeZone);
    const represented = Date.UTC(seen.year, seen.month - 1, seen.day, seen.hour, seen.minute, seen.second);
    const delta = desired - represented;
    if (delta === 0) break;
    guess += delta;
  }
  return new Date(guess);
}

export function localDateKey(date: Date, timeZone: string): string {
  return dateKey(zonedParts(date, timeZone));
}
export function resolveWorkDate(date: Date, shift: ShiftRule): string {
  const parts = zonedParts(date, shift.timeZone);
  const today = dateKey(parts);
  const minuteOfDay = parts.hour * 60 + parts.minute;
  if (isOvernightShift(shift) && minuteOfDay <= timeMinutes(shift.endTime)) {
    return addDateDays(today, -1);
  }
  return today;
}

export function canAcceptPunch(lastEvent: AttendanceEventType | null, nextEvent: AttendanceEventType): boolean {
  if (lastEvent === null) return nextEvent === "IN";
  if (nextEvent === "IN") return false;
  if (nextEvent === "BREAK_START") return lastEvent === "IN" || lastEvent === "BREAK_END";
  if (nextEvent === "BREAK_END") return lastEvent === "BREAK_START";
  if (nextEvent === "OUT") return lastEvent === "IN" || lastEvent === "BREAK_END";
  return false;
}

export function calculateAttendanceMetrics(
  workDate: string,
  shift: ShiftRule,
  events: PunchLike[],
): AttendanceMetrics {
  const ordered = [...events].sort((a, b) => a.recordedAt.getTime() - b.recordedAt.getTime());
  const firstInEvent = ordered.find((event) => event.eventType === "IN");
  const lastOutEvent = [...ordered].reverse().find((event) => event.eventType === "OUT");
  const firstIn = firstInEvent?.recordedAt ?? null;
  const lastOut = lastOutEvent?.recordedAt ?? null;
  let activeBreakStart: Date | null = null;
  let totalBreakMilliseconds = 0;
  for (const event of ordered) {
    if (event.eventType === "BREAK_START") activeBreakStart = event.recordedAt;
    if (event.eventType === "BREAK_END" && activeBreakStart) {
      totalBreakMilliseconds += Math.max(0, event.recordedAt.getTime() - activeBreakStart.getTime());
      activeBreakStart = null;
    }
  }
  const breakMinutes = Math.floor(totalBreakMilliseconds / 60_000);
  if (!firstIn || !lastOut || lastOut < firstIn) {
    return { firstIn, lastOut, totalWorkMinutes: 0, breakMinutes, lateMinutes: 0, earlyLeaveMinutes: 0, overtimeMinutes: 0, status: "INCOMPLETE" };
  }
  const overnight = isOvernightShift(shift);
  const plannedStart = localDateTimeToUtc(workDate, shift.startTime, shift.timeZone);
  const plannedEndDate = overnight ? addDateDays(workDate, 1) : workDate;
  const plannedEnd = localDateTimeToUtc(plannedEndDate, shift.endTime, shift.timeZone);
  const expectedMinutes = Math.max(0, Math.floor((plannedEnd.getTime() - plannedStart.getTime()) / 60_000) - shift.breakMinutes);
  const worked = Math.max(0, Math.floor((lastOut.getTime() - firstIn.getTime()) / 60_000) - breakMinutes);
  const lateMinutes = Math.max(0, Math.floor((firstIn.getTime() - plannedStart.getTime()) / 60_000) - shift.graceMinutes);
  const earlyLeaveMinutes = Math.max(0, Math.floor((plannedEnd.getTime() - lastOut.getTime()) / 60_000));
  const overtimeMinutes = Math.max(0, Math.floor((lastOut.getTime() - plannedEnd.getTime()) / 60_000));
  return {
    firstIn, lastOut, totalWorkMinutes: worked, breakMinutes, lateMinutes,
    earlyLeaveMinutes, overtimeMinutes,
    status: worked < Math.floor(expectedMinutes / 2) ? "HALF_DAY" : "PRESENT",
  };
}

export function parseDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00.000Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
