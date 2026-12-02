import test from "node:test";
import assert from "node:assert/strict";
import {
  getNormalBalance, isIndependentJournalApprover, isIndependentJournalPoster,
  validateDoubleEntryLines,
} from "../services/accounting.domain";

test("balanced journals use exact paise precision", () => {
  const result = validateDoubleEntryLines([
    { debit: "100.10", credit: "0" },
    { debit: "0", credit: "99.99" },
    { debit: "0", credit: "0.11" },
  ]);
  assert.deepEqual(result, { debitTotal: "100.10", creditTotal: "100.10" });
});

test("rejects unbalanced, empty-sided and over-precision journal entries", () => {
  assert.throws(() => validateDoubleEntryLines([
    { debit: "100", credit: "0" }, { debit: "0", credit: "99.99" },
  ]), /balance exactly/);
  assert.throws(() => validateDoubleEntryLines([
    { debit: "10", credit: "10" }, { debit: "0", credit: "20" },
  ]), /either a positive debit or a positive credit/);
  assert.throws(() => validateDoubleEntryLines([
    { debit: "0.001", credit: "0" }, { debit: "0", credit: "0.001" },
  ]), /at most two fraction digits/);
  assert.throws(() => validateDoubleEntryLines([
    { debit: "0", credit: "0" }, { debit: "1", credit: "0" },
  ]), /either a positive debit or a positive credit/);
});

test("journal approval and posting enforce independent actors", () => {
  assert.equal(isIndependentJournalApprover("creator","submitter","approver"), true);
  assert.equal(isIndependentJournalApprover("creator","submitter","creator"), false);
  assert.equal(isIndependentJournalApprover("creator","submitter","submitter"), false);
  assert.equal(isIndependentJournalPoster("creator","approver","poster"), true);
  assert.equal(isIndependentJournalPoster("creator","approver","creator"), false);
  assert.equal(isIndependentJournalPoster("creator","approver","approver"), false);
});

test("account normal balance follows the financial statement class", () => {
  assert.equal(getNormalBalance("ASSET"), "DEBIT");
  assert.equal(getNormalBalance("EXPENSE"), "DEBIT");
  assert.equal(getNormalBalance("LIABILITY"), "CREDIT");
  assert.equal(getNormalBalance("EQUITY"), "CREDIT");
  assert.equal(getNormalBalance("INCOME"), "CREDIT");
  assert.equal(getNormalBalance("UNKNOWN"), null);
});
