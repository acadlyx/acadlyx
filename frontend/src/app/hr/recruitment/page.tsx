"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { Button, Card, EmptyState, ErrorState, LoadingState, PageContainer, PageHeader } from "@/components/ui/AcadlyxDesignSystem";
import { getCurrentUser } from "@/lib/auth";
import { EMPLOYMENT_TYPES } from "@/lib/hrApi";
import {
  APPLICANT_STAGES,
  REQUISITION_STATUSES,
  ApplicantStage,
  ApplicantStageEvent,
  RecruitmentApplicant,
  RecruitmentRequisition,
  RequisitionStatus,
  changeApplicantStage,
  createApplicant,
  createRequisition,
  listApplicantHistory,
  listApplicants,
  listRequisitions,
  updateRequisition,
} from "@/lib/hrRecruitmentApi";

const stageTone: Record<ApplicantStage, string> = {
  APPLIED: "bg-slate-100 text-slate-700",
  SCREENING: "bg-blue-50 text-blue-700",
  INTERVIEW: "bg-amber-50 text-amber-700",
  OFFERED: "bg-violet-50 text-violet-700",
  HIRED: "bg-emerald-50 text-emerald-700",
  REJECTED: "bg-rose-50 text-rose-700",
  WITHDRAWN: "bg-slate-100 text-slate-500",
};
const requisitionTone: Record<RequisitionStatus, string> = {
  DRAFT: "bg-slate-100 text-slate-700",
  OPEN: "bg-emerald-50 text-emerald-700",
  ON_HOLD: "bg-amber-50 text-amber-700",
  CLOSED: "bg-slate-100 text-slate-500",
};
const allowedNext: Record<ApplicantStage, ApplicantStage[]> = {
  APPLIED: ["SCREENING", "REJECTED", "WITHDRAWN"],
  SCREENING: ["INTERVIEW", "REJECTED", "WITHDRAWN"],
  INTERVIEW: ["OFFERED", "REJECTED", "WITHDRAWN"],
  OFFERED: ["HIRED", "REJECTED", "WITHDRAWN"],
  HIRED: [], REJECTED: [], WITHDRAWN: [],
};
const emptyRequisition = {
  title: "", description: "", requirements: "", employmentType: "FULL_TIME",
  openings: "1", location: "", closingDate: "",
};
const emptyApplicant = {
  firstName: "", lastName: "", email: "", phone: "", source: "MANUAL", coverNote: "",
};

export default function RecruitmentPage() {
  const [items, setItems] = useState<RecruitmentRequisition[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [applicants, setApplicants] = useState<RecruitmentApplicant[]>([]);
  const [selectedApplicant, setSelectedApplicant] = useState<RecruitmentApplicant | null>(null);
  const [history, setHistory] = useState<ApplicantStageEvent[]>([]);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingApplicants, setLoadingApplicants] = useState(false);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<RequisitionStatus | "">("");
  const [showRequisitionForm, setShowRequisitionForm] = useState(false);
  const [showApplicantForm, setShowApplicantForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [requisitionForm, setRequisitionForm] = useState(emptyRequisition);
  const [applicantForm, setApplicantForm] = useState(emptyApplicant);
  const canManage = permissions.includes("hr.recruitment.manage");
  const selected = useMemo(() => items.find((item) => item.id === selectedId) ?? null, [items, selectedId]);

  const loadRequisitions = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [result, current] = await Promise.all([
        listRequisitions({ page: 1, pageSize: 100, search: search || undefined, status: statusFilter || undefined }),
        getCurrentUser(),
      ]);
      setItems(result.items);
      setPermissions(current?.permissions ?? []);
      if (selectedId && !result.items.some((item) => item.id === selectedId)) {
        setSelectedId("");
        setApplicants([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load recruitment records");
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, selectedId]);

  const loadApplicants = useCallback(async (requisitionId: string) => {
    setLoadingApplicants(true);
    setActionError("");
    try {
      const result = await listApplicants(requisitionId, { page: 1, pageSize: 100 });
      setApplicants(result.items);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Unable to load applicants");
    } finally {
      setLoadingApplicants(false);
    }
  }, []);

  useEffect(() => { void loadRequisitions(); }, [loadRequisitions]);
  useEffect(() => { if (selectedId) void loadApplicants(selectedId); }, [selectedId, loadApplicants]);

  async function submitRequisition(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true); setActionError("");
    try {
      const row = await createRequisition({
        title: requisitionForm.title,
        description: requisitionForm.description,
        requirements: requisitionForm.requirements || undefined,
        employmentType: requisitionForm.employmentType,
        openings: Number(requisitionForm.openings),
        location: requisitionForm.location || undefined,
        closingDate: requisitionForm.closingDate || undefined,
      });
      setRequisitionForm(emptyRequisition);
      setShowRequisitionForm(false);
      await loadRequisitions();
      setSelectedId(row.id);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Unable to create requisition");
    } finally {
      setSaving(false);
    }
  }

  async function submitApplicant(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    setSaving(true); setActionError("");
    try {
      await createApplicant(selected.id, {
        firstName: applicantForm.firstName,
        lastName: applicantForm.lastName,
        email: applicantForm.email,
        phone: applicantForm.phone || undefined,
        source: applicantForm.source || undefined,
        coverNote: applicantForm.coverNote || undefined,
      });
      setApplicantForm(emptyApplicant);
      setShowApplicantForm(false);
      await loadApplicants(selected.id);
      await loadRequisitions();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Unable to add applicant");
    } finally {
      setSaving(false);
    }
  }

  async function publishOrChangeStatus(item: RecruitmentRequisition, next: RequisitionStatus) {
    setActionError("");
    try {
      await updateRequisition(item.id, { status: next });
      await loadRequisitions();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Unable to update requisition");
    }
  }

  async function moveApplicant(applicant: RecruitmentApplicant, next: ApplicantStage) {
    setActionError("");
    try {
      await changeApplicantStage(applicant.id, next);
      await loadApplicants(applicant.requisitionId);
      setSelectedApplicant(null);
      setHistory([]);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Unable to update applicant stage");
    }
  }

  async function showHistory(applicant: RecruitmentApplicant) {
    setSelectedApplicant(applicant);
    setHistory([]);
    setActionError("");
    try {
      setHistory(await listApplicantHistory(applicant.id));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Unable to load applicant history");
    }
  }

  return (
    <DashboardShell title="Recruitment" subtitle="Requisitions and candidate pipeline" allowedRoles={["HR"]}>
      <PageContainer className="space-y-5">
        <PageHeader
          title="Recruitment"
          breadcrumb={<><Link href="/hr" className="hover:underline">HR</Link><span className="mx-2 text-slate-400">/</span><span>Recruitment</span></>}
          actions={<Link href="/hr" className="acadlyx-button acadlyx-button-secondary">Employee records</Link>}
        />
        {error ? <ErrorState description={error} action={<Button variant="secondary" onClick={() => void loadRequisitions()}>Retry</Button>} /> : null}
        {actionError ? <ErrorState description={actionError} /> : null}

        <Card title="Open positions" action={canManage ? <Button onClick={() => setShowRequisitionForm((value) => !value)}>{showRequisitionForm ? "Close" : "New requisition"}</Button> : null}>
          {showRequisitionForm && canManage ? (
            <form onSubmit={submitRequisition} className="mb-6 grid gap-3 rounded-xl border border-slate-200 p-4 md:grid-cols-2">
              <label className="grid gap-1 text-sm md:col-span-2">Position title<input required minLength={3} maxLength={160} className="input" value={requisitionForm.title} onChange={(event) => setRequisitionForm({ ...requisitionForm, title: event.target.value })} /></label>
              <label className="grid gap-1 text-sm md:col-span-2">Description<textarea required minLength={10} maxLength={8000} rows={3} className="input" value={requisitionForm.description} onChange={(event) => setRequisitionForm({ ...requisitionForm, description: event.target.value })} /></label>
              <label className="grid gap-1 text-sm md:col-span-2">Requirements<textarea maxLength={8000} rows={2} className="input" value={requisitionForm.requirements} onChange={(event) => setRequisitionForm({ ...requisitionForm, requirements: event.target.value })} /></label>
              <label className="grid gap-1 text-sm">Employment type<select className="input" value={requisitionForm.employmentType} onChange={(event) => setRequisitionForm({ ...requisitionForm, employmentType: event.target.value })}>{EMPLOYMENT_TYPES.map((value) => <option key={value} value={value}>{value.replace("_", " ")}</option>)}</select></label>
              <label className="grid gap-1 text-sm">Openings<input type="number" min="1" max="500" required className="input" value={requisitionForm.openings} onChange={(event) => setRequisitionForm({ ...requisitionForm, openings: event.target.value })} /></label>
              <label className="grid gap-1 text-sm">Location<input maxLength={160} className="input" value={requisitionForm.location} onChange={(event) => setRequisitionForm({ ...requisitionForm, location: event.target.value })} /></label>
              <label className="grid gap-1 text-sm">Closing date<input type="date" className="input" value={requisitionForm.closingDate} onChange={(event) => setRequisitionForm({ ...requisitionForm, closingDate: event.target.value })} /></label>
              <div className="flex gap-2 md:col-span-2"><Button type="submit" loading={saving}>Save draft</Button><Button type="button" variant="secondary" onClick={() => setShowRequisitionForm(false)}>Cancel</Button></div>
            </form>
          ) : null}

          <div className="mb-4 flex flex-wrap gap-3">
            <input className="input min-w-56 flex-1" placeholder="Search positions" value={search} onChange={(event) => setSearch(event.target.value)} />
            <select className="input w-44" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as RequisitionStatus | "")}><option value="">All statuses</option>{REQUISITION_STATUSES.map((value) => <option key={value} value={value}>{value.replace("_", " ")}</option>)}</select>
          </div>
          {loading ? <LoadingState label="Loading recruitment records" /> : items.length === 0 ? <EmptyState title="No requisitions yet" description="Create a requisition to start tracking candidates." /> : (
            <div className="divide-y divide-slate-100">
              {items.map((item) => (
                <div key={item.id} className={"flex flex-col gap-3 py-4 md:flex-row md:items-center md:justify-between " + (selectedId === item.id ? "bg-slate-50 px-3" : "")}>
                  <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setSelectedId(item.id)}>
                    <span className="block font-semibold text-slate-900">{item.title}</span>
                    <span className="mt-1 block text-xs text-slate-500">{item.department?.name || "Institution-wide"} · {item.openings} opening(s) · {item._count.applicants} applicant(s)</span>
                  </button>
                  <div className="flex items-center gap-2">
                    <span className={"rounded-full px-2.5 py-1 text-xs font-semibold " + requisitionTone[item.status]}>{item.status.replace("_", " ")}</span>
                    {canManage && item.status === "DRAFT" ? <Button className="px-3 py-1.5 text-xs" onClick={() => void publishOrChangeStatus(item, "OPEN")}>Publish</Button> : null}
                    {canManage && item.status === "OPEN" ? <Button className="px-3 py-1.5 text-xs" variant="secondary" onClick={() => void publishOrChangeStatus(item, "ON_HOLD")}>Pause</Button> : null}
                    {canManage && item.status === "ON_HOLD" ? <Button className="px-3 py-1.5 text-xs" variant="secondary" onClick={() => void publishOrChangeStatus(item, "OPEN")}>Reopen</Button> : null}
                    {canManage && (item.status === "OPEN" || item.status === "ON_HOLD") ? <Button className="px-3 py-1.5 text-xs" variant="danger" onClick={() => void publishOrChangeStatus(item, "CLOSED")}>Close</Button> : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {selected ? (
          <Card title={"Applicants · " + selected.title} action={canManage && selected.status === "OPEN" ? <Button onClick={() => setShowApplicantForm((value) => !value)}>{showApplicantForm ? "Close" : "Add applicant"}</Button> : null}>
            {showApplicantForm && canManage && selected.status === "OPEN" ? (
              <form onSubmit={submitApplicant} className="mb-6 grid gap-3 rounded-xl border border-slate-200 p-4 md:grid-cols-2">
                <label className="grid gap-1 text-sm">First name<input required maxLength={100} className="input" value={applicantForm.firstName} onChange={(event) => setApplicantForm({ ...applicantForm, firstName: event.target.value })} /></label>
                <label className="grid gap-1 text-sm">Last name<input required maxLength={100} className="input" value={applicantForm.lastName} onChange={(event) => setApplicantForm({ ...applicantForm, lastName: event.target.value })} /></label>
                <label className="grid gap-1 text-sm">Email<input type="email" required maxLength={200} className="input" value={applicantForm.email} onChange={(event) => setApplicantForm({ ...applicantForm, email: event.target.value })} /></label>
                <label className="grid gap-1 text-sm">Phone<input maxLength={30} className="input" value={applicantForm.phone} onChange={(event) => setApplicantForm({ ...applicantForm, phone: event.target.value })} /></label>
                <label className="grid gap-1 text-sm">Source<input maxLength={80} className="input" value={applicantForm.source} onChange={(event) => setApplicantForm({ ...applicantForm, source: event.target.value })} /></label>
                <label className="grid gap-1 text-sm md:col-span-2">Cover note<textarea rows={2} maxLength={3000} className="input" value={applicantForm.coverNote} onChange={(event) => setApplicantForm({ ...applicantForm, coverNote: event.target.value })} /></label>
                <div className="flex gap-2 md:col-span-2"><Button type="submit" loading={saving}>Add applicant</Button><Button type="button" variant="secondary" onClick={() => setShowApplicantForm(false)}>Cancel</Button></div>
              </form>
            ) : null}
            {loadingApplicants ? <LoadingState label="Loading applicants" /> : applicants.length === 0 ? <EmptyState title="No applicants" description="Applications will appear here when candidates are added." /> : (
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead className="text-xs text-slate-500"><tr><th className="py-3 pr-4">Candidate</th><th className="py-3 pr-4">Contact</th><th className="py-3 pr-4">Stage</th><th className="py-3 pr-4">Next action</th><th className="py-3">History</th></tr></thead>
                  <tbody className="divide-y divide-slate-100">
                    {applicants.map((applicant) => (
                      <tr key={applicant.id}>
                        <td className="py-3 pr-4"><span className="font-medium text-slate-900">{applicant.firstName} {applicant.lastName}</span><span className="block text-xs text-slate-500">{applicant.source || "—"}</span></td>
                        <td className="py-3 pr-4"><span>{applicant.email}</span><span className="block text-xs text-slate-500">{applicant.phone || "—"}</span></td>
                        <td className="py-3 pr-4"><span className={"rounded-full px-2.5 py-1 text-xs font-semibold " + stageTone[applicant.status]}>{applicant.status}</span></td>
                        <td className="py-3 pr-4">{canManage && allowedNext[applicant.status].length ? <select aria-label={"Move " + applicant.firstName + " to a new stage"} className="input min-w-36" value="" onChange={(event) => { const next = event.target.value as ApplicantStage; if (next) void moveApplicant(applicant, next); }}><option value="">Move to…</option>{allowedNext[applicant.status].map((stage) => <option value={stage} key={stage}>{stage}</option>)}</select> : <span className="text-xs text-slate-400">No further stage</span>}</td>
                        <td className="py-3"><Button className="px-3 py-1.5 text-xs" variant="secondary" onClick={() => void showHistory(applicant)}>View history</Button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        ) : <Card><EmptyState title="Select a requisition" description="Choose a position above to review its applicant pipeline." /></Card>}

        {selectedApplicant ? (
          <Card title={"Stage history · " + selectedApplicant.firstName + " " + selectedApplicant.lastName} action={<Button variant="ghost" onClick={() => { setSelectedApplicant(null); setHistory([]); }}>Close</Button>}>
            {history.length ? <ol className="space-y-3">{history.map((event) => <li key={event.id} className="border-l-2 border-slate-200 pl-4"><p className="font-semibold text-slate-800">{event.fromStatus ? event.fromStatus + " → " : ""}{event.toStatus}</p><p className="text-xs text-slate-500">{new Date(event.createdAt).toLocaleString()} · {event.changedBy.firstName} {event.changedBy.lastName}</p>{event.note ? <p className="mt-1 text-sm text-slate-600">{event.note}</p> : null}</li>)}</ol> : <EmptyState title="No stage history" description="No recorded stage changes are available." />}
          </Card>
        ) : null}
      </PageContainer>
    </DashboardShell>
  );
}
