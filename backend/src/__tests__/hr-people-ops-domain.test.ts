import test from "node:test";
import assert from "node:assert/strict";
import { canTransitionOnboardingTask } from "../services/hrPeopleOps.domain";

test("onboarding tasks move forward through a controlled lifecycle", () => {
  assert.equal(canTransitionOnboardingTask("PENDING", "IN_PROGRESS"), true);
  assert.equal(canTransitionOnboardingTask("PENDING", "COMPLETED"), true);
  assert.equal(canTransitionOnboardingTask("PENDING", "WAIVED"), true);
  assert.equal(canTransitionOnboardingTask("IN_PROGRESS", "COMPLETED"), true);
  assert.equal(canTransitionOnboardingTask("COMPLETED", "PENDING"), false);
  assert.equal(canTransitionOnboardingTask("WAIVED", "IN_PROGRESS"), false);
  assert.equal(canTransitionOnboardingTask("UNKNOWN", "COMPLETED"), false);
});
