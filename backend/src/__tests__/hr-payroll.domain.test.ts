import test from "node:test";
import assert from "node:assert/strict";
import { calculatePayroll, canTransitionPayrollRun, PayrollComponentInput, PayrollStatutoryRuleInput } from "../services/hrPayroll.domain";

const components: PayrollComponentInput[] = [
  { code: "BASIC", name: "Basic Pay", category: "EARNING", calculationType: "FIXED", amount: 30000, percentage: null, isTaxable: true },
  { code: "HRA", name: "House Rent Allowance", category: "EARNING", calculationType: "PERCENTAGE_OF_BASIC", amount: 0, percentage: 40, isTaxable: true },
  { code: "PROF_TAX", name: "Professional Tax", category: "DEDUCTION", calculationType: "FIXED", amount: 200, percentage: null, isTaxable: false },
];
const pf: PayrollStatutoryRuleInput = {
  code: "PF_EMPLOYER_EMPLOYEE", name: "Provident Fund", ruleType: "PF", contributionSide: "BOTH",
  calculationBase: "BASIC", ratePercent: 12, fixedAmount: null, calculationCap: null,
  isApplicable: true, verificationStatus: "VERIFIED",
};

test("calculates configured earnings and separates employee/employer statutory contributions", () => {
  const result = calculatePayroll(components, [pf]);
  assert.equal(result.basicAmount, 30000);
  assert.equal(result.grossAmount, 42000);
  assert.equal(result.employeeDeduction, 3800);
  assert.equal(result.employerContribution, 3600);
  assert.equal(result.netAmount, 38200);
  assert.equal(result.taxableGross, 42000);
  assert.equal(result.items.length, 5);
});

test("blocks applicable statutory rules until institution verification", () => {
  assert.throws(() => calculatePayroll(components, [{ ...pf, verificationStatus: "DRAFT" }]), /must be verified/);
});

test("does not assume or hard-code statutory rates", () => {
  const configured = calculatePayroll(components, [{ ...pf, ratePercent: 0, fixedAmount: 1250 }]);
  assert.equal(configured.employeeDeduction, 1450);
  assert.equal(configured.employerContribution, 1250);
});

test("requires exactly one positive fixed BASIC component", () => {
  assert.throws(() => calculatePayroll(components.filter((x) => x.code !== "BASIC"), []), /exactly one fixed BASIC/);
  assert.throws(() => calculatePayroll(components.map((x) => x.code === "BASIC" ? { ...x, amount: 0 } : x), []), /greater than zero/);
});

test("prevents circular percentage-of-gross earnings and deductions exceeding gross", () => {
  assert.throws(() => calculatePayroll([...components, {
    code: "BONUS", name: "Bonus", category: "EARNING", calculationType: "PERCENTAGE_OF_GROSS",
    amount: 0, percentage: 5, isTaxable: true,
  }], []), /circular/);
  assert.throws(() => calculatePayroll([...components, {
    code: "LOAN", name: "Loan Recovery", category: "DEDUCTION", calculationType: "FIXED",
    amount: 50000, percentage: null, isTaxable: false,
  }], []), /cannot exceed gross/);
});


test("TDS rules cannot create employer-side statutory contributions", () => {
  assert.throws(
    () => calculatePayroll(components, [{ ...pf, ruleType: "TDS", contributionSide: "BOTH" }]),
    /TDS rules must be configured as employee-side deductions only/,
  );
});

test("rejects ambiguous or invalid statutory calculation amounts", () => {
  assert.throws(() => calculatePayroll(components, [{ ...pf, ratePercent: 12, fixedAmount: 100 }]), /either a fixed amount or a percentage/);
  assert.throws(() => calculatePayroll(components, [{ ...pf, ratePercent: 101 }]), /between 0 and 100/);
  assert.throws(() => calculatePayroll(components, [{ ...pf, calculationCap: -1 }]), /finite and nonnegative/);
  assert.throws(() => calculatePayroll(components, [{ ...pf, ratePercent: 0, fixedAmount: null }]), /positive rate or a fixed amount/);
});


test("payroll run lifecycle only advances through review and payment", () => {
  assert.equal(canTransitionPayrollRun("DRAFT", "APPROVED"), true);
  assert.equal(canTransitionPayrollRun("DRAFT", "PAID"), false);
  assert.equal(canTransitionPayrollRun("APPROVED", "PAID"), true);
  assert.equal(canTransitionPayrollRun("PAID", "APPROVED"), false);
  assert.equal(canTransitionPayrollRun("REJECTED", "PAID"), false);
});