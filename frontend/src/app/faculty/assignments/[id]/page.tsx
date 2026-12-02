"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { DashboardCard } from "@/components/dashboard/DashboardCard";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { DashboardPageHeader } from "@/components/dashboard/DashboardPageHeader";
import { ErrorState, LoadingState } from "@/components/ui/AcadlyxDesignSystem";
import { StatusBadge } from "@/components/dashboard/StatusBadge";
import { AuthRequiredError, isAuthenticated } from "@/lib/auth";
import {
  getAssignment,
  getAssignmentSubmissions,
  reviewSubmission,
  updateAssignment,
} from "@/lib/academicsApi";
import { AssignmentData, RosterSubmissionRow } from "@/types/academics";

type ViewState = "loading" | "ready" | "error";

function ReviewRow({
  assignmentId,
  row,
  maxMarks,
  onReviewed,
}: {
  assignmentId: string;
  row: RosterSubmissionRow;
  maxMarks: number;
  onReviewed: () => void;
}) {
  const [marks, setMarks] = useState(row.submission?.marksAwarded ?? 0);
  const [feedback, setFeedback] = useState(row.submission?.feedback ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleReview() {
    setSaving(true);
    setError("");
    try {
      await reviewSubmission(assignmentId, row.studentId, { marksAwarded: marks, feedback });
      onReviewed();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save review");
    } finally {
      setSaving(false);
    }
  }

  return (
    <li className="py-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-slate-800">
            {row.firstName} {row.lastName}
          </p>
          <p className="text-xs text-slate-400">{row.rollNumber ?? "N/A"}</p>
        </div>
        {!row.submission && <StatusBadge tone="danger">Not submitted</StatusBadge>}
        {row.submission?.status === "SUBMITTED" && <StatusBadge tone="warning">To review</StatusBadge>}
        {row.submission?.status === "LATE" && <StatusBadge tone="warning">Late, awaiting review</StatusBadge>}
        {row.submission?.status === "REVIEWED" && <StatusBadge tone="success">Reviewed</StatusBadge>}
      </div>

      {row.submission && (
        <div className="mt-2 rounded-lg bg-slate-50 p-3">
          {row.submission.content && (
            <p className="mb-2 whitespace-pre-wrap text-xs text-slate-600">{row.submission.content}</p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="number"
              min={0}
              max={maxMarks}
              value={marks}
              onChange={(e) => setMarks(Number(e.target.value))}
              className="w-20 rounded border border-slate-300 px-2 py-1 text-sm"
            />
            <span className="text-xs text-slate-400">/ {maxMarks}</span>
            <input
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              placeholder="Feedback (optional)"
              className="flex-1 min-w-[160px] rounded border border-slate-300 px-2 py-1 text-sm"
            />
            <button
              type="button"
              onClick={handleReview}
              disabled={saving}
              className="rounded-lg bg-acadlyx-primary px-3 py-1 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
            >
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
          {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
        </div>
      )}
    </li>
  );
}

export default function FacultyAssignmentDetailPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const [state, setState] = useState<ViewState>("loading");
  const [assignment, setAssignment] = useState<AssignmentData | null>(null);
  const [rows, setRows] = useState<RosterSubmissionRow[]>([]);
  const [errorMessage, setErrorMessage] = useState("");

  async function load() {
    const [a, r] = await Promise.all([
      getAssignment(params.id),
      getAssignmentSubmissions(params.id),
    ]);
    setAssignment(a);
    setRows(r);
  }

  useEffect(() => {
    if (!isAuthenticated()) {
      router.replace("/login");
      return;
    }
    load()
      .then(() => setState("ready"))
      .catch((err: Error) => {
        if (err instanceof AuthRequiredError) {
          router.replace("/login");
          return;
        }
        setErrorMessage(err.message);
        setState("error");
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.id, router]);

  async function togglePublish() {
    if (!assignment) return;
    await updateAssignment(assignment.id, {
      status: assignment.status === "PUBLISHED" ? "DRAFT" : "PUBLISHED",
    });
    await load();
  }

  if (state === "loading") {
    return (
      <DashboardShell title="Assignment Review" subtitle="Review and publish coursework" allowedRoles={["FACULTY"]}>
        <div className="acadlyx-content-standard space-y-5">
          <DashboardPageHeader title="Assignment Review" breadcrumbs={[{ label: "Faculty dashboard", href: "/faculty" }, { label: "Assignments", href: "/faculty/assignments" }]} />
          <LoadingState label="Loading assignment" />
        </div>
      </DashboardShell>
    );
  }

  if (state === "error" || !assignment) {
    return (
      <DashboardShell title="Assignment Review" subtitle="Review and publish coursework" allowedRoles={["FACULTY"]}>
        <div className="acadlyx-content-standard space-y-5">
          <DashboardPageHeader title="Assignment Review" breadcrumbs={[{ label: "Faculty dashboard", href: "/faculty" }, { label: "Assignments", href: "/faculty/assignments" }]} />
          <ErrorState title="Assignment could not be loaded" description={errorMessage || "The requested assignment is unavailable."} />
        </div>
      </DashboardShell>
    );
  }

  const submittedCount = rows.filter((r) => r.submission).length;

  return (
    <DashboardShell title="Assignment Review" subtitle="Review student submissions and publication status" allowedRoles={["FACULTY"]}>
      <div className="acadlyx-content-standard space-y-5">
        <DashboardPageHeader
          title={`${assignment.courseOffering.course.code}: ${assignment.title}`}
          breadcrumbs={[{ label: "Faculty dashboard", href: "/faculty" }, { label: "Assignments", href: "/faculty/assignments" }]}
          actions={(
            <button type="button" onClick={togglePublish} className="acadlyx-button acadlyx-button-secondary">
              {assignment.status === "PUBLISHED" ? "Unpublish" : "Publish"}
            </button>
          )}
        />
        <p className="text-sm text-slate-600">{submittedCount}/{rows.length} submitted · {assignment.maxMarks} marks</p>

        <DashboardCard title="Submissions">
          <ul className="divide-y divide-slate-100">
            {rows.map((row) => (
              <ReviewRow
                key={row.studentId}
                assignmentId={assignment.id}
                row={row}
                maxMarks={assignment.maxMarks}
                onReviewed={load}
              />
            ))}
          </ul>
        </DashboardCard>
      </div>
    </DashboardShell>
  );
}
