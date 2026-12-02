"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { AuthRequiredError, authedFetch, HttpRequestError } from "@/lib/auth";
import { DashboardShell } from "@/components/dashboard/DashboardShell";

type Student = { id: string; firstName: string; lastName: string; idNumber?: string | null; email?: string };
type Condition = { key: string; passed: boolean; explanation?: string };
type Eligibility = {
  eligible: boolean; reasons: string[]; studentId: string; seasonId?: string | null;
  evaluatedAt?: string; policyVersion?: string; sourceVersion?: string; overrideApplied?: boolean; overrideId?: string | null;
  criteriaEvaluated?: Condition[]; passedConditions?: Condition[]; failedConditions?: Condition[];
};
type EligibilityHistory = {
  decisions: Array<{ id: string; eligible: boolean; overrideApplied: boolean; policyVersion: string; evaluatedAt: string; reasons: unknown }>;
  overrides: Array<{
    id: string; reason: string; policyVersion: string; createdAt: string; revokedAt: string | null; revocationReason: string | null;
    createdBy: { firstName: string; lastName: string }; revokedBy: { firstName: string; lastName: string } | null;
  }>;
};
const nonOverrideable = new Set(["active_enrollment", "placement_season", "campus", "not_already_applied", "drive_open", "application_deadline"]);

export default function PlacementDriveEligibilityPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const driveId = params.id;
  const [students, setStudents] = useState<Student[]>([]);
  const [studentId, setStudentId] = useState("");
  const [result, setResult] = useState<Eligibility | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [history, setHistory] = useState<EligibilityHistory | null>(null);
  const [overrideReason, setOverrideReason] = useState("");
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await authedFetch<{ data: Student[] }>("/placements/students?page=1&pageSize=100");
      setStudents(response.data || []);
    } catch (cause) {
      if (cause instanceof AuthRequiredError) { router.replace("/login"); return; }
      setError(cause instanceof HttpRequestError ? cause.message : "Unable to load authorized students.");
    } finally { setLoading(false); }
  }, [router]);

  useEffect(() => { void load(); }, [load]);

  async function check() {
    if (!studentId) { setError("Select a student to check eligibility."); return; }
    setChecking(true);
    setError("");
    setResult(null);
    try {
      const [response, historyResponse] = await Promise.all([
        authedFetch<{ data: Eligibility }>(`/placements/drives/${encodeURIComponent(driveId)}/eligibility?studentId=${encodeURIComponent(studentId)}`),
        authedFetch<{ data: EligibilityHistory }>(`/placements/drives/${encodeURIComponent(driveId)}/eligibility/${encodeURIComponent(studentId)}/history`),
      ]);
      setResult(response.data);
      setHistory(historyResponse.data);
    } catch (cause) {
      if (cause instanceof AuthRequiredError) router.replace("/login");
      else setError(cause instanceof HttpRequestError ? cause.message : "Unable to evaluate drive eligibility.");
    } finally { setChecking(false); }
  }

  async function approveOverride() {
    if (!studentId || !overrideReason.trim()) {
      setError("Enter a reason for the eligibility exception.");
      return;
    }
    setBusy("override");
    setError("");
    try {
      const response = await authedFetch<{ data: { eligibility: Eligibility } }>(
        `/placements/drives/${encodeURIComponent(driveId)}/eligibility/${encodeURIComponent(studentId)}/override`,
        { method: "POST", body: JSON.stringify({ reason: overrideReason }) },
      );
      setResult(response.data.eligibility);
      setOverrideReason("");
      const historyResponse = await authedFetch<{ data: EligibilityHistory }>(
        `/placements/drives/${encodeURIComponent(driveId)}/eligibility/${encodeURIComponent(studentId)}/history`,
      );
      setHistory(historyResponse.data);
    } catch (cause) {
      if (cause instanceof AuthRequiredError) router.replace("/login");
      else setError(cause instanceof HttpRequestError ? cause.message : "Unable to approve eligibility exception.");
    } finally {
      setBusy("");
    }
  }

  async function revokeOverride(overrideId: string) {
    const reason = window.prompt("Enter the reason for revoking this eligibility exception:");
    if (!reason?.trim()) return;
    setBusy("revoke:" + overrideId);
    setError("");
    try {
      const response = await authedFetch<{ data: { eligibility: Eligibility } }>(
        "/placements/eligibility-overrides/" + encodeURIComponent(overrideId) + "/revoke",
        { method: "POST", body: JSON.stringify({ reason }) },
      );
      setResult(response.data.eligibility);
      const historyResponse = await authedFetch<{ data: EligibilityHistory }>(
        `/placements/drives/${encodeURIComponent(driveId)}/eligibility/${encodeURIComponent(studentId)}/history`,
      );
      setHistory(historyResponse.data);
    } catch (cause) {
      if (cause instanceof AuthRequiredError) router.replace("/login");
      else setError(cause instanceof HttpRequestError ? cause.message : "Unable to revoke eligibility exception.");
    } finally {
      setBusy("");
    }
  }

  const canOverride = Boolean(result && !result.eligible && result.failedConditions?.length &&
    result.failedConditions.every((condition) => !nonOverrideable.has(condition.key)));
  const activeOverrides = history?.overrides.filter((item) => !item.revokedAt) ?? [];

  return (
    <DashboardShell title="Drive Eligibility Review" subtitle="Evaluate an individual student against the drive's authoritative enrollment, academic and skills criteria." allowedRoles={["PLACEMENT"]}>
      <div className="mx-auto max-w-4xl space-y-5">
        {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}
        <section className="space-y-4 rounded-2xl border bg-white p-6">
          <label className="flex flex-col gap-2 text-sm font-semibold text-slate-700">Student within your authorized placement scope
            <select value={studentId} onChange={e => { setStudentId(e.target.value); setResult(null); }} disabled={loading} className="rounded-xl border bg-white px-4 py-3 font-normal"><option value="">Select student</option>{students.map(s => <option key={s.id} value={s.id}>{s.firstName} {s.lastName}{s.idNumber ? " · " + s.idNumber : ""}{s.email ? " · " + s.email : ""}</option>)}</select>
          </label>
          <p className="text-xs leading-5 text-slate-500">The backend calculates eligibility from active enrollment, campus/programme/department/batch/semester restrictions, deadline and drive status, authoritative academic snapshot, and recorded placement skills. Missing academic evidence is not treated as a pass.</p>
          <div className="flex flex-wrap gap-2"><button type="button" onClick={() => void check()} disabled={checking || loading || !studentId} className="rounded-xl bg-emerald-700 px-5 py-3 text-sm font-black text-white disabled:opacity-50">{checking ? "Checking…" : "Check eligibility"}</button><button type="button" onClick={() => router.push("/placements/drives")} className="rounded-xl border px-5 py-3 text-sm font-bold">Back to drives</button></div>
        </section>
        {result && <section className="space-y-4 rounded-2xl border bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-black text-slate-950">Eligibility result</h2><div className="flex flex-wrap gap-2"><span className={result.eligible ? "rounded-full bg-emerald-100 px-3 py-1 text-xs font-black text-emerald-800" : "rounded-full bg-amber-100 px-3 py-1 text-xs font-black text-amber-800"}>{result.eligible ? "Eligible" : "Not eligible"}</span>{result.overrideApplied && <span className="rounded-full bg-violet-100 px-3 py-1 text-xs font-black text-violet-800">Approved exception</span>}</div></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl bg-slate-50 p-3"><p className="text-[11px] uppercase text-slate-500">Policy version</p><p className="mt-1 break-all text-xs font-semibold text-slate-800">{result.policyVersion || "Not recorded"}</p></div>
            <div className="rounded-xl bg-slate-50 p-3"><p className="text-[11px] uppercase text-slate-500">Evaluated at</p><p className="mt-1 text-xs font-semibold text-slate-800">{result.evaluatedAt ? new Date(result.evaluatedAt).toLocaleString("en-IN") : "Not recorded"}</p></div>
          </div>
          {!!result.criteriaEvaluated?.length && <div className="space-y-2">
            <h3 className="text-sm font-black text-slate-900">Criteria evaluation</h3>
            {result.criteriaEvaluated.map((item) => <div key={item.key} className="flex items-start gap-2 rounded-lg border p-3">
              <span className={item.passed ? "text-emerald-700" : "text-red-700"}>{item.passed ? "PASS" : "FAIL"}</span>
              <div><p className="text-xs font-bold text-slate-800">{item.key.replaceAll("_", " ")}</p>{item.explanation && <p className="mt-1 text-xs text-slate-500">{item.explanation}</p>}</div>
            </div>)}
          </div>}
          {canOverride && <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/50 p-4">
            <div><h3 className="text-sm font-black text-slate-900">Authorised eligibility exception</h3><p className="mt-1 text-xs text-slate-600">Only academic/skills policy failures can be overridden. Active enrolment, season, campus, application status, drive state and deadline conditions cannot be bypassed. Your reason is permanently audited.</p></div>
            <textarea value={overrideReason} onChange={(event) => setOverrideReason(event.target.value)} minLength={10} maxLength={2000} rows={3} placeholder="Explain why this student should receive an exception…" className="w-full rounded-lg border bg-white px-3 py-2 text-sm"/>
            <button type="button" onClick={() => void approveOverride()} disabled={busy === "override" || overrideReason.trim().length < 10} className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-black text-white disabled:opacity-50">{busy === "override" ? "Approving…" : "Approve exception"}</button>
          </div>}
          {!!history?.overrides.length && <div className="space-y-2">
            <h3 className="text-sm font-black text-slate-900">Override history</h3>
            {history.overrides.map((item) => <div key={item.id} className="flex flex-wrap items-start justify-between gap-3 rounded-xl border p-3">
              <div><p className="text-xs font-bold text-slate-900">{item.revokedAt ? "Revoked" : "Active"} · {item.createdBy.firstName} {item.createdBy.lastName}</p><p className="mt-1 text-xs text-slate-600">{item.reason}</p><p className="mt-1 text-[11px] text-slate-500">{new Date(item.createdAt).toLocaleString("en-IN")} · Policy {item.policyVersion}</p>{item.revocationReason && <p className="mt-1 text-xs text-slate-500">Revocation: {item.revocationReason}</p>}</div>
              {!item.revokedAt && <button type="button" onClick={() => void revokeOverride(item.id)} disabled={busy === "revoke:" + item.id} className="rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-700 disabled:opacity-50">{busy === "revoke:" + item.id ? "Revoking…" : "Revoke"}</button>}
            </div>)}
          </div>}
        </section>}
        {!loading && students.length === 0 && <p className="rounded-xl border border-dashed p-6 text-sm text-slate-600">No students are available in your authorized placement scope.</p>}
      </div>
    </DashboardShell>
  );
}
