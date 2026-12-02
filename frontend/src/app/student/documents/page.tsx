"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { DashboardPageHeader } from "@/components/dashboard/DashboardPageHeader";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/AcadlyxDesignSystem";
import { AuthRequiredError } from "@/lib/auth";
import {
  getMyDocuments,
  PortalDocument,
} from "@/lib/portalApi";

export default function StudentDocumentsPage() {
  const [documents, setDocuments] = useState<PortalDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setDocuments(await getMyDocuments());
    } catch (reason) {
      setError(
        reason instanceof AuthRequiredError
          ? "Your session has expired. Please sign in again."
          : reason instanceof Error
            ? reason.message
            : "Unable to load your documents.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <DashboardShell
      title="Documents"
      subtitle="Your institution documents and academic records"
      allowedRoles={["STUDENT"]}
    >
      <main className="acadlyx-content-standard space-y-5">
        <DashboardPageHeader
          title="Documents"
          breadcrumbs={[{ label: "Student dashboard", href: "/student" }, { label: "Documents" }]}
          actions={(
            <button
              type="button"
              onClick={() => void load()}
              disabled={loading}
              className="acadlyx-button acadlyx-button-secondary"
            >
              Refresh
            </button>
          )}
        />

        {error ? (
          <ErrorState
            title="Documents could not be loaded"
            description={error}
            action={(
              <button type="button" onClick={() => void load()} className="acadlyx-button acadlyx-button-primary">
                Try again
              </button>
            )}
          />
        ) : loading ? (
          <LoadingState label="Loading documents" />
        ) : documents.length === 0 ? (
          <EmptyState title="No documents available" description="Documents published for your account will appear here." />
        ) : (
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="divide-y divide-slate-100">
              {documents.map((document) => (
                <article
                  key={document.id}
                  className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900">{document.title}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      {document.type || "Document"} ·{" "}
                      {new Date(document.createdAt).toLocaleDateString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}
                    </p>
                  </div>
                  <a
                    href={document.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex w-fit shrink-0 items-center rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-100"
                  >
                    Open document →
                  </a>
                </article>
              ))}
            </div>
          </section>
        )}
      </main>
    </DashboardShell>
  );
}
