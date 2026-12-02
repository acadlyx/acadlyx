"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { getCurrentUser } from "@/lib/auth";
import {
  AppraisalCycle, BenefitEnrollment, changeAppraisalCycleStatus, changeTrainingProgramStatus,
  createAppraisalCycle, createTrainingProgram, EmployeeAppraisal, enrollOwnInTraining,
  listAppraisalCycles, listAppraisals, listBenefits, listOwnAppraisals, listOwnBenefits,
  listAvailableTrainingPrograms, listOwnTrainingEnrollments, listOwnWorkloadPlans, listTrainingPrograms, listWorkloadPlans,
  TrainingEnrollment, TrainingProgram, WorkloadPlan,
} from "@/lib/hrPeopleDevelopmentApi";

type Tab = "training" | "appraisals" | "workload" | "benefits";
const roles = ["HR", "FACULTY", "STAFF", "INSTITUTION_ADMIN", "CHAIRMAN", "MANAGEMENT", "DIRECTOR", "DEAN", "REGISTRAR", "HOD"];
const dateLabel = (value: string) => new Date(value).toLocaleDateString();
const valueLabel = (value: string | number | null | undefined) =>
  value === null || value === undefined ? "—" : String(value);
const statusStyle: Record<string, string> = {
  DRAFT: "bg-slate-100 text-slate-700",
  OPEN: "bg-emerald-50 text-emerald-700",
  PUBLISHED: "bg-emerald-50 text-emerald-700",
  CLOSED: "bg-slate-100 text-slate-600",
  CANCELLED: "bg-rose-50 text-rose-700",
  REGISTERED: "bg-blue-50 text-blue-700",
  COMPLETED: "bg-emerald-50 text-emerald-700",
  SELF_SUBMITTED: "bg-blue-50 text-blue-700",
  REVIEWED: "bg-violet-50 text-violet-700",
  ACKNOWLEDGED: "bg-emerald-50 text-emerald-700",
  APPROVED: "bg-emerald-50 text-emerald-700",
  ACTIVE: "bg-emerald-50 text-emerald-700",
};

export default function HrPeopleDevelopmentPage() {
  const [tab, setTab] = useState<Tab>("training");
  const [permissions, setPermissions] = useState<string[]>([]);
  const [programs, setPrograms] = useState<TrainingProgram[]>([]);
  const [availablePrograms, setAvailablePrograms] = useState<TrainingProgram[]>([]);
  const [ownEnrollments, setOwnEnrollments] = useState<TrainingEnrollment[]>([]);
  const [cycles, setCycles] = useState<AppraisalCycle[]>([]);
  const [ownAppraisals, setOwnAppraisals] = useState<EmployeeAppraisal[]>([]);
  const [teamAppraisals, setTeamAppraisals] = useState<EmployeeAppraisal[]>([]);
  const [ownWorkload, setOwnWorkload] = useState<WorkloadPlan[]>([]);
  const [teamWorkload, setTeamWorkload] = useState<WorkloadPlan[]>([]);
  const [ownBenefits, setOwnBenefits] = useState<BenefitEnrollment[]>([]);
  const [teamBenefits, setTeamBenefits] = useState<BenefitEnrollment[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [trainingForm, setTrainingForm] = useState({
    code: "", title: "", programType: "FDP" as TrainingProgram["programType"],
    provider: "", deliveryMode: "ONSITE" as TrainingProgram["deliveryMode"],
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10), durationHours: "1", capacity: "",
  });
  const [cycleForm, setCycleForm] = useState({
    name: "", periodStart: new Date().toISOString().slice(0, 10),
    periodEnd: new Date().toISOString().slice(0, 10), dueDate: "",
  });

  const grant = (key: string) => permissions.includes(key);
  const canManageTraining = grant("hr.training.manage");
  const canReadTraining = grant("hr.training.read") || canManageTraining;
  const canUseTraining = grant("hr.training.self");
  const canReadAppraisals = grant("hr.appraisal.read") || grant("hr.appraisal.manage") || grant("hr.appraisal.review");
  const canUseAppraisals = grant("hr.appraisal.self");
  const canManageCycles = grant("hr.appraisal.manage");
  const canReadWorkload = grant("hr.workload.read") || grant("hr.workload.manage") || grant("hr.workload.approve");
  const canUseWorkload = grant("hr.workload.self");
  const canReadBenefits = grant("hr.benefits.read") || grant("hr.benefits.manage");
  const canUseBenefits = grant("hr.benefits.self");

  const reload = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const current = await getCurrentUser();
      const grants = current.permissions ?? [];
      setPermissions(grants);
      const has = (key: string) => grants.includes(key);
      const [programRows, availableProgramRows, enrollmentRows, cycleRows, ownAppraisalRows, teamAppraisalRows,
        ownWorkloadRows, teamWorkloadRows, ownBenefitRows, teamBenefitRows] = await Promise.all([
        has("hr.training.read") || has("hr.training.manage") ? listTrainingPrograms() : Promise.resolve([] as TrainingProgram[]),
        has("hr.training.self") ? listAvailableTrainingPrograms() : Promise.resolve([] as TrainingProgram[]),
        has("hr.training.self") ? listOwnTrainingEnrollments() : Promise.resolve(null),
        has("hr.appraisal.read") || has("hr.appraisal.manage") ? listAppraisalCycles() : Promise.resolve([] as AppraisalCycle[]),
        has("hr.appraisal.self") ? listOwnAppraisals() : Promise.resolve(null),
        has("hr.appraisal.read") || has("hr.appraisal.manage") || has("hr.appraisal.review") ? listAppraisals() : Promise.resolve(null),
        has("hr.workload.self") ? listOwnWorkloadPlans() : Promise.resolve(null),
        has("hr.workload.read") || has("hr.workload.manage") || has("hr.workload.approve") ? listWorkloadPlans() : Promise.resolve(null),
        has("hr.benefits.self") ? listOwnBenefits() : Promise.resolve(null),
        has("hr.benefits.read") || has("hr.benefits.manage") ? listBenefits() : Promise.resolve(null),
      ]);
      setPrograms(programRows);
      setAvailablePrograms(availableProgramRows);
      setOwnEnrollments(enrollmentRows?.items ?? []);
      setCycles(cycleRows);
      setOwnAppraisals(ownAppraisalRows?.items ?? []);
      setTeamAppraisals(teamAppraisalRows?.items ?? []);
      setOwnWorkload(ownWorkloadRows?.items ?? []);
      setTeamWorkload(teamWorkloadRows?.items ?? []);
      setOwnBenefits(ownBenefitRows?.items ?? []);
      setTeamBenefits(teamBenefitRows?.items ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load People Development records");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void reload(); }, [reload]);

  async function runAction(action: () => Promise<unknown>, message: string) {
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      await action();
      setSuccess(message);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "The requested change could not be saved");
    } finally {
      setSaving(false);
    }
  }

  async function submitTraining(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await runAction(async () => {
      await createTrainingProgram({
        ...trainingForm, provider: trainingForm.provider || undefined,
        durationHours: Number(trainingForm.durationHours),
        capacity: trainingForm.capacity ? Number(trainingForm.capacity) : undefined,
      });
      setTrainingForm((value) => ({ ...value, code: "", title: "", provider: "", capacity: "" }));
    }, "Training programme created");
  }

  async function submitCycle(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await runAction(async () => {
      await createAppraisalCycle({
        ...cycleForm, dueDate: cycleForm.dueDate || undefined,
      });
      setCycleForm((value) => ({ ...value, name: "" }));
    }, "Appraisal cycle created");
  }

  const trainingCatalogue = useMemo(() => Array.from(new Map([...programs, ...availablePrograms].map((item) => [item.id, item])).values()), [programs, availablePrograms]);
  const enrolledProgramIds = useMemo(() => new Set(ownEnrollments.map((item) => item.program.id)), [ownEnrollments]);

  return (
    <DashboardShell title="People Development" subtitle="Training, faculty growth, appraisals and employee benefits" allowedRoles={roles}>
      <main className="mx-auto w-full max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm text-slate-500">HR Management / People Development</p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight text-slate-950">People Development</h1>
            <p className="mt-1 text-sm text-slate-500">Manage professional learning, review cycles, workload plans and employee benefits.</p>
          </div>
          <a href="/hr" className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">HR workspace</a>
        </header>

        {error ? <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div> : null}
        {success ? <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{success}</div> : null}

        <nav className="flex flex-wrap gap-2 border-b border-slate-200 pb-3" aria-label="People development sections">
          {([
            ["training", "Training & FDP"],
            ["appraisals", "Appraisals"],
            ["workload", "Faculty workload"],
            ["benefits", "Benefits"],
          ] as Array<[Tab, string]>).map(([value, label]) => (
            <button key={value} type="button" onClick={() => setTab(value)}
              className={tab === value ? "rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white" : "rounded-lg px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"}>
              {label}
            </button>
          ))}
        </nav>

        {loading ? <p className="py-8 text-sm text-slate-500">Loading People Development records…</p> : null}

        {!loading && tab === "training" ? (
          <section className="space-y-5">
            {canManageTraining ? (
              <form onSubmit={submitTraining} className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 md:grid-cols-2 xl:grid-cols-4">
                <div className="md:col-span-2 xl:col-span-4">
                  <h2 className="text-lg font-semibold text-slate-900">Create training programme</h2>
                  <p className="text-sm text-slate-500">Publish approved programmes for employee enrolment.</p>
                </div>
                <input className="input" aria-label="Programme code" placeholder="Code (e.g. FDP-2026)" required maxLength={24} value={trainingForm.code} onChange={(e) => setTrainingForm({ ...trainingForm, code: e.target.value.toUpperCase() })} />
                <input className="input" aria-label="Programme title" placeholder="Programme title" required maxLength={180} value={trainingForm.title} onChange={(e) => setTrainingForm({ ...trainingForm, title: e.target.value })} />
                <select className="input" aria-label="Programme type" value={trainingForm.programType} onChange={(e) => setTrainingForm({ ...trainingForm, programType: e.target.value as TrainingProgram["programType"] })}>
                  {["FDP", "WORKSHOP", "SEMINAR", "WEBINAR", "CERTIFICATION", "OTHER"].map((v) => <option key={v}>{v}</option>)}
                </select>
                <select className="input" aria-label="Delivery mode" value={trainingForm.deliveryMode} onChange={(e) => setTrainingForm({ ...trainingForm, deliveryMode: e.target.value as TrainingProgram["deliveryMode"] })}>
                  {["ONSITE", "ONLINE", "HYBRID"].map((v) => <option key={v}>{v}</option>)}
                </select>
                <input className="input" aria-label="Provider" placeholder="Provider (optional)" value={trainingForm.provider} onChange={(e) => setTrainingForm({ ...trainingForm, provider: e.target.value })} />
                <input className="input" aria-label="Duration in hours" type="number" min="0.5" max="10000" step="0.5" required value={trainingForm.durationHours} onChange={(e) => setTrainingForm({ ...trainingForm, durationHours: e.target.value })} />
                <input className="input" aria-label="Capacity" placeholder="Capacity (optional)" type="number" min="1" value={trainingForm.capacity} onChange={(e) => setTrainingForm({ ...trainingForm, capacity: e.target.value })} />
                <label className="text-xs text-slate-500">Start date<input className="input mt-1" type="date" required value={trainingForm.startDate} onChange={(e) => setTrainingForm({ ...trainingForm, startDate: e.target.value })} /></label>
                <label className="text-xs text-slate-500">End date<input className="input mt-1" type="date" required value={trainingForm.endDate} onChange={(e) => setTrainingForm({ ...trainingForm, endDate: e.target.value })} /></label>
                <div className="flex items-end"><button className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50" disabled={saving}>{saving ? "Saving…" : "Create programme"}</button></div>
              </form>
            ) : null}

            {canReadTraining || canManageTraining ? (
              <div className="rounded-2xl border border-slate-200 bg-white">
                <div className="border-b border-slate-100 px-5 py-4"><h2 className="font-semibold text-slate-900">Training catalogue</h2></div>
                {programs.length ? <div className="divide-y divide-slate-100">
                  {programs.map((program) => (
                    <article key={program.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900">{program.title}</p>
                        <p className="mt-1 text-xs text-slate-500">{program.code} · {program.programType} · {program.deliveryMode} · {valueLabel(program.durationHours)} hours</p>
                        <p className="mt-1 text-xs text-slate-500">{dateLabel(program.startDate)} – {dateLabel(program.endDate)}{program.provider ? " · " + program.provider : ""}{program._count ? " · " + program._count.enrollments + " enrolled" : ""}</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={"rounded-full px-2.5 py-1 text-xs font-semibold " + (statusStyle[program.status] || "bg-slate-100 text-slate-600")}>{program.status}</span>
                        {canUseTraining && program.status === "PUBLISHED" && !enrolledProgramIds.has(program.id) ? <button type="button" disabled={saving} onClick={() => void runAction(() => enrollOwnInTraining(program.id), "You are enrolled in this programme")} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold">Enroll</button> : null}
                        {canManageTraining && program.status === "DRAFT" ? <button type="button" disabled={saving} onClick={() => void runAction(() => changeTrainingProgramStatus(program.id, "PUBLISHED"), "Programme published")} className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white">Publish</button> : null}
                        {canManageTraining && program.status === "PUBLISHED" ? <button type="button" disabled={saving} onClick={() => void runAction(() => changeTrainingProgramStatus(program.id, "CLOSED"), "Programme closed")} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold">Close enrolment</button> : null}
                      </div>
                    </article>
                  ))}
                </div> : <p className="px-5 py-8 text-sm text-slate-500">No training programmes are configured.</p>}
              </div>
            ) : null}

            {canUseTraining ? <div className="rounded-2xl border border-slate-200 bg-white">
              <div className="border-b border-slate-100 px-5 py-4"><h2 className="font-semibold text-slate-900">My learning record</h2></div>
              {ownEnrollments.length ? <div className="divide-y divide-slate-100">{ownEnrollments.map((item) => (
                <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                  <div><p className="font-medium text-slate-900">{item.program.title}</p><p className="text-xs text-slate-500">{item.program.programType} · {item.attendancePercent ?? 0}% attendance</p></div>
                  <span className={"rounded-full px-2.5 py-1 text-xs font-semibold " + (statusStyle[item.status] || "bg-slate-100 text-slate-600")}>{item.status.replaceAll("_", " ")}</span>
                </div>
              ))}</div> : <p className="px-5 py-8 text-sm text-slate-500">Your training enrolments will appear here.</p>}
            </div> : null}
          </section>
        ) : null}

        {!loading && tab === "appraisals" ? (
          <section className="space-y-5">
            {canManageCycles ? <form onSubmit={submitCycle} className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 md:grid-cols-2 xl:grid-cols-4">
              <div className="md:col-span-2 xl:col-span-4"><h2 className="font-semibold text-slate-900">Appraisal cycles</h2><p className="text-sm text-slate-500">Define a review period and open it when the review template is ready.</p></div>
              <input className="input" aria-label="Cycle name" placeholder="Cycle name" required maxLength={160} value={cycleForm.name} onChange={(e) => setCycleForm({ ...cycleForm, name: e.target.value })} />
              <label className="text-xs text-slate-500">Period starts<input className="input mt-1" type="date" required value={cycleForm.periodStart} onChange={(e) => setCycleForm({ ...cycleForm, periodStart: e.target.value })} /></label>
              <label className="text-xs text-slate-500">Period ends<input className="input mt-1" type="date" required value={cycleForm.periodEnd} onChange={(e) => setCycleForm({ ...cycleForm, periodEnd: e.target.value })} /></label>
              <label className="text-xs text-slate-500">Self-assessment due<input className="input mt-1" type="date" value={cycleForm.dueDate} onChange={(e) => setCycleForm({ ...cycleForm, dueDate: e.target.value })} /></label>
              <div className="xl:col-span-4"><button className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white" disabled={saving}>{saving ? "Saving…" : "Create cycle"}</button></div>
            </form> : null}
            {(canReadAppraisals || canManageCycles) ? <div className="rounded-2xl border border-slate-200 bg-white">
              <div className="border-b border-slate-100 px-5 py-4"><h3 className="font-semibold text-slate-900">Review calendar</h3></div>
              {cycles.length ? <div className="divide-y divide-slate-100">{cycles.map((cycle) => (
                <div key={cycle.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                  <div><p className="font-medium text-slate-900">{cycle.name}</p><p className="text-xs text-slate-500">{dateLabel(cycle.periodStart)} – {dateLabel(cycle.periodEnd)} · {cycle._count?.appraisals ?? 0} reviews{cycle.dueDate ? " · Due " + dateLabel(cycle.dueDate) : ""}</p></div>
                  <div className="flex items-center gap-2"><span className={"rounded-full px-2.5 py-1 text-xs font-semibold " + (statusStyle[cycle.status] || "bg-slate-100 text-slate-600")}>{cycle.status}</span>
                    {canManageCycles && cycle.status === "DRAFT" ? <button type="button" disabled={saving} onClick={() => void runAction(() => changeAppraisalCycleStatus(cycle.id, "OPEN"), "Appraisal cycle opened")} className="rounded-lg border px-3 py-2 text-xs font-semibold">Open cycle</button> : null}
                    {canManageCycles && cycle.status === "OPEN" ? <button type="button" disabled={saving} onClick={() => void runAction(() => changeAppraisalCycleStatus(cycle.id, "CLOSED"), "Appraisal cycle closed")} className="rounded-lg border px-3 py-2 text-xs font-semibold">Close cycle</button> : null}
                  </div>
                </div>
              ))}</div> : <p className="px-5 py-8 text-sm text-slate-500">No appraisal cycles exist yet.</p>}
            </div> : null}
            {(canUseAppraisals || canReadAppraisals) ? <div className="rounded-2xl border border-slate-200 bg-white">
              <div className="border-b border-slate-100 px-5 py-4"><h3 className="font-semibold text-slate-900">{canReadAppraisals ? "Appraisal records" : "My appraisals"}</h3></div>
              {teamAppraisals.length || ownAppraisals.length ? <div className="divide-y divide-slate-100">{[...teamAppraisals, ...ownAppraisals].map((item) => (
                <article key={item.id} className="px-5 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-medium text-slate-900">{item.employeeProfile ? item.employeeProfile.user.firstName + " " + item.employeeProfile.user.lastName : item.cycle.name}</p><p className="text-xs text-slate-500">{item.cycle.name} · {item.employeeProfile?.employeeCode ?? "Employee self-service"}</p></div><span className={"rounded-full px-2.5 py-1 text-xs font-semibold " + (statusStyle[item.status] || "bg-slate-100 text-slate-600")}>{item.status.replaceAll("_", " ")}</span></div>
                  {item.selfSummary ? <p className="mt-2 text-sm text-slate-600">{item.selfSummary}</p> : null}
                  {item.kpis.length ? <div className="mt-3 flex flex-wrap gap-2">{item.kpis.map((kpi) => <span key={kpi.id} className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">{kpi.title}: self {kpi.selfRating ?? "—"} / reviewer {kpi.reviewerRating ?? "—"}</span>)}</div> : null}
                  {item.overallScore !== null ? <p className="mt-2 text-sm font-semibold text-slate-800">Overall score: {valueLabel(item.overallScore)} / 100</p> : null}
                </article>
              ))}</div> : <p className="px-5 py-8 text-sm text-slate-500">No appraisal records are assigned to this account.</p>}
            </div> : null}
          </section>
        ) : null}

        {!loading && tab === "workload" ? (
          <section className="rounded-2xl border border-slate-200 bg-white">
            <div className="border-b border-slate-100 px-5 py-4"><h2 className="font-semibold text-slate-900">{canReadWorkload ? "Faculty workload plans" : "My workload"}</h2></div>
            {teamWorkload.length || ownWorkload.length ? <div className="divide-y divide-slate-100">{[...teamWorkload, ...ownWorkload].map((item) => (
              <article key={item.id} className="px-5 py-4">
                <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-medium text-slate-900">{item.employeeProfile ? item.employeeProfile.user.firstName + " " + item.employeeProfile.user.lastName : "My workload plan"}</p><p className="text-xs text-slate-500">{dateLabel(item.periodStart)} – {dateLabel(item.periodEnd)} · {item.employeeProfile?.designation ?? "Employee"}</p></div><span className={"rounded-full px-2.5 py-1 text-xs font-semibold " + (statusStyle[item.status] || "bg-slate-100 text-slate-600")}>{item.status}</span></div>
                <div className="mt-3 grid grid-cols-2 gap-3 text-sm text-slate-600 sm:grid-cols-5">{[["Teaching",item.teachingHours],["Lab",item.labHours],["Research",item.researchHours],["Mentoring",item.mentoringHours],["Administration",item.administrativeHours]].map(([label,value]) => <div key={String(label)}><p className="text-xs text-slate-500">{label}</p><p className="font-semibold text-slate-800">{valueLabel(value as string | number)} h</p></div>)}</div>
                {item.notes ? <p className="mt-2 text-xs text-slate-500">{item.notes}</p> : null}
              </article>
            ))}</div> : <p className="px-5 py-8 text-sm text-slate-500">No workload plans are available.</p>}
            {!canReadWorkload && !canUseWorkload ? <p className="px-5 py-8 text-sm text-slate-500">Your account does not have workload access.</p> : null}
          </section>
        ) : null}

        {!loading && tab === "benefits" ? (
          <section className="rounded-2xl border border-slate-200 bg-white">
            <div className="border-b border-slate-100 px-5 py-4"><h2 className="font-semibold text-slate-900">{canReadBenefits ? "Employee benefit enrollments" : "My benefits"}</h2></div>
            {teamBenefits.length || ownBenefits.length ? <div className="divide-y divide-slate-100">{[...teamBenefits, ...ownBenefits].map((item) => (
              <article key={item.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <div><p className="font-medium text-slate-900">{item.employeeProfile ? item.employeeProfile.user.firstName + " " + item.employeeProfile.user.lastName : item.planName}</p><p className="text-xs text-slate-500">{item.benefitType.replaceAll("_", " ")} · {item.provider} / {item.planName}</p><p className="mt-1 text-xs text-slate-500">{item.maskedPolicyReference || "Policy reference not supplied"} · {dateLabel(item.effectiveFrom)}{item.effectiveTo ? " – " + dateLabel(item.effectiveTo) : ""}</p></div>
                <div className="text-right"><span className={"rounded-full px-2.5 py-1 text-xs font-semibold " + (statusStyle[item.status] || "bg-slate-100 text-slate-600")}>{item.status}</span><p className="mt-2 text-sm text-slate-700">{item.coverageAmount === null ? "Coverage not entered" : new Intl.NumberFormat(undefined,{style:"currency",currency:item.currency}).format(Number(item.coverageAmount))}</p></div>
              </article>
            ))}</div> : <p className="px-5 py-8 text-sm text-slate-500">No employee benefits have been recorded.</p>}
            {!canReadBenefits && !canUseBenefits ? <p className="px-5 py-8 text-sm text-slate-500">Your account does not have benefits access.</p> : null}
          </section>
        ) : null}
      </main>
    </DashboardShell>
  );
}
