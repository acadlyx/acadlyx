import test from "node:test";
import assert from "node:assert/strict";
import {
  canTransitionComplianceStatus, isComplianceStatusTerminal,
  isIndependentComplianceAttester, isIndependentComplianceReviewer,
} from "../services/complianceRegister.domain";

test("compliance workflow permits only the documented state transitions", () => {
  assert.equal(canTransitionComplianceStatus("DRAFT","OPEN"), true);
  assert.equal(canTransitionComplianceStatus("OPEN","IN_REVIEW"), true);
  assert.equal(canTransitionComplianceStatus("IN_REVIEW","APPROVED"), true);
  assert.equal(canTransitionComplianceStatus("IN_REVIEW","RETURNED"), true);
  assert.equal(canTransitionComplianceStatus("APPROVED","COMPLIANT"), true);
  assert.equal(canTransitionComplianceStatus("COMPLIANT","CLOSED"), true);
  assert.equal(canTransitionComplianceStatus("CLOSED","OPEN"), false);
  assert.equal(canTransitionComplianceStatus("DRAFT","COMPLIANT"), false);
  assert.equal(canTransitionComplianceStatus("UNKNOWN","OPEN"), false);
});

test("the creator and assigned owner cannot perform the compliance review", () => {
  assert.equal(isIndependentComplianceReviewer("creator","owner","reviewer"), true);
  assert.equal(isIndependentComplianceReviewer("creator","owner","creator"), false);
  assert.equal(isIndependentComplianceReviewer("creator","owner","owner"), false);
});

test("the approver cannot submit the final compliance attestation", () => {
  assert.equal(isIndependentComplianceAttester("approver","owner"), true);
  assert.equal(isIndependentComplianceAttester("approver","approver"), false);
  assert.equal(isIndependentComplianceAttester(null,"owner"), true);
});

test("compliant and waived items are terminal until closure", () => {
  assert.equal(isComplianceStatusTerminal("COMPLIANT"), true);
  assert.equal(isComplianceStatusTerminal("WAIVED"), true);
  assert.equal(isComplianceStatusTerminal("CLOSED"), true);
  assert.equal(isComplianceStatusTerminal("APPROVED"), false);
});
