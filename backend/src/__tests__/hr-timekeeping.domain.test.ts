import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateAttendanceMetrics, canAcceptPunch, isOvernightShift, parseDateKey,
  resolveWorkDate, validateShiftRule,
} from "../services/hrTimekeeping.domain";

const dayShift = { startTime: "09:00", endTime: "17:00", timeZone: "Asia/Kolkata", graceMinutes: 10, breakMinutes: 30 };
const stamp = (value: string) => new Date(value);

test("validates shifts and IANA timezones", () => {
  assert.doesNotThrow(() => validateShiftRule(dayShift));
  assert.throws(() => validateShiftRule({ ...dayShift, startTime: "09:00", endTime: "09:00" }));
  assert.throws(() => validateShiftRule({ ...dayShift, timeZone: "Mars/Olympus" }));
  assert.throws(() => validateShiftRule({ ...dayShift, graceMinutes: 999 }));
});

test("supports overnight work dates in institution local time", () => {
  const night = { ...dayShift, startTime: "22:00", endTime: "06:00" };
  assert.equal(isOvernightShift(night), true);
  assert.equal(resolveWorkDate(stamp("2026-12-02T16:30:00.000Z"), night), "2026-12-02");
  assert.equal(resolveWorkDate(stamp("2026-12-03T00:30:00.000Z"), night), "2026-12-02");
});

test("enforces one in, paired breaks and one out per work date", () => {
  assert.equal(canAcceptPunch(null, "IN"), true);
  assert.equal(canAcceptPunch(null, "OUT"), false);
  assert.equal(canAcceptPunch("IN", "BREAK_START"), true);
  assert.equal(canAcceptPunch("BREAK_START", "BREAK_END"), true);
  assert.equal(canAcceptPunch("BREAK_END", "OUT"), true);
  assert.equal(canAcceptPunch("OUT", "IN"), false);
  assert.equal(canAcceptPunch("IN", "BREAK_END"), false);
});

test("calculates late, break, early leave and overtime in shift timezone", () => {
  const result = calculateAttendanceMetrics("2026-12-02", dayShift, [
    { eventType: "IN", recordedAt: stamp("2026-12-02T03:20:00.000Z") }, // 08:50 local
    { eventType: "BREAK_START", recordedAt: stamp("2026-12-02T07:00:00.000Z") },
    { eventType: "BREAK_END", recordedAt: stamp("2026-12-02T07:30:00.000Z") },
    { eventType: "OUT", recordedAt: stamp("2026-12-02T12:00:00.000Z") }, // 17:30 local
  ]);
  assert.equal(result.lateMinutes, 0);
  assert.equal(result.breakMinutes, 30);
  assert.equal(result.overtimeMinutes, 30);
  assert.equal(result.earlyLeaveMinutes, 0);
  assert.equal(result.status, "PRESENT");
});

test("calculates overnight overtime against next local date", () => {
  const night = { ...dayShift, startTime: "22:00", endTime: "06:00", timeZone: "Asia/Kolkata" };
  const result = calculateAttendanceMetrics("2026-12-02", night, [
    { eventType: "IN", recordedAt: stamp("2026-12-02T16:35:00.000Z") },
    { eventType: "OUT", recordedAt: stamp("2026-12-03T00:30:00.000Z") },
  ]);
  assert.equal(result.overtimeMinutes, 0);
  assert.equal(result.earlyLeaveMinutes, 0);
  assert.equal(result.status, "PRESENT");
});

test("rejects impossible calendar dates", () => {
  assert.equal(parseDateKey("2026-12-02"), true);
  assert.equal(parseDateKey("2026-02-30"), false);
  assert.equal(parseDateKey("not-a-date"), false);
});
