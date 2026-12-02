export const REQUISITION_STATUSES = ["DRAFT", "OPEN", "ON_HOLD", "CLOSED"] as const;
export type RequisitionStatus = typeof REQUISITION_STATUSES[number];

export const APPLICANT_STAGES = ["APPLIED", "SCREENING", "INTERVIEW", "OFFERED", "HIRED", "REJECTED", "WITHDRAWN"] as const;
export type ApplicantStage = typeof APPLICANT_STAGES[number];

const REQUISITION_TRANSITIONS: Record<RequisitionStatus, readonly RequisitionStatus[]> = {
  DRAFT: ["OPEN"],
  OPEN: ["ON_HOLD", "CLOSED"],
  ON_HOLD: ["OPEN", "CLOSED"],
  CLOSED: [],
};

const APPLICANT_TRANSITIONS: Record<ApplicantStage, readonly ApplicantStage[]> = {
  APPLIED: ["SCREENING", "REJECTED", "WITHDRAWN"],
  SCREENING: ["INTERVIEW", "REJECTED", "WITHDRAWN"],
  INTERVIEW: ["OFFERED", "REJECTED", "WITHDRAWN"],
  OFFERED: ["HIRED", "REJECTED", "WITHDRAWN"],
  HIRED: [],
  REJECTED: [],
  WITHDRAWN: [],
};

export function canTransitionRequisition(from: string, to: string): boolean {
  return Object.prototype.hasOwnProperty.call(REQUISITION_TRANSITIONS, from)
    && REQUISITION_TRANSITIONS[from as RequisitionStatus].includes(to as RequisitionStatus);
}

export function canTransitionApplicant(from: string, to: string): boolean {
  return Object.prototype.hasOwnProperty.call(APPLICANT_TRANSITIONS, from)
    && APPLICANT_TRANSITIONS[from as ApplicantStage].includes(to as ApplicantStage);
}
