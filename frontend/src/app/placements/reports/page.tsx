"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AuthRequiredError, authedFetch, HttpRequestError } from "@/lib/auth";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { DashboardPageHeader } from "@/components/dashboard/DashboardPageHeader";
import DataExportActions from "@/components/dashboard/DataExportActions";

type Metrics = {
  seasonId: string | null;
  seasonName: string | null;
  companies: number;
  drives: number;
  openDrives: number;
  applications: number;
  offers: number;
  acceptedOffers: number;
  joinedOffers: number;
  placedStudents: number;
  activeStudents: number;
  placementDenominator: string;
  placementRate: number;
  offerAcceptanceRate: number;
  joiningRate: number;
  averagePackage: number;
  medianPackage: number;
  highestPackage: number;
  lowestPackage: number;
};
type SeasonOption = { id: string; name: string; code: string; status: string };

export default function PlacementReportsPage() {
  const router = useRouter();
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [seasons, setSeasons] = useState<SeasonOption[]>([]);
  const [seasonId, setSeasonId] = useState("ALL");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [seasonResponse, metricResponse] = await Promise.all([
        authedFetch<{ data: SeasonOption[] }>("/placements/seasons"),
        authedFetch<{ data: Metrics }>("/placements/metrics" + (seasonId === "ALL" ? "" : "?seasonId=" + encodeURIComponent(seasonId))),
      ]);
      setSeasons(seasonResponse.data || []);
      setMetrics(metricResponse.data || null);
    } catch (cause) {
      if (cause instanceof AuthRequiredError) {
        router.replace("/login");
        return;
      }
      setError(cause instanceof HttpRequestError ? cause.message : "Unable to load placement intelligence.");
    } finally {
      setLoading(false);
    }
  }, [router, seasonId]);

  useEffect(() => { void load(); }, [load]);

  const denominatorLabel = metrics?.placementDenominator === "SEASON_BATCH_ACTIVE_ENROLLMENTS"
    ? "Active students in season batches"
    : "Active enrolled students institution-wide";
  const rows: Array<[string, string]> = metrics ? [
    ["Companies", String(metrics.companies)],
    ["Drives", String(metrics.drives)],
    ["Open / in-progress drives", String(metrics.openDrives)],
    ["Applications", String(metrics.applications)],
    ["Offers", String(metrics.offers)],
    ["Accepted offers", String(metrics.acceptedOffers)],
    ["Verified joining offers", String(metrics.joinedOffers)],
    ["Verified placed students", String(metrics.placedStudents)],
    [denominatorLabel, String(metrics.activeStudents)],
    ["Verified placement rate", metrics.placementRate + "%"],
    ["Offer acceptance rate", metrics.offerAcceptanceRate + "%"],
    ["Joining conversion rate", metrics.joiningRate + "%"],
    ["Average verified package", "INR " + Number(metrics.averagePackage || 0).toLocaleString("en-IN")],
    ["Median verified package", "INR " + Number(metrics.medianPackage || 0).toLocaleString("en-IN")],
    ["Highest verified package", "INR " + Number(metrics.highestPackage || 0).toLocaleString("en-IN")],
    ["Lowest verified package", "INR " + Number(metrics.lowestPackage || 0).toLocaleString("en-IN")],
  ] : [];

  return (
    <DashboardShell title="Placement Intelligence" subtitle="Placement outcomes count only verified joinings. Select a placement season to report against its configured batch cohort." allowedRoles={["PLACEMENT"]}>
      <div className="acadlyx-content-standard space-y-6">
        <DashboardPageHeader
          title="Placement Intelligence"
          breadcrumbs={[{ label: "Placement command centre", href: "/placements" }, { label: "Reports" }]}
          actions={<button type="button" onClick={() => void load()} disabled={loading} className="acadlyx-button acadlyx-button-secondary">{loading ? "Refreshing…" : "Refresh"}</button>}
        />
        {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}
        <section className="rounded-2xl border bg-white p-4">
          <label className="flex flex-col gap-1 text-sm font-semibold text-slate-700 sm:max-w-xl">Reporting period
            <select value={seasonId} onChange={(event) => setSeasonId(event.target.value)} className="rounded-xl border bg-white px-3 py-3 font-normal">
              <option value="ALL">Institution-wide active enrolment</option>
              {seasons.map((season) => <option key={season.id} value={season.id}>{season.name} · {season.code} · {season.status.replaceAll("_", " ")}</option>)}
            </select>
          </label>
          {metrics?.seasonName && <p className="mt-2 text-xs text-slate-500">Season: {metrics.seasonName}. Denominator: active enrollments in the season&apos;s configured batch cohort.</p>}
          {!metrics?.seasonName && <p className="mt-2 text-xs text-slate-500">Institution-wide denominator: active student enrollments. A configurable graduating-batch denominator is not yet available.</p>}
        </section>
        {loading && !metrics && <div role="status" className="rounded-xl border bg-white p-5 text-sm text-slate-500">Loading placement metrics…</div>}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {rows.map(([label, value]) => <article key={label} className="rounded-2xl border bg-white p-5"><p className="text-xs font-bold uppercase text-slate-500">{label}</p><p className="mt-2 text-2xl font-black tabular-nums text-slate-950">{loading ? "—" : value}</p></article>)}
        </section>
        <section className="space-y-3">
          <h2 className="text-lg font-black text-slate-950">Placement data exports</h2>
          <p className="text-sm text-slate-600">The summary above supports season selection. The detailed export actions still use their existing dataset-wide filters; season-aware export filtering is a remaining item.</p>
          <DataExportActions type={["placement-companies", "placement-drives", "placement-openings", "placement-applications", "placement-offers", "placement-visits", "placement-tests", "placement-interviews"]} />
        </section>
      </div>
    </DashboardShell>
  );
}
