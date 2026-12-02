export type ExpenseStatus = "DRAFT" | "SUBMITTED" | "APPROVED" | "REJECTED" | "PAID" | "VOID";
export type AdvanceStatus = "PENDING" | "APPROVED" | "REJECTED" | "DISBURSED" | "PARTIALLY_REPAID" | "SETTLED" | "VOID";

const EXPENSE_TRANSITIONS: Record<ExpenseStatus, readonly ExpenseStatus[]> = {
  DRAFT: ["SUBMITTED", "VOID"],
  SUBMITTED: ["APPROVED", "REJECTED"],
  APPROVED: ["PAID"],
  REJECTED: [],
  PAID: [],
  VOID: [],
};
const ADVANCE_TRANSITIONS: Record<AdvanceStatus, readonly AdvanceStatus[]> = {
  PENDING: ["APPROVED", "REJECTED", "VOID"],
  APPROVED: ["DISBURSED", "VOID"],
  REJECTED: [],
  DISBURSED: ["PARTIALLY_REPAID", "SETTLED"],
  PARTIALLY_REPAID: ["PARTIALLY_REPAID", "SETTLED"],
  SETTLED: [],
  VOID: [],
};

export function canTransitionExpense(from: string, to: string): boolean {
  return Object.prototype.hasOwnProperty.call(EXPENSE_TRANSITIONS, from)
    && EXPENSE_TRANSITIONS[from as ExpenseStatus].includes(to as ExpenseStatus);
}
export function canTransitionAdvance(from: string, to: string): boolean {
  return Object.prototype.hasOwnProperty.call(ADVANCE_TRANSITIONS, from)
    && ADVANCE_TRANSITIONS[from as AdvanceStatus].includes(to as AdvanceStatus);
}
export function calculateAdvanceRepayment(outstanding: number, repayment: number): {
  repaidAmount: number; outstandingAmount: number; status: "PARTIALLY_REPAID" | "SETTLED";
} {
  if (!Number.isFinite(outstanding) || outstanding <= 0) throw new Error("Advance has no outstanding balance");
  if (!Number.isFinite(repayment) || repayment <= 0) throw new Error("Repayment amount must be greater than zero");
  const outstandingCents = Math.round(outstanding * 100);
  const repaymentCents = Math.round(repayment * 100);
  if (repaymentCents > outstandingCents) throw new Error("Repayment amount cannot exceed the outstanding balance");
  const remaining = outstandingCents - repaymentCents;
  return {
    repaidAmount: repaymentCents / 100,
    outstandingAmount: remaining / 100,
    status: remaining === 0 ? "SETTLED" : "PARTIALLY_REPAID",
  };
}
export function validateCurrencyCode(value: string): boolean {
  return /^[A-Z]{3}$/.test(value);
}
