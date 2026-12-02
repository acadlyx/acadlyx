"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AuthRequiredError, authedFetch, getCurrentUser, HttpRequestError } from "@/lib/auth";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { DashboardPageHeader } from "@/components/dashboard/DashboardPageHeader";

type BatchOption = { id: string; name: string; code: string; completionYear: number; programId: string };
type AcademicYearOption = { id: string; name: string; startDate?: string; endDate?: string };
type CampusOption = { id: string; name: string };
type DepartmentOption = { id: string; name: string; campusId: string | null };
type StaffOption = { id: string; firstName: string; lastName: string; email: string; roles: string[] };
type Season = {
  id: string;
  name: string;
  code: string;
  status: string;
  startsAt: string | null;
  endsAt: string | null;
  registrationOpensAt: string | null;
  registrationDeadline: string | null;
  applicationDeadline: string | null;
  academicYear: { id: string; name: string } | null;
  tpoUser: { id: string; firstName: string; lastName: string; email: string } | null;
  batchLinks: Array<{ batch: { id: string; name: string; code: string; completionYear: number } }>;
  coordinators?: Array<{
    id: string; role: string; user: { id: string; firstName: string; lastName: string; email: string };
    campus: { id: string; name: string } | null; department: { id: string; name: string } | null;
  }>;
  _count?: { drives: number; policyRevisions: number; registrations?: number };
};
type SeasonRegistration = {
  id: string;
  status: string;
  submittedAt: string;
  reviewReason: string | null;
  student: {
    id: string; firstName: string; lastName: string; email: string;
    profile: { admissionNumber: string } | null;
    studentEnrollments: Array<{
      batch: { id: string; name: string; completionYear: number } | null;
      program: { id: string; name: string; department: { id: string; name: string; campusId: string | null } };
    }>;
  };
};
type Options = {
  academicYears: AcademicYearOption[];
  batches: BatchOption[];
  campuses: CampusOption[];
  departments: DepartmentOption[];
  placementStaff: StaffOption[];
};

function toIso(value: FormDataEntryValue | null): string | undefined {
  if (typeof value !== "string" || !value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

function dateLabel(value: string | null) {
  return value ? new Date(value).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "Not set";
}

const transitions: Record<string, Array<{ status: string; label: string }>> = {
  DRAFT: [{ status: "REGISTRATION_OPEN", label: "Open registration" }, { status: "CANCELLED", label: "Cancel" }],
  REGISTRATION_OPEN: [{ status: "ACTIVE", label: "Activate season" }, { status: "CLOSED", label: "Close season" }, { status: "CANCELLED", label: "Cancel" }],
  ACTIVE: [{ status: "CLOSED", label: "Close season" }, { status: "CANCELLED", label: "Cancel" }],
  CLOSED: [{ status: "ARCHIVED", label: "Archive season" }],
};

export default function PlacementSeasonsPage() {
  const router = useRouter();
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [options, setOptions] = useState<Options>({ academicYears: [], batches: [], campuses: [], departments: [], placementStaff: [] });
  const [loading, setLoading] = useState(true);
  const [canManage, setCanManage] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [registrationQueues, setRegistrationQueues] = useState<Record<string, SeasonRegistration[]>>({});
  const [expandedRegistrationSeason, setExpandedRegistrationSeason] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [currentUser, seasonResponse, optionResponse] = await Promise.all([
        getCurrentUser(),
        authedFetch<{ data: Season[] }>("/placements/seasons"),
        authedFetch<{ data: Options }>("/placements/criteria-options"),
      ]);
      setCanManage(Boolean(currentUser.permissions?.includes("placements.manage")));
      setSeasons(seasonResponse.data || []);
      setOptions(optionResponse.data || { academicYears: [], batches: [], campuses: [], departments: [], placementStaff: [] });
    } catch (cause) {
      if (cause instanceof AuthRequiredError) {
        router.replace("/login");
        return;
      }
      setError(cause instanceof HttpRequestError ? cause.message : "Unable to load placement seasons.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => { void load(); }, [load]);

  const tpoOptions = useMemo(
    () => options.placementStaff.filter((staff) => staff.roles.some((role) => ["PLACEMENT", "INSTITUTION_ADMIN"].includes(role))),
    [options.placementStaff],
  );

  async function createSeason(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const batchIds = values.getAll("batchIds").filter((value): value is string => typeof value === "string" && value.length > 0);
    const policy: Record<string, unknown> = {};
    const minCgpa = values.get("minCgpa");
    const maxBacklogs = values.get("maxBacklogs");
    const maxActiveApplications = values.get("maxActiveApplications");
    if (minCgpa) policy.minCgpa = Number(minCgpa);
    if (maxBacklogs) policy.maxBacklogs = Number(maxBacklogs);
    if (maxActiveApplications) policy.maxActiveApplications = Number(maxActiveApplications);
    policy.requireNoBacklogs = values.get("requireNoBacklogs") === "on";
    policy.allowStudentWithdrawal = values.get("allowStudentWithdrawal") === "on";
    policy.allowStudentWithdrawal = values.get("allowStudentWithdrawal") === "on";
    setBusy("create");
    setError("");
    setNotice("");
    try {
      await authedFetch("/placements/seasons", {
        method: "POST",
        body: JSON.stringify({
          name: values.get("name"),
          code: values.get("code"),
          academicYearId: values.get("academicYearId") || undefined,
          batchIds,
          tpoUserId: values.get("tpoUserId") || null,
          startsAt: toIso(values.get("startsAt")),
          endsAt: toIso(values.get("endsAt")),
          registrationOpensAt: toIso(values.get("registrationOpensAt")),
          registrationDeadline: toIso(values.get("registrationDeadline")),
          applicationDeadline: toIso(values.get("applicationDeadline")),
          policy,
        }),
      });
      form.reset();
      setNotice("Placement season created. Add coordinators and open registration when the cohort and dates are ready.");
      await load();
    } catch (cause) {
      if (cause instanceof AuthRequiredError) router.replace("/login");
      else setError(cause instanceof HttpRequestError ? cause.message : "Unable to create placement season.");
    } finally {
      setBusy(null);
    }
  }

  async function changeSeasonStatus(season: Season, status: string) {
    setBusy("status:" + season.id);
    setError("");
    setNotice("");
    try {
      await authedFetch("/placements/seasons/" + season.id + "/status", {
        method: "POST", body: JSON.stringify({ status }),
      });
      setNotice("Season status updated.");
      await load();
    } catch (cause) {
      if (cause instanceof AuthRequiredError) router.replace("/login");
      else setError(cause instanceof HttpRequestError ? cause.message : "Unable to update the season.");
    } finally {
      setBusy(null);
    }
  }

  async function assignCoordinator(event: FormEvent<HTMLFormElement>, season: Season) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    setBusy("coordinator:" + season.id);
    setError("");
    setNotice("");
    try {
      await authedFetch("/placements/seasons/" + season.id + "/coordinators", {
        method: "POST",
        body: JSON.stringify({
          userId: values.get("userId"),
          role: values.get("role"),
          campusId: values.get("campusId") || undefined,
          departmentId: values.get("departmentId") || undefined,
        }),
      });
      form.reset();
      setNotice("Coordinator assigned to the placement season.");
      await load();
    } catch (cause) {
      if (cause instanceof AuthRequiredError) router.replace("/login");
      else setError(cause instanceof HttpRequestError ? cause.message : "Unable to assign coordinator.");
    } finally {
      setBusy(null);
    }
  }

  async function toggleRegistrations(season: Season) {
    if (expandedRegistrationSeason === season.id) {
      setExpandedRegistrationSeason(null);
      return;
    }
    setExpandedRegistrationSeason(season.id);
    if (registrationQueues[season.id]) return;
    setBusy("registrations:" + season.id);
    setError("");
    try {
      const response = await authedFetch<{ data: SeasonRegistration[] }>(
        "/placements/seasons/" + season.id + "/registrations",
      );
      setRegistrationQueues((current) => ({ ...current, [season.id]: response.data || [] }));
    } catch (cause) {
      if (cause instanceof AuthRequiredError) router.replace("/login");
      else setError(cause instanceof HttpRequestError ? cause.message : "Unable to load season registrations.");
    } finally {
      setBusy(null);
    }
  }

  async function reviewRegistration(season: Season, registration: SeasonRegistration, status: "VERIFIED" | "REJECTED") {
    const reason = window.prompt(status === "VERIFIED"
      ? "Record the reason/evidence for verifying this student registration:"
      : "Explain why this registration is being rejected:");
    if (!reason?.trim()) return;
    setBusy("review:" + registration.id);
    setError("");
    setNotice("");
    try {
      await authedFetch(
        "/placements/seasons/" + season.id + "/registrations/" + registration.student.id + "/review",
        { method: "POST", body: JSON.stringify({ status, reason }) },
      );
      const response = await authedFetch<{ data: SeasonRegistration[] }>(
        "/placements/seasons/" + season.id + "/registrations",
      );
      setRegistrationQueues((current) => ({ ...current, [season.id]: response.data || [] }));
      setNotice(status === "VERIFIED" ? "Student registration verified." : "Student registration rejected.");
      await load();
    } catch (cause) {
      if (cause instanceof AuthRequiredError) router.replace("/login");
      else setError(cause instanceof HttpRequestError ? cause.message : "Unable to review student registration.");
    } finally {
      setBusy(null);
    }
  }

  async function addPolicyRevision(event: FormEvent<HTMLFormElement>, season: Season) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const policy: Record<string, unknown> = {};
    policy.minCgpa = values.get("minCgpa") ? Number(values.get("minCgpa")) : null;
    policy.maxBacklogs = values.get("maxBacklogs") ? Number(values.get("maxBacklogs")) : null;
    policy.maxActiveApplications = values.get("maxActiveApplications") ? Number(values.get("maxActiveApplications")) : null;
    policy.requireNoBacklogs = values.get("requireNoBacklogs") === "on";
    setBusy("policy:" + season.id);
    setError("");
    setNotice("");
    try {
      await authedFetch("/placements/seasons/" + season.id + "/policies", {
        method: "POST",
        body: JSON.stringify({ policy, changeReason: values.get("changeReason") }),
      });
      form.reset();
      setNotice("A new immutable policy revision was saved. It applies from now for future eligibility evaluations.");
      await load();
    } catch (cause) {
      if (cause instanceof AuthRequiredError) router.replace("/login");
      else setError(cause instanceof HttpRequestError ? cause.message : "Unable to add policy revision.");
    } finally {
      setBusy(null);
    }
  }

  const coordinatorCandidates = options.placementStaff.filter((staff) =>
    staff.roles.some((role) => ["FACULTY", "HOD", "DEAN", "DIRECTOR", "PLACEMENT", "INSTITUTION_ADMIN"].includes(role)),
  );

  return (
    <DashboardShell title="Placement Seasons" subtitle="Academic-year cohorts, institutional TPO assignment and versioned recruitment policy." allowedRoles={["PLACEMENT", "INSTITUTION_ADMIN", "DIRECTOR", "DEAN", "HOD", "FACULTY"]}>
      <div className="acadlyx-content-standard space-y-6">
        <DashboardPageHeader
          title="Placement Seasons"
          breadcrumbs={[{ label: "Placement command center", href: "/placements" }, { label: "Seasons" }]}
          actions={<button type="button" onClick={() => void load()} disabled={loading} className="acadlyx-button acadlyx-button-secondary">{loading ? "Refreshing…" : "Refresh"}</button>}
        />
        {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700">{error}</div>}
        {notice && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-semibold text-emerald-800">{notice}</div>}

        {canManage && <form onSubmit={createSeason} className="space-y-4 rounded-2xl border bg-white p-5">
          <div>
            <h2 className="text-lg font-black text-slate-950">Create placement season</h2>
            <p className="mt-1 text-sm text-slate-500">Each season owns its academic cohort, deadlines, TPO and initial policy revision.</p>
          </div>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            <label className="space-y-1 text-sm font-semibold">Season name
              <input name="name" required minLength={2} maxLength={160} placeholder="e.g. 2026–27 Campus Placements" className="w-full rounded-xl border px-3 py-2.5 font-normal"/>
            </label>
            <label className="space-y-1 text-sm font-semibold">Season code
              <input name="code" required pattern="[A-Za-z0-9][A-Za-z0-9_-]{1,39}" placeholder="e.g. CAMPUS-2027" className="w-full rounded-xl border px-3 py-2.5 font-normal"/>
            </label>
            <label className="space-y-1 text-sm font-semibold">Academic year
              <select name="academicYearId" className="w-full rounded-xl border bg-white px-3 py-2.5 font-normal">
                <option value="">Not linked</option>
                {options.academicYears.map((year) => <option key={year.id} value={year.id}>{year.name}</option>)}
              </select>
            </label>
            <label className="space-y-1 text-sm font-semibold md:col-span-2">Eligible batches
              <select name="batchIds" multiple required size={Math.min(6, Math.max(3, options.batches.length))} className="w-full rounded-xl border bg-white px-3 py-2 font-normal">
                {options.batches.map((batch) => <option key={batch.id} value={batch.id}>{batch.name} · {batch.code} · graduating {batch.completionYear}</option>)}
              </select>
              <span className="block text-xs font-normal text-slate-500">Use Ctrl/Cmd to select more than one batch.</span>
            </label>
            <label className="space-y-1 text-sm font-semibold">TPO administrator
              <select name="tpoUserId" required className="w-full rounded-xl border bg-white px-3 py-2.5 font-normal">
                <option value="">Select TPO</option>
                {tpoOptions.map((staff) => <option key={staff.id} value={staff.id}>{staff.firstName} {staff.lastName} · {staff.email}</option>)}
              </select>
            </label>
            <label className="space-y-1 text-sm font-semibold">Season starts
              <input name="startsAt" type="datetime-local" className="w-full rounded-xl border px-3 py-2.5 font-normal"/>
            </label>
            <label className="space-y-1 text-sm font-semibold">Season ends
              <input name="endsAt" type="datetime-local" className="w-full rounded-xl border px-3 py-2.5 font-normal"/>
            </label>
            <label className="space-y-1 text-sm font-semibold">Registration opens
              <input name="registrationOpensAt" type="datetime-local" className="w-full rounded-xl border px-3 py-2.5 font-normal"/>
            </label>
            <label className="space-y-1 text-sm font-semibold">Registration deadline
              <input name="registrationDeadline" type="datetime-local" required className="w-full rounded-xl border px-3 py-2.5 font-normal"/>
            </label>
            <label className="space-y-1 text-sm font-semibold">Application deadline
              <input name="applicationDeadline" type="datetime-local" className="w-full rounded-xl border px-3 py-2.5 font-normal"/>
            </label>
          </div>

          <div className="rounded-xl border bg-slate-50 p-4">
            <h3 className="text-sm font-black text-slate-900">Initial season policy</h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="space-y-1 text-xs font-semibold">Minimum CGPA
                <input name="minCgpa" type="number" min="0" max="10" step="0.01" placeholder="No season minimum" className="w-full rounded-lg border bg-white px-3 py-2 text-sm font-normal"/>
              </label>
              <label className="space-y-1 text-xs font-semibold">Maximum active backlogs
                <input name="maxBacklogs" type="number" min="0" step="1" placeholder="No season maximum" className="w-full rounded-lg border bg-white px-3 py-2 text-sm font-normal"/>
              </label>
              <label className="space-y-1 text-xs font-semibold">Maximum active applications
                <input name="maxActiveApplications" type="number" min="0" step="1" placeholder="No season maximum" className="w-full rounded-lg border bg-white px-3 py-2 text-sm font-normal"/>
              </label>
              <label className="flex items-center gap-2 self-end pb-2 text-xs font-semibold">
                <input name="requireNoBacklogs" type="checkbox"/> Require zero backlogs
              </label>
              <label className="flex items-center gap-2 self-end pb-2 text-xs font-semibold">
                <input name="allowStudentWithdrawal" type="checkbox" defaultChecked/> Allow student withdrawal
              </label>
            </div>
          </div>
          <button type="submit" disabled={busy === "create"} className="acadlyx-button acadlyx-button-primary disabled:opacity-50">{busy === "create" ? "Creating season…" : "Create season"}</button>
        </form>}

        <section className="space-y-4">
          <div className="flex items-center justify-between gap-3"><h2 className="text-lg font-black text-slate-950">Institutional seasons</h2><span className="text-xs text-slate-500">{seasons.length} loaded</span></div>
          {loading && !seasons.length && <div role="status" className="rounded-xl border bg-white p-5 text-sm text-slate-500">Loading placement seasons…</div>}
          {!loading && !seasons.length && <div className="rounded-xl border border-dashed bg-white p-8 text-center text-sm text-slate-500">No placement seasons have been created.</div>}
          <div className="space-y-4">
            {seasons.map((season) => (
              <article key={season.id} className="space-y-4 rounded-2xl border bg-white p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2"><h3 className="text-base font-black text-slate-950">{season.name}</h3><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700">{season.status.replaceAll("_", " ")}</span></div>
                    <p className="mt-1 text-xs text-slate-500">{season.code} · {season.academicYear?.name || "Academic year not linked"}</p>
                    <p className="mt-2 text-sm text-slate-600">TPO: {season.tpoUser ? season.tpoUser.firstName + " " + season.tpoUser.lastName : "Not assigned"}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {canManage && (transitions[season.status] || []).map((action) => (
                      <button key={action.status} type="button" disabled={busy === "status:" + season.id} onClick={() => void changeSeasonStatus(season, action.status)} className={action.status === "CANCELLED" ? "rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-700 disabled:opacity-50" : "rounded-lg border border-emerald-200 px-3 py-2 text-xs font-bold text-emerald-800 disabled:opacity-50"}>
                        {busy === "status:" + season.id ? "Saving…" : action.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Registration deadline</p><p className="mt-1 text-sm font-bold">{dateLabel(season.registrationDeadline)}</p></div>
                  <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Application deadline</p><p className="mt-1 text-sm font-bold">{dateLabel(season.applicationDeadline)}</p></div>
                  <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Eligible batches</p><p className="mt-1 text-sm font-bold">{season.batchLinks.length}</p></div>
                  <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Drives / policy revisions</p><p className="mt-1 text-sm font-bold">{season._count?.drives ?? 0} / {season._count?.policyRevisions ?? 0}</p></div>
                </div>
                <div className="flex flex-wrap gap-2">{season.batchLinks.map((link) => <span key={link.batch.id} className="rounded-full border px-2.5 py-1 text-xs text-slate-600">{link.batch.name} · {link.batch.completionYear}</span>)}</div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
                  <p className="text-xs text-slate-500">Student registrations: <strong className="text-slate-800">{season._count?.registrations ?? 0}</strong></p>
                  <button type="button" onClick={() => void toggleRegistrations(season)} disabled={busy === "registrations:" + season.id} className="rounded-lg border px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-50">
                    {busy === "registrations:" + season.id ? "Loading…" : expandedRegistrationSeason === season.id ? "Hide registrations" : "Review registrations"}
                  </button>
                </div>
                {expandedRegistrationSeason === season.id && <section className="space-y-3 rounded-xl bg-slate-50 p-4">
                  {(registrationQueues[season.id] || []).length === 0 && <p className="text-sm text-slate-500">No student registrations have been submitted for this season.</p>}
                  {(registrationQueues[season.id] || []).map((registration) => {
                    const enrollment = registration.student.studentEnrollments[0];
                    return <article key={registration.id} className="flex flex-wrap items-start justify-between gap-3 rounded-xl border bg-white p-3">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900">{registration.student.firstName} {registration.student.lastName}</p>
                        <p className="text-xs text-slate-500">{registration.student.profile?.admissionNumber || registration.student.email} · {enrollment?.program.department.name || "Department not set"} · {enrollment?.batch?.name || "Batch not set"}</p>
                        <p className="mt-1 text-[11px] text-slate-500">Submitted {new Date(registration.submittedAt).toLocaleString("en-IN")}</p>
                        {registration.reviewReason && <p className="mt-1 text-xs text-slate-600">Review: {registration.reviewReason}</p>}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700">{registration.status}</span>
                        {registration.status === "PENDING" && <>
                          <button type="button" onClick={() => void reviewRegistration(season, registration, "VERIFIED")} disabled={busy === "review:" + registration.id} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Verify</button>
                          <button type="button" onClick={() => void reviewRegistration(season, registration, "REJECTED")} disabled={busy === "review:" + registration.id} className="rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-700 disabled:opacity-50">Reject</button>
                        </>}
                      </div>
                    </article>;
                  })}
                </section>}
                {!!season.coordinators?.length && <div className="space-y-2"><h4 className="text-xs font-black uppercase tracking-wide text-slate-500">Assigned coordinators</h4><div className="flex flex-wrap gap-2">{season.coordinators.map((item) => <span key={item.id} className="rounded-lg border px-3 py-2 text-xs"><strong>{item.user.firstName} {item.user.lastName}</strong> · {item.department?.name || item.campus?.name || item.role}</span>)}</div></div>}

                {canManage && !["CLOSED", "ARCHIVED", "CANCELLED"].includes(season.status) && (
                  <div className="grid gap-4 border-t pt-4 lg:grid-cols-2">
                    <form onSubmit={(event) => void assignCoordinator(event, season)} className="space-y-3 rounded-xl border p-4">
                      <h4 className="text-sm font-black">Assign coordinator</h4>
                      <label className="block space-y-1 text-xs font-semibold">Staff member
                        <select name="userId" required className="w-full rounded-lg border bg-white px-3 py-2 font-normal"><option value="">Select staff</option>{coordinatorCandidates.map((staff) => <option key={staff.id} value={staff.id}>{staff.firstName} {staff.lastName} · {staff.email} ({staff.roles.join(", ")})</option>)}</select>
                      </label>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <label className="space-y-1 text-xs font-semibold">Coordinator scope
                          <select name="role" className="w-full rounded-lg border bg-white px-3 py-2 font-normal"><option value="DEPARTMENT_COORDINATOR">Department</option><option value="CAMPUS_COORDINATOR">Campus</option></select>
                        </label>
                        <label className="space-y-1 text-xs font-semibold">Campus
                          <select name="campusId" className="w-full rounded-lg border bg-white px-3 py-2 font-normal"><option value="">No campus restriction</option>{options.campuses.map((campus) => <option key={campus.id} value={campus.id}>{campus.name}</option>)}</select>
                        </label>
                      </div>
                      <label className="block space-y-1 text-xs font-semibold">Department
                        <select name="departmentId" className="w-full rounded-lg border bg-white px-3 py-2 font-normal"><option value="">Select department for department coordinator</option>{options.departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}</select>
                      </label>
                      <button type="submit" disabled={busy === "coordinator:" + season.id} className="rounded-lg border border-emerald-200 px-3 py-2 text-xs font-bold text-emerald-800 disabled:opacity-50">{busy === "coordinator:" + season.id ? "Assigning…" : "Assign coordinator"}</button>
                    </form>

                    <form onSubmit={(event) => void addPolicyRevision(event, season)} className="space-y-3 rounded-xl border p-4">
                      <h4 className="text-sm font-black">Publish policy revision</h4>
                      <p className="text-xs text-slate-500">A revision is immutable and applies to new eligibility evaluations from its effective time.</p>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <label className="space-y-1 text-xs font-semibold">Minimum CGPA
                          <input name="minCgpa" type="number" min="0" max="10" step="0.01" placeholder="Blank removes rule" className="w-full rounded-lg border px-3 py-2 font-normal"/>
                        </label>
                        <label className="space-y-1 text-xs font-semibold">Maximum active backlogs
                          <input name="maxBacklogs" type="number" min="0" step="1" placeholder="Blank removes rule" className="w-full rounded-lg border px-3 py-2 font-normal"/>
                        </label>
                        <label className="space-y-1 text-xs font-semibold">Maximum active applications
                          <input name="maxActiveApplications" type="number" min="0" step="1" placeholder="Blank removes rule" className="w-full rounded-lg border px-3 py-2 font-normal"/>
                        </label>
                        <label className="flex items-center gap-2 self-end pb-2 text-xs font-semibold"><input name="requireNoBacklogs" type="checkbox"/> Require zero backlogs</label>
                        <label className="flex items-center gap-2 self-end pb-2 text-xs font-semibold"><input name="allowStudentWithdrawal" type="checkbox" defaultChecked/> Allow student withdrawal</label>
                      </div>
                      <label className="block space-y-1 text-xs font-semibold">Reason for change
                        <input name="changeReason" required minLength={8} maxLength={2000} placeholder="Why is the policy changing?" className="w-full rounded-lg border px-3 py-2 font-normal"/>
                      </label>
                      <button type="submit" disabled={busy === "policy:" + season.id} className="rounded-lg border border-emerald-200 px-3 py-2 text-xs font-bold text-emerald-800 disabled:opacity-50">{busy === "policy:" + season.id ? "Saving revision…" : "Add policy revision"}</button>
                    </form>
                  </div>
                )}
              </article>
            ))}
          </div>
        </section>
      </div>
    </DashboardShell>
  );
}
