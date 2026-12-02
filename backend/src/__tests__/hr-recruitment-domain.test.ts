import test from "node:test";
import assert from "node:assert/strict";
import { canTransitionApplicant, canTransitionRequisition } from "../services/hrRecruitment.domain";

test("requisition lifecycle allows opening, pausing, resuming and closing only", () => {
  assert.equal(canTransitionRequisition("DRAFT", "OPEN"), true);
  assert.equal(canTransitionRequisition("OPEN", "ON_HOLD"), true);
  assert.equal(canTransitionRequisition("ON_HOLD", "OPEN"), true);
  assert.equal(canTransitionRequisition("OPEN", "CLOSED"), true);
  assert.equal(canTransitionRequisition("CLOSED", "OPEN"), false);
  assert.equal(canTransitionRequisition("DRAFT", "CLOSED"), false);
});

test("applicant lifecycle rejects skipped or terminal stage transitions", () => {
  assert.equal(canTransitionApplicant("APPLIED", "SCREENING"), true);
  assert.equal(canTransitionApplicant("SCREENING", "INTERVIEW"), true);
  assert.equal(canTransitionApplicant("INTERVIEW", "OFFERED"), true);
  assert.equal(canTransitionApplicant("OFFERED", "HIRED"), true);
  assert.equal(canTransitionApplicant("APPLIED", "HIRED"), false);
  assert.equal(canTransitionApplicant("HIRED", "REJECTED"), false);
  assert.equal(canTransitionApplicant("REJECTED", "SCREENING"), false);
});

test("unknown applicant and requisition states fail closed", () => {
  assert.equal(canTransitionApplicant("UNKNOWN", "HIRED"), false);
  assert.equal(canTransitionRequisition("UNKNOWN", "OPEN"), false);
});
