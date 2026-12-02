import { authedFetch } from "./auth";

interface Envelope<T> { success: boolean; data: T; }
interface PageEnvelope<T> {
  success: boolean;
  data: T[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
}
export interface PageResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}
function pageResult<T>(value: PageEnvelope<T>): PageResult<T> {
  return { items: value.data, ...value.meta };
}
const pageQuery = "?page=1&pageSize=100";

export interface TrainingProgram {
  id: string;
  code: string;
  title: string;
  programType: "FDP" | "WORKSHOP" | "SEMINAR" | "WEBINAR" | "CERTIFICATION" | "OTHER";
  provider: string | null;
  description: string | null;
  deliveryMode: "ONSITE" | "ONLINE" | "HYBRID";
  venue: string | null;
  startDate: string;
  endDate: string;
  durationHours: string | number;
  capacity: number | null;
  status: "DRAFT" | "PUBLISHED" | "CLOSED" | "CANCELLED";
  _count?: { enrollments: number };
}
export interface TrainingEnrollment {
  id: string;
  status: "REGISTERED" | "ATTENDED" | "COMPLETED" | "NOT_COMPLETED" | "CANCELLED";
  attendancePercent: string | number | null;
  certificateReference: string | null;
  completionDate: string | null;
  program: TrainingProgram;
}
export interface AppraisalCycle {
  id: string;
  name: string;
  periodStart: string;
  periodEnd: string;
  dueDate: string | null;
  status: "DRAFT" | "OPEN" | "CLOSED";
  _count?: { appraisals: number };
}
export interface AppraisalKpi {
  id: string;
  code: string;
  title: string;
  description: string | null;
  weightPercent: string | number;
  selfRating: number | null;
  reviewerRating: number | null;
  reviewerComment: string | null;
}
export interface EmployeeAppraisal {
  id: string;
  status: "DRAFT" | "SELF_SUBMITTED" | "REVIEWED" | "ACKNOWLEDGED";
  selfSummary: string | null;
  managerSummary: string | null;
  overallScore: string | number | null;
  cycle: { name: string; periodStart: string; periodEnd: string; dueDate: string | null };
  employeeProfile?: { id: string; employeeCode: string; designation: string; user: { firstName: string; lastName: string }; department?: { name: string } | null };
  reviewer?: { id: string; firstName: string; lastName: string };
  kpis: AppraisalKpi[];
}
export interface WorkloadPlan {
  id: string;
  periodStart: string;
  periodEnd: string;
  teachingHours: string | number;
  labHours: string | number;
  researchHours: string | number;
  mentoringHours: string | number;
  administrativeHours: string | number;
  status: "DRAFT" | "APPROVED" | "ARCHIVED";
  notes: string | null;
  employeeProfile?: { id: string; employeeCode: string; designation: string; user: { firstName: string; lastName: string }; department?: { name: string } | null };
}
export interface BenefitEnrollment {
  id: string;
  benefitType: "HEALTH_INSURANCE" | "LIFE_INSURANCE" | "ACCIDENT" | "RETIREMENT" | "OTHER";
  provider: string;
  planName: string;
  maskedPolicyReference: string | null;
  coverageAmount: string | number | null;
  annualPremium: string | number | null;
  currency: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  status: "ACTIVE" | "EXPIRED" | "TERMINATED";
  notes: string | null;
  employeeProfile?: { id: string; employeeCode: string; designation: string; user: { firstName: string; lastName: string }; department?: { name: string } | null };
}

export async function listTrainingPrograms(): Promise<TrainingProgram[]> {
  return (await authedFetch<Envelope<TrainingProgram[]>>("/hr/people-development/training/programs")).data;
}
export async function listAvailableTrainingPrograms(): Promise<TrainingProgram[]> {
  return (await authedFetch<Envelope<TrainingProgram[]>>("/hr/people-development/training/available")).data;
}
export async function createTrainingProgram(input: {
  code: string; title: string; programType: TrainingProgram["programType"];
  provider?: string; description?: string; deliveryMode: TrainingProgram["deliveryMode"];
  venue?: string; startDate: string; endDate: string; durationHours: number; capacity?: number;
}): Promise<TrainingProgram> {
  return (await authedFetch<Envelope<TrainingProgram>>("/hr/people-development/training/programs", {
    method: "POST", body: JSON.stringify(input),
  })).data;
}
export async function changeTrainingProgramStatus(id: string, status: "PUBLISHED" | "CLOSED" | "CANCELLED"): Promise<TrainingProgram> {
  return (await authedFetch<Envelope<TrainingProgram>>("/hr/people-development/training/programs/" + id + "/status", {
    method: "PATCH", body: JSON.stringify({ status }),
  })).data;
}
export async function enrollOwnInTraining(id: string): Promise<TrainingEnrollment> {
  return (await authedFetch<Envelope<TrainingEnrollment>>("/hr/people-development/training/programs/" + id + "/enroll", {
    method: "POST", body: JSON.stringify({}),
  })).data;
}
export async function listOwnTrainingEnrollments(): Promise<PageResult<TrainingEnrollment>> {
  return pageResult(await authedFetch<PageEnvelope<TrainingEnrollment>>("/hr/people-development/training/me" + pageQuery));
}
export async function createAppraisalCycle(input: {
  name: string; periodStart: string; periodEnd: string; dueDate?: string;
}): Promise<AppraisalCycle> {
  return (await authedFetch<Envelope<AppraisalCycle>>("/hr/people-development/appraisal-cycles", {
    method: "POST", body: JSON.stringify(input),
  })).data;
}
export async function changeAppraisalCycleStatus(id: string, status: "OPEN" | "CLOSED"): Promise<AppraisalCycle> {
  return (await authedFetch<Envelope<AppraisalCycle>>("/hr/people-development/appraisal-cycles/" + id + "/status", {
    method: "PATCH", body: JSON.stringify({ status }),
  })).data;
}
export async function listAppraisalCycles(): Promise<AppraisalCycle[]> {
  return (await authedFetch<Envelope<AppraisalCycle[]>>("/hr/people-development/appraisal-cycles")).data;
}
export async function listOwnAppraisals(): Promise<PageResult<EmployeeAppraisal>> {
  return pageResult(await authedFetch<PageEnvelope<EmployeeAppraisal>>("/hr/people-development/appraisals/me" + pageQuery));
}
export async function listAppraisals(): Promise<PageResult<EmployeeAppraisal>> {
  return pageResult(await authedFetch<PageEnvelope<EmployeeAppraisal>>("/hr/people-development/appraisals" + pageQuery));
}
export async function listOwnWorkloadPlans(): Promise<PageResult<WorkloadPlan>> {
  return pageResult(await authedFetch<PageEnvelope<WorkloadPlan>>("/hr/people-development/workload/me" + pageQuery));
}
export async function listWorkloadPlans(): Promise<PageResult<WorkloadPlan>> {
  return pageResult(await authedFetch<PageEnvelope<WorkloadPlan>>("/hr/people-development/workload" + pageQuery));
}
export async function listOwnBenefits(): Promise<PageResult<BenefitEnrollment>> {
  return pageResult(await authedFetch<PageEnvelope<BenefitEnrollment>>("/hr/people-development/benefits/me" + pageQuery));
}
export async function listBenefits(): Promise<PageResult<BenefitEnrollment>> {
  return pageResult(await authedFetch<PageEnvelope<BenefitEnrollment>>("/hr/people-development/benefits" + pageQuery));
}
