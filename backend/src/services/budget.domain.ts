export interface BudgetAllocationInput { accountId: string; allocatedAmount: string; reserveAmount?: string; }
const moneyPattern = /^\d{1,16}(?:\.\d{1,2})?$/;
function minorUnits(value: string): bigint {
  if (!moneyPattern.test(value)) throw new Error("Budget amounts must be decimal values with at most two fraction digits");
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole) * 100n + BigInt((fraction + "00").slice(0, 2));
}
export function validateBudgetAllocations(lines: BudgetAllocationInput[]) {
  if (lines.length < 1 || lines.length > 300) throw new Error("A budget requires between 1 and 300 account allocations");
  const accounts = new Set<string>();
  let allocatedTotal = 0n;
  let reserveTotal = 0n;
  for (const line of lines) {
    if (!line.accountId || accounts.has(line.accountId)) throw new Error("Each expense account must appear only once in a budget");
    accounts.add(line.accountId);
    const allocated = minorUnits(line.allocatedAmount);
    const reserve = minorUnits(line.reserveAmount ?? "0");
    if (allocated <= 0n) throw new Error("Budget allocation must be greater than zero");
    if (reserve < 0n || reserve > allocated) throw new Error("Reserve amount must be nonnegative and cannot exceed the allocation");
    allocatedTotal += allocated;
    reserveTotal += reserve;
  }
  return {
    allocatedTotal: (allocatedTotal / 100n).toString() + "." + (allocatedTotal % 100n).toString().padStart(2, "0"),
    reserveTotal: (reserveTotal / 100n).toString() + "." + (reserveTotal % 100n).toString().padStart(2, "0"),
  };
}
const transitions: Record<string, readonly string[]> = {
  DRAFT: ["PENDING_APPROVAL"],
  RETURNED: ["PENDING_APPROVAL"],
  PENDING_APPROVAL: ["APPROVED", "RETURNED"],
  APPROVED: ["ACTIVE"],
  ACTIVE: ["CLOSED"],
  CLOSED: [],
};
export function canTransitionBudget(from: string, to: string) {
  return transitions[from]?.includes(to) ?? false;
}
export function isIndependentBudgetApprover(creatorId: string, submitterId: string | null, actorId: string) {
  return creatorId !== actorId && submitterId !== actorId;
}
export function isIndependentBudgetActivator(creatorId: string, approverId: string | null, actorId: string) {
  return creatorId !== actorId && approverId !== actorId;
}
