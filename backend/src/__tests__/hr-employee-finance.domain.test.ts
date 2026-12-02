import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateAdvanceRepayment, canTransitionAdvance, canTransitionExpense, validateCurrencyCode,
} from "../services/hrEmployeeFinance.domain";

test("expense claims enforce submission, review and payment order", () => {
  assert.equal(canTransitionExpense("DRAFT", "SUBMITTED"), true);
  assert.equal(canTransitionExpense("SUBMITTED", "APPROVED"), true);
  assert.equal(canTransitionExpense("SUBMITTED", "REJECTED"), true);
  assert.equal(canTransitionExpense("APPROVED", "PAID"), true);
  assert.equal(canTransitionExpense("DRAFT", "PAID"), false);
  assert.equal(canTransitionExpense("REJECTED", "PAID"), false);
  assert.equal(canTransitionExpense("PAID", "APPROVED"), false);
});
test("advances require approval and disbursement before recovery", () => {
  assert.equal(canTransitionAdvance("PENDING", "APPROVED"), true);
  assert.equal(canTransitionAdvance("APPROVED", "DISBURSED"), true);
  assert.equal(canTransitionAdvance("DISBURSED", "PARTIALLY_REPAID"), true);
  assert.equal(canTransitionAdvance("PARTIALLY_REPAID", "SETTLED"), true);
  assert.equal(canTransitionAdvance("PENDING", "DISBURSED"), false);
  assert.equal(canTransitionAdvance("APPROVED", "SETTLED"), false);
  assert.equal(canTransitionAdvance("SETTLED", "PARTIALLY_REPAID"), false);
});
test("advance recovery is bounded and settles precisely at zero", () => {
  assert.deepEqual(calculateAdvanceRepayment(1000, 250), {
    repaidAmount: 250, outstandingAmount: 750, status: "PARTIALLY_REPAID",
  });
  assert.deepEqual(calculateAdvanceRepayment(250, 250), {
    repaidAmount: 250, outstandingAmount: 0, status: "SETTLED",
  });
  assert.throws(() => calculateAdvanceRepayment(100, 101), /cannot exceed/);
  assert.throws(() => calculateAdvanceRepayment(0, 1), /no outstanding/);
});
test("currency codes must be ISO-style three uppercase letters", () => {
  assert.equal(validateCurrencyCode("INR"), true);
  assert.equal(validateCurrencyCode("USD"), true);
  assert.equal(validateCurrencyCode("inr"), false);
  assert.equal(validateCurrencyCode("US"), false);
});
