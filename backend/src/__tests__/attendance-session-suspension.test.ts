import assert from "node:assert/strict";
import test from "node:test";

import { updateSuspensionSchema } from "../validators/attendanceSession.validators";

test("suspending a class requires a reason", () => {
  assert.equal(updateSuspensionSchema.safeParse({ isSuspended: true }).success, false);
});

test("suspending a class accepts a short non-empty reason", () => {
  assert.equal(
    updateSuspensionSchema.safeParse({
      isSuspended: true,
      reason: "Institution holiday",
    }).success,
    true
  );
});

test("resuming a class does not require a reason", () => {
  assert.equal(updateSuspensionSchema.safeParse({ isSuspended: false }).success, true);
});

test("suspension reason must not be shorter than three characters", () => {
  assert.equal(
    updateSuspensionSchema.safeParse({ isSuspended: true, reason: "  no " }).success,
    false
  );
});
