import { authedFetch } from "./auth";

interface Envelope<T> { success: boolean; data: T; }
interface PageEnvelope<T> {
  success: boolean;
  data: T[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
}
export interface ComplianceItem {
  id: string;
  referenceCode: string;
  title: string;
  category: string;
  authority: string;
  description: string | null;
  requirement: string;
  frequency: string;
  riskLevel: string;
  dueDate: string | null;
  ownerId: string;
  owner: { id: string; firstName: string; lastName: string; email: string };
  status: string;
  evidenceFileAssetId: string | null;
  evidenceReference: string | null;
  submittedAt: string | null;
  reviewNote: string | null;
  reviewedBy?: { id: string; firstName: string; lastName: string } | null;
  approvedBy?: { id: string; firstName: string; lastName: string } | null;
  attestedAt: string | null;
  attestationNote: string | null;
  isOverdue: boolean;
  _count?: { events: number };
}
export interface ComplianceDashboard {
  total: number;
  overdue: number;
  dueWithin30Days: number;
  criticalOpenItems: number;
  byStatus: Record<string, number>;
}
export interface ComplianceEvent {
  id: string;
  fromStatus: string | null;
  toStatus: string;
  note: string | null;
  createdAt: string;
  changedBy: { id: string; firstName: string; lastName: string };
}
export async function getComplianceDashboard() {
  return (await authedFetch<Envelope<ComplianceDashboard>>("/compliance/dashboard")).data;
}
export async function listComplianceItems(filters: { status?: string; category?: string; riskLevel?: string; overdueOnly?: boolean; search?: string } = {}) {
  const query = new URLSearchParams({ page: "1", pageSize: "100" });
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== "") query.set(key, String(value));
  });
  const result = await authedFetch<PageEnvelope<ComplianceItem>>("/compliance?" + query.toString());
  return { items: result.data, ...result.meta };
}
export async function createComplianceItem(input: {
  referenceCode: string; title: string; category: string; authority: string; description?: string;
  requirement: string; frequency: string; riskLevel: string; dueDate?: string; ownerId: string; evidenceReference?: string;
}) {
  return (await authedFetch<Envelope<ComplianceItem>>("/compliance", { method: "POST", body: JSON.stringify(input) })).data;
}
export async function openComplianceItem(id: string) {
  return (await authedFetch<Envelope<ComplianceItem>>("/compliance/" + id + "/open", { method: "POST", body: JSON.stringify({}) })).data;
}
export async function submitComplianceItem(id: string, note: string) {
  return (await authedFetch<Envelope<ComplianceItem>>("/compliance/" + id + "/submit", { method: "POST", body: JSON.stringify({ note }) })).data;
}
export async function reviewComplianceItem(id: string, decision: "APPROVED" | "RETURNED", note: string) {
  return (await authedFetch<Envelope<ComplianceItem>>("/compliance/" + id + "/review", { method: "POST", body: JSON.stringify({ decision, note }) })).data;
}
export async function attestComplianceItem(id: string, note: string) {
  return (await authedFetch<Envelope<ComplianceItem>>("/compliance/" + id + "/attest", { method: "POST", body: JSON.stringify({ note }) })).data;
}
export async function waiveComplianceItem(id: string, note: string) {
  return (await authedFetch<Envelope<ComplianceItem>>("/compliance/" + id + "/waive", { method: "POST", body: JSON.stringify({ note }) })).data;
}
export async function closeComplianceItem(id: string, note: string) {
  return (await authedFetch<Envelope<ComplianceItem>>("/compliance/" + id + "/close", { method: "POST", body: JSON.stringify({ note }) })).data;
}
export async function listComplianceEvents(id: string) {
  return (await authedFetch<PageEnvelope<ComplianceEvent>>("/compliance/" + id + "/events?page=1&pageSize=100")).data;
}

export async function updateComplianceItem(id: string, input: { evidenceFileAssetId?: string | null }) {
  return (await authedFetch<Envelope<ComplianceItem>>("/compliance/" + id, {
    method: "PATCH", body: JSON.stringify(input),
  })).data;
}
export async function uploadComplianceEvidence(file: File, itemId: string): Promise<{ id: string; originalName: string }> {
  const body = new FormData();
  body.append("file", file);
  body.append("module", "compliance");
  body.append("referenceId", itemId);
  return (await authedFetch<Envelope<{ id: string; originalName: string }>>("/files", {
    method: "POST", body,
  })).data;
}
