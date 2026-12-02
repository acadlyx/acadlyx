"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { getCurrentUser } from "@/lib/auth";
import { Employee } from "@/lib/hrApi";
import {
  createEmployeeDocument, createOnboardingTask, EmployeeDocumentRecord,
  getEmployeeFileDelivery, listEmployeeDocuments, listHrEmployees, listOnboardingTasks,
  OnboardingTaskRecord, updateEmployeeDocumentStatus, updateOnboardingTask, uploadEmployeeFile,
} from "@/lib/hrPeopleOpsApi";

const documentCategories = ["IDENTITY", "EDUCATION", "EXPERIENCE", "ADDRESS", "BANK", "TAX", "CONTRACT", "OTHER"] as const;
const nextTask: Record<OnboardingTaskRecord["status"], OnboardingTaskRecord["status"] | null> = {
  PENDING: "IN_PROGRESS", IN_PROGRESS: "COMPLETED", COMPLETED: null, WAIVED: null,
};

export default function HrPeopleOperationsPage() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [employeeId, setEmployeeId] = useState("");
  const [documents, setDocuments] = useState<EmployeeDocumentRecord[]>([]);
  const [tasks, setTasks] = useState<OnboardingTaskRecord[]>([]);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [documentTitle, setDocumentTitle] = useState("");
  const [category, setCategory] = useState<(typeof documentCategories)[number]>("IDENTITY");
  const [issueDate, setIssueDate] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDescription, setTaskDescription] = useState("");
  const [taskDueDate, setTaskDueDate] = useState("");
  const canManageDocuments = permissions.includes("hr.documents.manage");
  const canManageTasks = permissions.includes("hr.onboarding.manage");
  const selected = employees.find((person) => person.id === employeeId);

  const reloadEmployee = useCallback(async (id: string) => {
    const [docResult, taskResult] = await Promise.all([
      listEmployeeDocuments(id),
      listOnboardingTasks(id),
    ]);
    setDocuments(docResult.items);
    setTasks(taskResult.items);
  }, []);

  const loadEmployees = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [people, current] = await Promise.all([listHrEmployees(), getCurrentUser()]);
      setEmployees(people);
      setPermissions(current?.permissions ?? []);
      setEmployeeId((currentId) => currentId && people.some((person) => person.id === currentId)
        ? currentId : people[0]?.id ?? "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load HR records");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadEmployees(); }, [loadEmployees]);
  useEffect(() => {
    if (!employeeId) {
      setDocuments([]);
      setTasks([]);
      return;
    }
    void reloadEmployee(employeeId).catch((err) => {
      setError(err instanceof Error ? err.message : "Unable to load employee records");
    });
  }, [employeeId, reloadEmployee]);

  async function chooseEmployee(id: string) {
    setError("");
    setEmployeeId(id);
  }

  async function submitDocument(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!employeeId || !file || !documentTitle.trim()) return;
    setSaving(true);
    setError("");
    try {
      const uploaded = await uploadEmployeeFile(employeeId, file);
      await createEmployeeDocument(employeeId, {
        fileAssetId: uploaded.id, title: documentTitle.trim(), category,
        issueDate: issueDate || undefined, expiryDate: expiryDate || undefined,
      });
      setFile(null);
      setDocumentTitle("");
      setIssueDate("");
      setExpiryDate("");
      await reloadEmployee(employeeId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save personnel document");
    } finally {
      setSaving(false);
    }
  }

  async function submitTask(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!employeeId || !taskTitle.trim()) return;
    setSaving(true);
    setError("");
    try {
      await createOnboardingTask(employeeId, {
        title: taskTitle.trim(), description: taskDescription || undefined,
        dueDate: taskDueDate || undefined, isRequired: true,
      });
      setTaskTitle("");
      setTaskDescription("");
      setTaskDueDate("");
      await reloadEmployee(employeeId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create onboarding task");
    } finally {
      setSaving(false);
    }
  }

  async function changeTask(task: OnboardingTaskRecord, status: OnboardingTaskRecord["status"]) {
    const completionNote = status === "WAIVED" ? window.prompt("Reason for waiving this task") || "" : undefined;
    if (status === "WAIVED" && !(completionNote ?? "").trim()) return;
    setError("");
    try {
      await updateOnboardingTask(task.id, { status, completionNote });
      await reloadEmployee(employeeId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update onboarding task");
    }
  }

  async function openDocument(fileId: string) {
    setError("");
    try {
      const delivery = await getEmployeeFileDelivery(fileId);
      window.location.assign(delivery.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to open private document");
    }
  }

  async function verifyDocument(document: EmployeeDocumentRecord, status: "VERIFIED" | "REJECTED") {
    const note = status === "REJECTED" ? window.prompt("Reason for rejecting this document") || "" : undefined;
    if (status === "REJECTED" && !(note ?? "").trim()) return;
    setError("");
    try {
      await updateEmployeeDocumentStatus(document.id, status, note);
      await reloadEmployee(employeeId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update personnel document");
    }
  }

  return (
    <DashboardShell title="People Operations" subtitle="Employee onboarding and secure personnel files" allowedRoles={["HR"]}>
      <main className="mx-auto w-full max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="mb-2 text-sm text-slate-500"><Link href="/hr" className="hover:underline">HR Management</Link> / People Operations</p>
            <h1 className="text-3xl font-semibold tracking-tight text-slate-950">People Operations</h1>
            <p className="mt-1 text-sm text-slate-500">Manage employee onboarding tasks and verified personnel files.</p>
          </div>
          <Link href="/hr/recruitment" className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700">Recruitment</Link>
        </header>

        {error ? <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div> : null}

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <label htmlFor="hr-employee" className="block text-sm font-semibold text-slate-700">Employee</label>
          <select id="hr-employee" className="input mt-2 w-full max-w-xl" value={employeeId} disabled={loading} onChange={(event) => void chooseEmployee(event.target.value)}>
            <option value="">Select employee</option>
            {employees.map((person) => <option key={person.id} value={person.id}>{person.employeeCode} · {person.user.firstName} {person.user.lastName} · {person.designation}</option>)}
          </select>
          {selected ? <p className="mt-2 text-xs text-slate-500">{selected.department?.name || "No department"} · Joined {new Date(selected.joiningDate).toLocaleDateString()}</p> : null}
        </section>

        {loading ? <p className="text-sm text-slate-500">Loading personnel records…</p> : null}

        {selected ? (
          <div className="grid gap-6 xl:grid-cols-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-semibold text-slate-900">Onboarding checklist</h2>
                <span className="text-xs text-slate-500">{tasks.filter((task) => task.status === "COMPLETED" || task.status === "WAIVED").length}/{tasks.length} completed or waived</span>
              </div>
              {canManageTasks ? (
                <form onSubmit={submitTask} className="mb-5 grid gap-3 rounded-xl bg-slate-50 p-4">
                  <input className="input" placeholder="Onboarding task" maxLength={160} required value={taskTitle} onChange={(event) => setTaskTitle(event.target.value)} />
                  <textarea className="input" rows={2} placeholder="Instructions (optional)" value={taskDescription} onChange={(event) => setTaskDescription(event.target.value)} />
                  <div className="flex flex-wrap items-center gap-3">
                    <input aria-label="Task due date" className="input" type="date" value={taskDueDate} onChange={(event) => setTaskDueDate(event.target.value)} />
                    <button type="submit" disabled={saving} className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white">{saving ? "Saving…" : "Add task"}</button>
                  </div>
                </form>
              ) : null}
              {tasks.length ? (
                <ul className="divide-y divide-slate-100">
                  {tasks.map((task) => (
                    <li key={task.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <div>
                        <p className="text-sm font-semibold text-slate-800">{task.title}{task.isRequired ? <span className="ml-2 text-xs text-rose-600">Required</span> : null}</p>
                        <p className="text-xs text-slate-500">{task.status.replace("_", " ")}{task.dueDate ? " · Due " + new Date(task.dueDate).toLocaleDateString() : ""}{task.assignedTo ? " · " + task.assignedTo.firstName + " " + task.assignedTo.lastName : ""}</p>
                        {task.completionNote ? <p className="mt-1 text-xs text-slate-500">{task.completionNote}</p> : null}
                      </div>
                      {canManageTasks && nextTask[task.status] ? (
                        <div className="flex gap-2">
                          <button type="button" onClick={() => void changeTask(task, nextTask[task.status]!)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold">{nextTask[task.status] === "COMPLETED" ? "Complete" : "Start"}</button>
                          <button type="button" onClick={() => void changeTask(task, "WAIVED")} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs">Waive</button>
                        </div>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : <p className="py-6 text-sm text-slate-500">No onboarding tasks recorded for this employee.</p>}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="mb-4 text-lg font-semibold text-slate-900">Personnel documents</h2>
              {canManageDocuments ? (
                <form onSubmit={submitDocument} className="mb-5 grid gap-3 rounded-xl bg-slate-50 p-4">
                  <input className="input" required maxLength={160} placeholder="Document title" value={documentTitle} onChange={(event) => setDocumentTitle(event.target.value)} />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <select className="input" value={category} onChange={(event) => setCategory(event.target.value as (typeof documentCategories)[number])}>{documentCategories.map((item) => <option key={item} value={item}>{item}</option>)}</select>
                    <input className="input" aria-label="Personnel document file" type="file" accept=".pdf,image/jpeg,image/png,image/webp" required onChange={(event) => setFile(event.target.files?.[0] || null)} />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="text-xs text-slate-500">Issue date<input className="input mt-1" type="date" value={issueDate} onChange={(event) => setIssueDate(event.target.value)} /></label>
                    <label className="text-xs text-slate-500">Expiry date<input className="input mt-1" type="date" value={expiryDate} onChange={(event) => setExpiryDate(event.target.value)} /></label>
                  </div>
                  <button type="submit" disabled={saving || !file} className="justify-self-start rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white">{saving ? "Uploading…" : "Upload private document"}</button>
                  <p className="text-xs text-slate-500">Private tenant storage. HR document permissions are required.</p>
                </form>
              ) : null}
              {documents.length ? (
                <ul className="divide-y divide-slate-100">
                  {documents.map((document) => (
                    <li key={document.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-800">{document.title}</p>
                        <p className="text-xs text-slate-500">{document.category} · {document.fileAsset.originalName} · {document.status.replaceAll("_", " ")}</p>
                        {document.expiryDate ? <p className="text-xs text-slate-500">Expires {new Date(document.expiryDate).toLocaleDateString()}</p> : null}
                        {document.verificationNote ? <p className="text-xs text-rose-600">{document.verificationNote}</p> : null}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button type="button" onClick={() => void openDocument(document.fileAsset.id)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold">Open</button>
                        {canManageDocuments && document.status === "PENDING_VERIFICATION" ? <>
                          <button type="button" onClick={() => void verifyDocument(document, "VERIFIED")} className="rounded-lg border border-emerald-200 px-3 py-1.5 text-xs">Verify</button>
                          <button type="button" onClick={() => void verifyDocument(document, "REJECTED")} className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs">Reject</button>
                        </> : null}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : <p className="py-6 text-sm text-slate-500">No personnel files recorded.</p>}
            </section>
          </div>
        ) : !loading ? <div className="rounded-2xl border border-dashed border-slate-300 px-6 py-12 text-center text-sm text-slate-500">Create an employee record before managing onboarding or personnel files.</div> : null}
      </main>
    </DashboardShell>
  );
}
