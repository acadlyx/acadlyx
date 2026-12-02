import { authedFetch } from "./auth";
import { Employee, EmployeeListResult, listEmployees } from "./hrApi";

interface Envelope<T> { success: boolean; data: T; }
interface PageEnvelope<T> { success: boolean; data: T[]; meta: { page: number; pageSize: number; total: number; totalPages: number }; }
export interface HrUploadedFile { id: string; originalName: string; mimeType: string; size: number; }
export interface EmployeeDocumentRecord {
  id: string; employeeProfileId: string; title: string; category: string;
  issueDate: string | null; expiryDate: string | null; status: string;
  verificationNote: string | null;
  fileAsset: HrUploadedFile;
}
export interface OnboardingTaskRecord {
  id: string; employeeProfileId: string; title: string; description: string | null;
  isRequired: boolean; dueDate: string | null;
  status: "PENDING" | "IN_PROGRESS" | "COMPLETED" | "WAIVED";
  completionNote: string | null;
  assignedTo: { id: string; firstName: string; lastName: string } | null;
}
export interface PageResult<T> { items: T[]; total: number; page: number; pageSize: number; totalPages: number; }
function pageResult<T>(result: PageEnvelope<T>): PageResult<T> {
  return { items: result.data, ...result.meta };
}
export async function listHrEmployees(): Promise<Employee[]> {
  const result: EmployeeListResult = await listEmployees({ page: 1, pageSize: 100 });
  return result.items;
}
export async function uploadEmployeeFile(employeeId: string, file: File): Promise<HrUploadedFile> {
  const form = new FormData();
  form.append("file", file);
  form.append("module", "hr");
  form.append("referenceId", employeeId);
  const result = await authedFetch<Envelope<HrUploadedFile>>("/files", { method: "POST", body: form });
  return result.data;
}
export async function createEmployeeDocument(employeeId: string, input: {
  fileAssetId: string; title: string; category: string; issueDate?: string; expiryDate?: string;
}): Promise<EmployeeDocumentRecord> {
  const result = await authedFetch<Envelope<EmployeeDocumentRecord>>(
    "/hr/people/employees/" + employeeId + "/documents", { method: "POST", body: JSON.stringify(input) },
  );
  return result.data;
}
export async function listEmployeeDocuments(employeeId: string): Promise<PageResult<EmployeeDocumentRecord>> {
  return pageResult(await authedFetch<PageEnvelope<EmployeeDocumentRecord>>(
    "/hr/people/employees/" + employeeId + "/documents?page=1&pageSize=100",
  ));
}
export async function updateEmployeeDocumentStatus(
  id: string, status: "VERIFIED" | "REJECTED" | "ARCHIVED", note?: string,
): Promise<EmployeeDocumentRecord> {
  const result = await authedFetch<Envelope<EmployeeDocumentRecord>>(
    "/hr/people/documents/" + id + "/status", { method: "PATCH", body: JSON.stringify({ status, note }) },
  );
  return result.data;
}
export async function getEmployeeFileDelivery(fileId: string): Promise<{ id: string; url: string; originalName: string }> {
  const result = await authedFetch<Envelope<{ id: string; url: string; originalName: string }>>("/files/" + fileId);
  return result.data;
}
export async function listOnboardingTasks(employeeId: string): Promise<PageResult<OnboardingTaskRecord>> {
  return pageResult(await authedFetch<PageEnvelope<OnboardingTaskRecord>>(
    "/hr/people/employees/" + employeeId + "/onboarding?page=1&pageSize=100",
  ));
}
export async function createOnboardingTask(employeeId: string, input: {
  title: string; description?: string; isRequired: boolean; dueDate?: string;
}): Promise<OnboardingTaskRecord> {
  const result = await authedFetch<Envelope<OnboardingTaskRecord>>(
    "/hr/people/employees/" + employeeId + "/onboarding", { method: "POST", body: JSON.stringify(input) },
  );
  return result.data;
}
export async function updateOnboardingTask(id: string, input: {
  status?: OnboardingTaskRecord["status"]; completionNote?: string;
}): Promise<OnboardingTaskRecord> {
  const result = await authedFetch<Envelope<OnboardingTaskRecord>>(
    "/hr/people/onboarding/" + id, { method: "PATCH", body: JSON.stringify(input) },
  );
  return result.data;
}
