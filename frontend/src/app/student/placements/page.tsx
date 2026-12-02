"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AuthRequiredError, authedFetch, HttpRequestError } from "@/lib/auth";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { DashboardPageHeader } from "@/components/dashboard/DashboardPageHeader";

type Drive = { id: string; title: string; status: string; applicationDeadline: string | null; company: { id: string; name: string; logoUrl: string | null }; eligibility?: { eligible: boolean; reasons: string[] } };
type Opportunity = { id: string; title: string; organization: string; description: string | null; deadline: string | null; isActive: boolean; targetRole?: { id: string; name: string } | null };
type Application = { id: string; status: string; appliedAt: string; opportunity: { id: string; title: string; organization: string; deadline: string | null } };
type Offer = { id: string; status: string; role: string; totalCtc: number | null; currency: string; responseDeadline: string | null; joiningDate: string | null; company: { name: string } };
type Test = { id: string; title: string; mode: string; scheduledAt: string; drive: { title: string; company: { name: string } }; participants: Array<{ attendanceStatus: string; resultStatus: string; score: number | null }> };
type Interview = { id: string; roundNumber: number; roundType: string; startsAt: string; endsAt: string | null; venue: string | null; onlineLink: string | null; status: string; drive: { title: string; company: { name: string } } };
type Profile = { profile: { placementStatus: string; bio: string | null; portfolioUrl: string | null; githubUrl: string | null; linkedInUrl: string | null } | null; skills: unknown[]; certifications: unknown[]; projects: unknown[]; resumes: unknown[] };
type StudentCalendarItem = { id: string; type: string; title: string; company: string; startsAt: string; endsAt: string | null; status: string; venue: string; actionUrl: string };
type OpenSeason = {
  id: string; name: string; code: string; status: string;
  registrationDeadline: string | null; applicationDeadline: string | null;
  requiresUndertaking: boolean;
  academicYear: { id: string; name: string } | null;
  batchLinks: Array<{ batch: { id: string; name: string; completionYear: number } }>;
  registrations: Array<{ id: string; status: string; submittedAt: string; reviewedAt: string | null; reviewReason: string | null }>;
};
type SeasonRegistration = {
  id: string; status: string; submittedAt: string; reviewedAt: string | null;
  reviewReason: string | null; consentAcceptedAt: string; undertakingAcceptedAt: string | null;
  season: { id: string; name: string; code: string; status: string; registrationDeadline: string | null; applicationDeadline: string | null; academicYear: { id: string; name: string } | null };
};

export default function StudentPlacementsPage() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [drives, setDrives] = useState<Drive[]>([]);
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [tests, setTests] = useState<Test[]>([]);
  const [interviews, setInterviews] = useState<Interview[]>([]);
  const [calendarItems, setCalendarItems] = useState<StudentCalendarItem[]>([]);
  const [openSeasons, setOpenSeasons] = useState<OpenSeason[]>([]);
  const [seasonRegistrations, setSeasonRegistrations] = useState<SeasonRegistration[]>([]);
  const [seasonConsent, setSeasonConsent] = useState<Record<string, boolean>>({});
  const [seasonUndertaking, setSeasonUndertaking] = useState<Record<string, boolean>>({});
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const [p, d, a, o, opportunitiesResponse, testsResponse, interviewsResponse, calendarResponse, openSeasonResponse, registrationResponse] = await Promise.all([
        authedFetch<{ data: Profile }>("/placements/profile"),
        authedFetch<{ data: Drive[] }>("/placements/drives"),
        authedFetch<{ data: Application[] }>("/placements/applications"),
        authedFetch<{ data: Offer[] }>("/placements/offers"),
        authedFetch<{ data: Opportunity[] }>("/placements/opportunities?activeOnly=true"),
        authedFetch<{ data: Test[] }>("/placements/tests"),
        authedFetch<{ data: Interview[] }>("/placements/interviews"),
        authedFetch<{ data: StudentCalendarItem[] }>("/placements/my-calendar"),
        authedFetch<{ data: OpenSeason[] }>("/placements/seasons/open"),
        authedFetch<{ data: SeasonRegistration[] }>("/placements/seasons/my-registrations"),
      ]);
      setProfile(p.data);
      setDrives(d.data || []);
      setApplications(a.data || []);
      setOffers(o.data || []);
      setOpportunities(opportunitiesResponse.data || []);
      setTests(testsResponse.data || []);
      setInterviews(interviewsResponse.data || []);
      setCalendarItems(calendarResponse.data || []);
      setOpenSeasons(openSeasonResponse.data || []);
      setSeasonRegistrations(registrationResponse.data || []);
    } catch (e) {
      if (e instanceof AuthRequiredError) {
        router.replace("/login");
      } else {
        setError(e instanceof HttpRequestError ? e.message : "Unable to load your placement workspace.");
      }
    } finally {
      setLoading(false);
    }
  }

  async function refreshCalendar() {
    try {
      const response = await authedFetch<{ data: StudentCalendarItem[] }>("/placements/my-calendar");
      setCalendarItems(response.data || []);
    } catch (cause) {
      if (cause instanceof AuthRequiredError) router.replace("/login");
      else if (cause instanceof HttpRequestError) setError(cause.message);
    }
  }

  useEffect(() => {
    void load();
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") void refreshCalendar();
    };
    window.addEventListener("focus", refreshWhenVisible);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    const refreshInterval = window.setInterval(() => {
      if (document.visibilityState === "visible") void refreshCalendar();
    }, 60_000);
    return () => {
      window.removeEventListener("focus", refreshWhenVisible);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
      window.clearInterval(refreshInterval);
    };
  }, []);

  async function registerForSeason(season: OpenSeason) {
    if (!seasonConsent[season.id]) {
      setError("Accept the placement participation consent before registering for this season.");
      return;
    }
    setBusy("season:" + season.id);
    setError("");
    try {
      await authedFetch("/placements/seasons/" + season.id + "/register", {
        method: "POST",
        body: JSON.stringify({
          consentAccepted: true,
          undertakingAccepted: season.requiresUndertaking ? Boolean(seasonUndertaking[season.id]) : false,
        }),
      });
      await load();
    } catch (cause) {
      if (cause instanceof AuthRequiredError) router.replace("/login");
      else setError(cause instanceof HttpRequestError ? cause.message : "Unable to register for this placement season.");
    } finally {
      setBusy(null);
    }
  }

  async function withdrawApplication(application: Application) {
    const reason = window.prompt("Why are you withdrawing this placement application?");
    if (!reason?.trim()) return;
    setBusy("withdraw:" + application.id);
    setError("");
    try {
      await authedFetch("/placements/applications/" + application.id + "/withdraw", {
        method: "POST",
        body: JSON.stringify({ reason }),
      });
      await load();
    } catch (cause) {
      if (cause instanceof AuthRequiredError) router.replace("/login");
      else setError(cause instanceof HttpRequestError ? cause.message : "Unable to withdraw the application.");
    } finally {
      setBusy(null);
    }
  }

  async function apply(id: string) {
    setBusy(id);
    setError("");
    try {
      await authedFetch("/placements/drives/" + id + "/apply", { method: "POST" });
      await load();
    } catch (e) {
      if (e instanceof AuthRequiredError) router.replace("/login");
      else setError(e instanceof HttpRequestError ? e.message : "Unable to apply to this drive.");
    } finally {
      setBusy(null);
    }
  }

  async function applyToOpportunity(id: string) {
    setBusy("opportunity:" + id);
    setError("");
    try {
      await authedFetch("/placements/opportunities/" + id + "/apply", { method: "POST" });
      await load();
    } catch (e) {
      if (e instanceof AuthRequiredError) router.replace("/login");
      else setError(e instanceof HttpRequestError ? e.message : "Unable to apply to this opportunity.");
    } finally {
      setBusy(null);
    }
  }

  async function updateOffer(id: string, status: "ACCEPTED" | "REJECTED") {
    setBusy(id + status);
    setError("");
    try {
      await authedFetch("/placements/offers/" + id + "/respond", { method: "POST", body: JSON.stringify({ status }) });
      await load();
    } catch (e) {
      if (e instanceof AuthRequiredError) router.replace("/login");
      else setError(e instanceof HttpRequestError ? e.message : "Unable to update offer.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <DashboardShell title="My Placement" subtitle="Your placement profile, eligible drives, applications, interviews and offers." allowedRoles={["STUDENT"]}>
      <div className="acadlyx-content-standard space-y-6">
        <DashboardPageHeader
          title="My Placement"
          breadcrumbs={[{ label: "Student dashboard", href: "/student" }, { label: "Placement" }]}
          actions={(
            <button type="button" onClick={() => void load()} disabled={loading} className="acadlyx-button acadlyx-button-secondary">
              Refresh
            </button>
          )}
        />
        {error && <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700">{error}</div>}

        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["Placement status", profile?.profile?.placementStatus || "SEEKING"],
            ["Skills", profile?.skills.length ?? 0],
            ["Projects", profile?.projects.length ?? 0],
            ["Current resumes", profile?.resumes.length ?? 0],
          ].map(([label, value]) => (
            <article key={String(label)} className="rounded-2xl border bg-white p-5">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{label}</p>
              <p className="mt-2 text-2xl font-black text-slate-950">{loading ? "—" : String(value)}</p>
            </article>
          ))}
        </section>

        <section className="rounded-3xl border bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-slate-950">Profile readiness</h2>
          </div>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-600">Maintain skills, certifications, projects, resume and approved professional links. Academic enrollment and eligibility remain authoritative institutional records.</p><a href="/student/placements/profile" className="mt-4 inline-flex rounded-xl bg-slate-950 px-4 py-2 text-sm font-black text-white">Manage my placement profile</a>
          <div className="mt-5 flex flex-wrap gap-2">{[["Skills", profile?.skills.length], ["Certifications", profile?.certifications.length], ["Projects", profile?.projects.length], ["Resumes", profile?.resumes.length]].map(([a, b]) => <span key={String(a)} className="rounded-full bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700">{a}: {String(b ?? 0)}</span>)}</div>
        </section>

        <section className="rounded-3xl border bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="text-xl font-black text-slate-950">Placement season registration</h2><p className="mt-1 text-sm text-slate-600">Register for the season that includes your active academic batch. Your TPO verifies participation before season-specific placement activities.</p></div>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">{openSeasons.length} open season(s)</span>
          </div>
          <div className="mt-4 space-y-3">
            {openSeasons.map((season) => {
              const registration = season.registrations[0] || seasonRegistrations.find((item) => item.season.id === season.id);
              return <article key={season.id} className="rounded-2xl border p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div><h3 className="font-black text-slate-950">{season.name}</h3><p className="mt-1 text-xs text-slate-500">{season.code} · {season.academicYear?.name || "Academic year not linked"}</p>
                    <p className="mt-2 text-xs text-slate-600">Eligible batches: {season.batchLinks.map((item) => item.batch.name + " · " + item.batch.completionYear).join(", ")}</p>
                    {season.registrationDeadline && <p className="mt-1 text-xs text-slate-500">Register by {new Date(season.registrationDeadline).toLocaleString("en-IN")}</p>}
                  </div>
                  {registration && <span className={"rounded-full px-3 py-1 text-xs font-black " + (registration.status === "VERIFIED" ? "bg-emerald-100 text-emerald-800" : registration.status === "REJECTED" ? "bg-red-100 text-red-800" : "bg-amber-100 text-amber-800")}>{registration.status}</span>}
                </div>
                {registration?.reviewReason && <p className="mt-3 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">TPO review: {registration.reviewReason}</p>}
                {!registration && <div className="mt-4 space-y-3 border-t pt-4">
                  <label className="flex items-start gap-2 text-xs leading-5 text-slate-700">
                    <input type="checkbox" checked={Boolean(seasonConsent[season.id])} onChange={(event) => setSeasonConsent((current) => ({ ...current, [season.id]: event.target.checked }))} className="mt-0.5"/>
                    <span>I consent to participate in this placement season and allow the institution to use my academic and placement profile for eligibility checks, recruiter shortlisting and recruitment coordination.</span>
                  </label>
                  {season.requiresUndertaking && <label className="flex items-start gap-2 text-xs leading-5 text-slate-700">
                    <input type="checkbox" checked={Boolean(seasonUndertaking[season.id])} onChange={(event) => setSeasonUndertaking((current) => ({ ...current, [season.id]: event.target.checked }))} className="mt-0.5"/>
                    <span>I accept the placement undertaking required by this season.</span>
                  </label>}
                  <button type="button" onClick={() => void registerForSeason(season)} disabled={busy === "season:" + season.id || !seasonConsent[season.id] || (season.requiresUndertaking && !seasonUndertaking[season.id])} className="rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-black text-white disabled:opacity-40">{busy === "season:" + season.id ? "Submitting…" : "Register for season"}</button>
                </div>}
              </article>;
            })}
            {!loading && openSeasons.length === 0 && <p className="rounded-xl border border-dashed p-6 text-center text-sm text-slate-500">There are no open placement seasons for your active academic batch.</p>}
          </div>
          {seasonRegistrations.length > 0 && <div className="mt-5 border-t pt-4">
            <h3 className="text-sm font-black text-slate-900">My season registration history</h3>
            <div className="mt-3 space-y-2">
              {seasonRegistrations.map((registration) => <div key={registration.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3">
                <div><p className="text-sm font-bold text-slate-800">{registration.season.name}</p><p className="text-xs text-slate-500">Submitted {new Date(registration.submittedAt).toLocaleString("en-IN")}</p>{registration.reviewReason && <p className="mt-1 text-xs text-slate-600">Review: {registration.reviewReason}</p>}</div>
                <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-slate-700">{registration.status}</span>
              </div>)}
            </div>
          </div>}
        </section>

        <section className="rounded-3xl border bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-black text-slate-950">My placement applications</h2><span className="text-xs text-slate-500">{applications.length} application(s)</span></div>
          <div className="mt-4 space-y-3">
            {applications.map((application) => <article key={application.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4">
              <div className="min-w-0"><p className="text-sm font-bold text-slate-900">{application.opportunity.title}</p><p className="text-xs text-slate-500">{application.opportunity.organization} · Applied {new Date(application.appliedAt).toLocaleDateString("en-IN")}</p></div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">{application.status.replaceAll("_", " ")}</span>
                {["APPLICATION_SUBMITTED", "SHORTLISTED", "TEST", "INTERVIEW"].includes(application.status) && <button type="button" onClick={() => void withdrawApplication(application)} disabled={busy === "withdraw:" + application.id} className="rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-700 disabled:opacity-50">{busy === "withdraw:" + application.id ? "Withdrawing…" : "Withdraw"}</button>}
              </div>
            </article>)}
            {!loading && applications.length === 0 && <p className="rounded-xl border border-dashed p-6 text-center text-sm text-slate-500">You have not submitted any placement applications.</p>}
          </div>
        </section>

        <section className="rounded-3xl border bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-black text-slate-950">Career opportunities</h2><span className="text-xs font-bold text-slate-500">{opportunities.length} available</span></div>
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            {opportunities.map((opportunity) => {
              const existing = applications.find((application) => application.opportunity.id === opportunity.id);
              return <article key={opportunity.id} className="rounded-2xl border p-5">
                <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-black text-slate-950">{opportunity.title}</h3><p className="text-sm font-semibold text-slate-600">{opportunity.organization}</p></div>{opportunity.targetRole && <span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-bold text-slate-700">{opportunity.targetRole.name}</span>}</div>
                {opportunity.description && <p className="mt-3 text-sm leading-6 text-slate-600">{opportunity.description}</p>}
                {opportunity.deadline && <p className="mt-3 text-xs text-slate-500">Apply by {new Date(opportunity.deadline).toLocaleString("en-IN")}</p>}
                {existing && <p className="mt-3 text-xs font-bold text-emerald-700">Application status: {existing.status.replaceAll("_", " ")}</p>}
                <button type="button" onClick={() => void applyToOpportunity(opportunity.id)} disabled={Boolean(existing) || busy === "opportunity:" + opportunity.id} className="mt-4 min-h-11 w-full rounded-xl bg-emerald-700 px-4 py-2 text-sm font-black text-white disabled:opacity-40">{busy === "opportunity:" + opportunity.id ? "Applying…" : existing ? "Already applied" : "Apply to opportunity"}</button>
              </article>;
            })}
            {!loading && opportunities.length === 0 && <p className="py-6 text-sm text-slate-500 lg:col-span-2">No standalone career opportunities are currently available.</p>}
          </div>
        </section>

        <section className="rounded-3xl border bg-white p-6">
          <div className="flex items-center justify-between"><h2 className="text-xl font-black text-slate-950">Eligible placement drives</h2><span className="text-xs font-bold text-slate-500">{drives.length} visible</span></div>
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            {drives.map((drive) => (
              <article key={drive.id} className="rounded-2xl border p-5">
                <div className="flex justify-between gap-4"><div><p className="text-lg font-black text-slate-950">{drive.title}</p><p className="text-sm font-semibold text-slate-600">{drive.company.name}</p></div><span className="h-fit rounded-full bg-emerald-50 px-2 py-1 text-[11px] font-black text-emerald-700">{drive.status}</span></div>
                {drive.applicationDeadline && <p className="mt-3 text-xs text-slate-500">Apply by {new Date(drive.applicationDeadline).toLocaleString("en-IN")}</p>}
                {drive.eligibility && !drive.eligibility.eligible && <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3"><p className="text-xs font-black text-amber-900">Eligibility requirements not met</p><ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-amber-800">{drive.eligibility.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul></div>}
                {drive.eligibility?.eligible && <p className="mt-3 text-xs font-semibold text-emerald-700">You meet the recorded eligibility criteria.</p>}
                <button onClick={() => void apply(drive.id)} disabled={busy === drive.id || drive.status !== "APPLICATION_OPEN" || drive.eligibility?.eligible === false} className="mt-4 min-h-11 w-full rounded-xl bg-emerald-700 px-4 py-2 text-sm font-black text-white disabled:opacity-40">{busy === drive.id ? "Applying…" : drive.status !== "APPLICATION_OPEN" ? "Applications unavailable" : drive.eligibility?.eligible === false ? "Not eligible for this drive" : "Apply to drive"}</button>
              </article>
            ))}
            {!loading && drives.length === 0 && <p className="py-8 text-center text-sm text-slate-500 lg:col-span-2">No published placement drives are currently available.</p>}
          </div>
        </section>

        <section className="rounded-3xl border bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="text-xl font-black text-slate-950">My placement calendar</h2><p className="mt-1 text-sm text-slate-600">Personal schedule synchronised from your published drives, assigned rounds, activities and joining information. Refreshes when you return to this tab and periodically while it is open.</p></div>
            <div className="flex items-center gap-2"><span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">{calendarItems.length} event(s)</span><button type="button" onClick={() => void refreshCalendar()} disabled={loading} className="rounded-xl border px-3 py-2 text-xs font-bold disabled:opacity-50">Refresh calendar</button></div>
          </div>
          <div className="mt-4 space-y-3">
            {calendarItems.map((item) => <article key={item.id} className={"rounded-2xl border p-4 " + (item.status === "CANCELLED" ? "border-red-200 bg-red-50/40" : "bg-white")}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><h3 className="font-black text-slate-950">{item.title}</h3><p className="mt-1 text-sm text-slate-600">{item.company} · {item.type.replaceAll("_", " ")}</p></div>
                <span className={"rounded-full px-3 py-1 text-xs font-black " + (item.status === "CANCELLED" ? "bg-red-100 text-red-800" : "bg-emerald-50 text-emerald-800")}>{item.status.replaceAll("_", " ")}</span>
              </div>
              <p className="mt-2 text-sm font-semibold text-slate-800">{new Date(item.startsAt).toLocaleString("en-IN")}{item.endsAt ? " – " + new Date(item.endsAt).toLocaleString("en-IN") : ""}</p>
              {item.venue && <p className="mt-1 text-sm text-slate-600">Venue / link: {item.venue}</p>}
              <a href={item.actionUrl || "/student/placements"} className="mt-3 inline-flex rounded-lg border px-3 py-2 text-xs font-bold text-slate-800">Open placement details</a>
            </article>)}
            {!loading && calendarItems.length === 0 && <p className="py-6 text-center text-sm text-slate-500">Your placement calendar is clear. New assigned events appear here automatically.</p>}
          </div>
        </section>

        <section className="rounded-3xl border bg-white p-6">
          <div className="flex items-center justify-between gap-3"><h2 className="text-xl font-black text-slate-950">My placement tests</h2><span className="text-xs font-bold text-slate-500">{tests.length} scheduled</span></div>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {tests.map((test) => <article key={test.id} className="rounded-2xl border p-4">
              <p className="font-black text-slate-950">{test.title}</p>
              <p className="mt-1 text-sm text-slate-600">{test.drive.company.name} · {test.drive.title}</p>
              <p className="mt-2 text-xs text-slate-500">{new Date(test.scheduledAt).toLocaleString("en-IN")} · {test.mode}</p>
              {test.participants[0] && <span className="mt-3 inline-flex rounded-full bg-slate-100 px-3 py-1 text-xs font-black">{test.participants[0].resultStatus}</span>}
            </article>)}
            {!loading && tests.length === 0 && <p className="py-6 text-center text-sm text-slate-500 md:col-span-2">No placement tests are scheduled for you.</p>}
          </div>
        </section>

        <section className="rounded-3xl border bg-white p-6">
          <div className="flex items-center justify-between gap-3"><h2 className="text-xl font-black text-slate-950">My scheduled interviews</h2><span className="text-xs font-bold text-slate-500">{interviews.length} scheduled</span></div>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {interviews.map((interview) => <article key={interview.id} className="rounded-2xl border p-4">
              <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-black text-slate-950">{interview.roundType} · Round {interview.roundNumber}</p><p className="text-sm text-slate-600">{interview.drive.company.name} · {interview.drive.title}</p></div><span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-black text-slate-700">{interview.status}</span></div>
              <p className="mt-3 text-xs text-slate-500">{new Date(interview.startsAt).toLocaleString("en-IN")}{interview.endsAt ? " – " + new Date(interview.endsAt).toLocaleTimeString("en-IN") : ""}</p>
              {interview.venue && <p className="mt-1 text-sm text-slate-600">Venue: {interview.venue}</p>}
              {interview.onlineLink && <a href={interview.onlineLink} target="_blank" rel="noreferrer" className="mt-3 inline-flex acadlyx-button acadlyx-button-primary px-3 py-2 text-xs font-semibold">Join interview</a>}
            </article>)}
            {!loading && interviews.length === 0 && <p className="py-6 text-center text-sm text-slate-500 md:col-span-2">No interviews assigned to you yet.</p>}
          </div>
        </section>
        <section className="rounded-3xl border bg-white p-6">
          <h2 className="text-xl font-black text-slate-950">My applications</h2>
          <div className="mt-4 space-y-3">
            {applications.map((application) => <div key={application.id} className="flex flex-col gap-2 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between"><div><p className="font-black text-slate-950">{application.opportunity.title}</p><p className="text-sm text-slate-600">{application.opportunity.organization}</p></div><span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-black">{application.status}</span></div>)}
            {!loading && applications.length === 0 && <p className="py-8 text-center text-sm text-slate-500">You have not submitted a placement application yet.</p>}
          </div>
        </section>

        <section className="rounded-3xl border bg-white p-6">
          <h2 className="text-xl font-black text-slate-950">My offers</h2>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {offers.map((offer) => (
              <article key={offer.id} className="rounded-2xl border p-4">
                <div className="flex justify-between gap-3"><div><p className="font-black">{offer.company.name}</p><p className="text-sm text-slate-600">{offer.role}</p></div><span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-black text-emerald-700">{offer.status}</span></div>
                <p className="mt-3 text-sm font-bold">{offer.totalCtc == null ? "Package not disclosed" : offer.currency + " " + Number(offer.totalCtc).toLocaleString("en-IN")}</p>
                {offer.responseDeadline && <p className="mt-1 text-xs font-semibold text-slate-600">Respond by: {new Date(offer.responseDeadline).toLocaleString("en-IN")}</p>}
                {offer.joiningDate && <p className="mt-1 text-xs text-slate-500">Joining: {new Date(offer.joiningDate).toLocaleDateString("en-IN")}</p>}
                {offer.status === "OFFERED" && offer.responseDeadline && new Date(offer.responseDeadline).getTime() < Date.now() && <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs font-semibold text-amber-900">The response deadline has passed. Contact your Placement Cell for assistance.</p>}
                {offer.status === "OFFERED" && <div className="mt-3 flex gap-2"><button disabled={busy === offer.id + "ACCEPTED" || Boolean(offer.responseDeadline && new Date(offer.responseDeadline).getTime() < Date.now())} onClick={() => void updateOffer(offer.id, "ACCEPTED")} className="rounded-xl bg-slate-950 px-3 py-2 text-xs font-black text-white disabled:opacity-50">Accept</button><button disabled={busy === offer.id + "REJECTED" || Boolean(offer.responseDeadline && new Date(offer.responseDeadline).getTime() < Date.now())} onClick={() => void updateOffer(offer.id, "REJECTED")} className="rounded-xl border px-3 py-2 text-xs font-black disabled:opacity-50">Reject</button></div>}
              </article>
            ))}
            {!loading && offers.length === 0 && <p className="py-8 text-center text-sm text-slate-500 md:col-span-2">No placement offers yet.</p>}
          </div>
        </section>
      </div>
    </DashboardShell>
  );
}
