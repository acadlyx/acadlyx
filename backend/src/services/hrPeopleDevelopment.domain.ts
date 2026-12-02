export type TrainingStatus = "DRAFT" | "PUBLISHED" | "CLOSED" | "CANCELLED";
export type EnrollmentStatus = "REGISTERED" | "ATTENDED" | "COMPLETED" | "NOT_COMPLETED" | "CANCELLED";
export type AppraisalCycleStatus = "DRAFT" | "OPEN" | "CLOSED";
export type AppraisalStatus = "DRAFT" | "SELF_SUBMITTED" | "REVIEWED" | "ACKNOWLEDGED";
export type WorkloadStatus = "DRAFT" | "APPROVED" | "ARCHIVED";
export type BenefitStatus = "ACTIVE" | "EXPIRED" | "TERMINATED";

const TRAINING_TRANSITIONS: Record<TrainingStatus, readonly TrainingStatus[]> = {
  DRAFT: ["PUBLISHED", "CANCELLED"],
  PUBLISHED: ["CLOSED", "CANCELLED"],
  CLOSED: [],
  CANCELLED: [],
};
const ENROLLMENT_TRANSITIONS: Record<EnrollmentStatus, readonly EnrollmentStatus[]> = {
  REGISTERED: ["ATTENDED", "CANCELLED"],
  ATTENDED: ["COMPLETED", "NOT_COMPLETED"],
  COMPLETED: [],
  NOT_COMPLETED: [],
  CANCELLED: [],
};
const APPRAISAL_TRANSITIONS: Record<AppraisalStatus, readonly AppraisalStatus[]> = {
  DRAFT: ["SELF_SUBMITTED"],
  SELF_SUBMITTED: ["REVIEWED"],
  REVIEWED: ["ACKNOWLEDGED"],
  ACKNOWLEDGED: [],
};
const CYCLE_TRANSITIONS: Record<AppraisalCycleStatus, readonly AppraisalCycleStatus[]> = {
  DRAFT: ["OPEN", "CLOSED"],
  OPEN: ["CLOSED"],
  CLOSED: [],
};
const WORKLOAD_TRANSITIONS: Record<WorkloadStatus, readonly WorkloadStatus[]> = {
  DRAFT: ["APPROVED", "ARCHIVED"],
  APPROVED: ["ARCHIVED"],
  ARCHIVED: [],
};
const BENEFIT_TRANSITIONS: Record<BenefitStatus, readonly BenefitStatus[]> = {
  ACTIVE: ["EXPIRED", "TERMINATED"],
  EXPIRED: [],
  TERMINATED: [],
};

export function canTransitionTraining(from: string,to: string):boolean {
  return Object.prototype.hasOwnProperty.call(TRAINING_TRANSITIONS,from)
    && TRAINING_TRANSITIONS[from as TrainingStatus].includes(to as TrainingStatus);
}
export function canTransitionEnrollment(from:string,to:string):boolean {
  return Object.prototype.hasOwnProperty.call(ENROLLMENT_TRANSITIONS,from)
    && ENROLLMENT_TRANSITIONS[from as EnrollmentStatus].includes(to as EnrollmentStatus);
}
export function canTransitionAppraisal(from:string,to:string):boolean {
  return Object.prototype.hasOwnProperty.call(APPRAISAL_TRANSITIONS,from)
    && APPRAISAL_TRANSITIONS[from as AppraisalStatus].includes(to as AppraisalStatus);
}
export function canTransitionAppraisalCycle(from:string,to:string):boolean {
  return Object.prototype.hasOwnProperty.call(CYCLE_TRANSITIONS,from)
    && CYCLE_TRANSITIONS[from as AppraisalCycleStatus].includes(to as AppraisalCycleStatus);
}
export function canTransitionWorkload(from:string,to:string):boolean {
  return Object.prototype.hasOwnProperty.call(WORKLOAD_TRANSITIONS,from)
    && WORKLOAD_TRANSITIONS[from as WorkloadStatus].includes(to as WorkloadStatus);
}
export function canTransitionBenefit(from:string,to:string):boolean {
  return Object.prototype.hasOwnProperty.call(BENEFIT_TRANSITIONS,from)
    && BENEFIT_TRANSITIONS[from as BenefitStatus].includes(to as BenefitStatus);
}
export function calculateWeightedAppraisalScore(items:Array<{weightPercent:number; reviewerRating:number|null}>):number {
  if(!items.length || items.some(item=>item.reviewerRating===null || item.reviewerRating<1 || item.reviewerRating>5 || item.weightPercent<=0)) {
    throw new Error("Every appraisal KPI requires a reviewer rating from 1 to 5 and a positive weight");
  }
  const totalWeight=items.reduce((total,item)=>total+item.weightPercent,0);
  if(Math.abs(totalWeight-100)>0.01)throw new Error("Appraisal KPI weights must total 100 percent");
  const weighted=items.reduce((total,item)=>total+item.weightPercent*(item.reviewerRating??0),0);
  return Math.round((weighted/100)*20*100)/100;
}
