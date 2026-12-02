export type ComplianceStatus =
  | "DRAFT" | "OPEN" | "IN_REVIEW" | "APPROVED"
  | "COMPLIANT" | "RETURNED" | "WAIVED" | "CLOSED";

const TRANSITIONS: Record<ComplianceStatus, readonly ComplianceStatus[]> = {
  DRAFT: ["OPEN"],
  OPEN: ["IN_REVIEW", "WAIVED"],
  IN_REVIEW: ["APPROVED", "RETURNED", "WAIVED"],
  APPROVED: ["COMPLIANT", "WAIVED"],
  RETURNED: ["IN_REVIEW", "WAIVED"],
  COMPLIANT: ["CLOSED"],
  WAIVED: ["CLOSED"],
  CLOSED: [],
};

export function canTransitionComplianceStatus(from: string, to: string): boolean {
  return Object.prototype.hasOwnProperty.call(TRANSITIONS, from)
    && TRANSITIONS[from as ComplianceStatus].includes(to as ComplianceStatus);
}

export function isIndependentComplianceReviewer(
  creatorId: string,
  ownerId: string,
  reviewerId: string,
): boolean {
  return reviewerId !== creatorId && reviewerId !== ownerId;
}

export function isIndependentComplianceAttester(
  approverId: string | null,
  attesterId: string,
): boolean {
  return approverId !== attesterId;
}

export function isComplianceStatusTerminal(status: string): boolean {
  return status === "COMPLIANT" || status === "WAIVED" || status === "CLOSED";
}
