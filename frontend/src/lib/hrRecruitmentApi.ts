import { authedFetch } from "./auth";

interface Envelope<T> { success: boolean; data: T; }
interface PageEnvelope<T> {
  success: boolean;
  data: T[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
}
export const REQUISITION_STATUSES = ["DRAFT", "OPEN", "ON_HOLD", "CLOSED"] as const;
export const APPLICANT_STAGES = ["APPLIED", "SCREENING", "INTERVIEW", "OFFERED", "HIRED", "REJECTED", "WITHDRAWN"] as const;
export type RequisitionStatus = (typeof REQUISITION_STATUSES)[number];
export type ApplicantStage = (typeof APPLICANT_STAGES)[number];

export interface RecruitmentRequisition {
  id: string;
  title: string;
  description: string;
  requirements: string | null;
  employmentType: string;
  openings: number;
  location: string | null;
  status: RequisitionStatus;
  openDate: string | null;
  closingDate: string | null;
  createdAt: string;
  department: { id: string; name: string; code: string } | null;
  _count: { applicants: number };
}
export interface RecruitmentApplicant {
  id: string;
  requisitionId: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  source: string | null;
  coverNote: string | null;
  status: ApplicantStage;
  createdAt: string;
  requisition: { id: string; title: string; departmentId: string | null };
}
export interface ApplicantStageEvent {
  id: string;
  fromStatus: string | null;
  toStatus: ApplicantStage;
  note: string | null;
  createdAt: string;
  changedBy: { id: string; firstName: string; lastName: string };
}
export interface PageResult<T> {
  items: T[];
  total: number;
  totalPages: number;
  page: number;
  pageSize: number;
}
export interface RequisitionInput {
  title: string;
  description: string;
  requirements?: string;
  employmentType: string;
  openings: number;
  departmentId?: string | null;
  location?: string;
  closingDate?: string;
}
export interface ApplicantInput {
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  source?: string;
  coverNote?: string;
}
function queryString(params: Record<string, string | number | undefined>) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") query.set(key, String(value));
  }
  const value = query.toString();
  return value ? "?" + value : "";
}
function pageResult<T>(response: PageEnvelope<T>): PageResult<T> {
  return { items: response.data, ...response.meta };
}
export async function listRequisitions(params: { page?: number; pageSize?: number; status?: RequisitionStatus; departmentId?: string; search?: string } = {}) {
  const response = await authedFetch<PageEnvelope<RecruitmentRequisition>>(
    "/hr/recruitment/requisitions" + queryString(params),
  );
  return pageResult(response);
}
export async function createRequisition(input: RequisitionInput) {
  const response = await authedFetch<Envelope<RecruitmentRequisition>>("/hr/recruitment/requisitions", {
    method: "POST", body: JSON.stringify(input),
  });
  return response.data;
}
export async function updateRequisition(id: string, input: Partial<RequisitionInput> & { status?: RequisitionStatus }) {
  const response = await authedFetch<Envelope<RecruitmentRequisition>>("/hr/recruitment/requisitions/" + id, {
    method: "PATCH", body: JSON.stringify(input),
  });
  return response.data;
}
export async function listApplicants(requisitionId: string, params: { page?: number; pageSize?: number; status?: ApplicantStage; search?: string } = {}) {
  const response = await authedFetch<PageEnvelope<RecruitmentApplicant>>(
    "/hr/recruitment/requisitions/" + requisitionId + "/applicants" + queryString(params),
  );
  return pageResult(response);
}
export async function createApplicant(requisitionId: string, input: ApplicantInput) {
  const response = await authedFetch<Envelope<RecruitmentApplicant>>(
    "/hr/recruitment/requisitions/" + requisitionId + "/applicants",
    { method: "POST", body: JSON.stringify(input) },
  );
  return response.data;
}
export async function changeApplicantStage(id: string, status: ApplicantStage, note?: string) {
  const response = await authedFetch<Envelope<RecruitmentApplicant>>(
    "/hr/recruitment/applicants/" + id + "/stage",
    { method: "POST", body: JSON.stringify({ status, note }) },
  );
  return response.data;
}
export async function listApplicantHistory(id: string) {
  const response = await authedFetch<Envelope<ApplicantStageEvent[]>>(
    "/hr/recruitment/applicants/" + id + "/history",
  );
  return response.data;
}
