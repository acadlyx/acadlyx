"use client";

import { useMemo, useState } from "react";
import { DashboardCard } from "@/components/dashboard/DashboardCard";
import { DashboardPageHeader } from "@/components/dashboard/DashboardPageHeader";

export type Phase2Module =
  | "admissions"
  | "enrollment"
  | "promotion"
  | "library"
  | "faculty"
  | "hr"
  | "leave"
  | "reports"
  | "users"
  | "settings";

type ModuleConfig = {
  title: string;
  action: string;
  columns: string[];
  rows: string[][];
  metrics: [string, string, string][];
  fields: string[];
};

const configs: Record<Phase2Module, ModuleConfig> = {
  admissions: {
    title: "Admission Management",
    action: "New admission",
    columns: ["Applicant", "Program", "Applied on", "Status"],
    rows: [
      ["Aarav Sharma", "B.Tech CSE", "20 Sep 2026", "Under review"],
      ["Ananya Gupta", "BBA", "19 Sep 2026", "Documents pending"],
      ["Kabir Singh", "BCA", "18 Sep 2026", "Selected"],
    ],
    metrics: [
      ["Total applicants", "248", "Current admission cycle"],
      ["Under review", "64", "Awaiting verification"],
      ["Selected", "112", "Current cycle"],
    ],
    fields: ["Applicant name", "Program", "Application date", "Remarks"],
  },
  enrollment: {
    title: "Enrollment Management",
    action: "New enrollment",
    columns: ["Student", "Enrollment ID", "Program", "Status"],
    rows: [
      ["Aarav Sharma", "ENR-2026-001", "B.Tech CSE", "Active"],
      ["Ishita Verma", "ENR-2026-002", "BBA", "Pending"],
      ["Rohan Singh", "ENR-2026-003", "BCA", "Verified"],
    ],
    metrics: [
      ["Total enrollments", "1,248", "Institution-wide"],
      ["Active students", "1,102", "Current records"],
      ["Pending verification", "36", "Requires action"],
    ],
    fields: ["Student name", "Enrollment ID", "Program", "Admission year"],
  },
  promotion: {
    title: "Student Promotion & Transfer",
    action: "Create request",
    columns: ["Student", "Current level", "Requested action", "Status"],
    rows: [
      ["Aarav Sharma", "Semester 4", "Promote to Semester 5", "Approved"],
      ["Ishita Verma", "Semester 2", "Department transfer", "Pending"],
      ["Rohan Singh", "Semester 6", "Program transfer", "Under review"],
    ],
    metrics: [
      ["Promotion requests", "186", "Current cycle"],
      ["Approved", "142", "Completed"],
      ["Pending", "29", "Awaiting review"],
    ],
    fields: ["Student name", "Current program", "Requested action", "Remarks"],
  },
  library: {
    title: "Library Management",
    action: "Add book",
    columns: ["Book title", "Author", "Available copies", "Status"],
    rows: [
      ["Database Systems", "R. Elmasri", "8", "Available"],
      ["Operating System Concepts", "Silberschatz", "3", "Available"],
      ["Clean Code", "Robert C. Martin", "0", "Issued"],
    ],
    metrics: [
      ["Total books", "8,420", "Library inventory"],
      ["Issued books", "1,248", "Current circulation"],
      ["Overdue returns", "36", "Requires follow-up"],
    ],
    fields: ["Book title", "Author", "ISBN", "Number of copies"],
  },
  faculty: {
    title: "Faculty Management",
    action: "Add faculty",
    columns: ["Faculty member", "Department", "Designation", "Status"],
    rows: [
      ["Dr. Neha Kapoor", "Computer Science", "Professor", "Active"],
      ["Dr. Amit Verma", "Management", "Associate Professor", "Active"],
      ["Ms. Priya Sharma", "Commerce", "Assistant Professor", "On leave"],
    ],
    metrics: [
      ["Faculty members", "126", "Institution-wide"],
      ["Active faculty", "119", "Current staff"],
      ["On leave", "7", "Current period"],
    ],
    fields: ["Faculty name", "Department", "Designation", "Email address"],
  },
  hr: {
    title: "HR Management",
    action: "Add employee",
    columns: ["Employee", "Department", "Joining date", "Status"],
    rows: [
      ["Neha Kapoor", "Academics", "12 Jul 2020", "Active"],
      ["Amit Verma", "Administration", "08 Jan 2022", "Active"],
      ["Priya Sharma", "Finance", "18 Mar 2021", "On leave"],
    ],
    metrics: [
      ["Total employees", "184", "Institution-wide"],
      ["Active employees", "176", "Current records"],
      ["Open positions", "8", "Recruitment required"],
    ],
    fields: ["Employee name", "Department", "Joining date", "Employment type"],
  },
  leave: {
    title: "Leave Management",
    action: "New leave request",
    columns: ["Applicant", "Leave type", "Duration", "Status"],
    rows: [
      ["Priya Sharma", "Casual leave", "2 days", "Pending"],
      ["Amit Verma", "Medical leave", "4 days", "Approved"],
      ["Rohan Singh", "Student leave", "1 day", "Under review"],
    ],
    metrics: [
      ["Total requests", "42", "Current month"],
      ["Pending requests", "11", "Awaiting approval"],
      ["Approved", "27", "Current month"],
    ],
    fields: ["Applicant name", "Leave type", "Start date", "Reason"],
  },
  reports: {
    title: "Reports Center",
    action: "Generate report",
    columns: ["Report name", "Category", "Generated on", "Status"],
    rows: [
      ["Student enrollment report", "Academic", "20 Sep 2026", "Ready"],
      ["Fee collection report", "Finance", "19 Sep 2026", "Ready"],
      ["Faculty workload report", "HR", "18 Sep 2026", "Processing"],
    ],
    metrics: [
      ["Available reports", "36", "Configured reports"],
      ["Generated this month", "128", "Report activity"],
      ["Scheduled reports", "12", "Upcoming"],
    ],
    fields: ["Report name", "Report category", "Date range", "Format"],
  },
  users: {
    title: "User & Role Management",
    action: "Add user",
    columns: ["User", "Email", "Role", "Status"],
    rows: [
      ["Aarav Sharma", "aarav@example.com", "Student", "Active"],
      ["Neha Kapoor", "neha@example.com", "Faculty", "Active"],
      ["Admin User", "admin@example.com", "Administrator", "Active"],
    ],
    metrics: [
      ["Total users", "2,486", "Registered accounts"],
      ["Active users", "2,421", "Current accounts"],
      ["Pending invitations", "18", "Awaiting acceptance"],
    ],
    fields: ["Full name", "Email address", "Role", "Account status"],
  },
  settings: {
    title: "Institution Settings",
    action: "Add setting",
    columns: ["Setting", "Category", "Current value", "Status"],
    rows: [
      ["Institution name", "General", "ACADLYX Institute", "Configured"],
      ["Academic session", "Academic", "2026–2027", "Configured"],
      ["Primary timezone", "Regional", "Asia/Kolkata", "Configured"],
    ],
    metrics: [
      ["Configured settings", "42", "Platform configuration"],
      ["Pending setup", "4", "Requires attention"],
      ["Last updated", "Today", "Configuration activity"],
    ],
    fields: ["Setting name", "Category", "Value", "Description"],
  },
};

export default function Phase2ModulePage({
  module,
}: {
  module: Phase2Module;
}) {
  const config = configs[module];
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [message, setMessage] = useState("");

  const filteredRows = useMemo(() => {
    const value = search.trim().toLowerCase();

    if (!value) return config.rows;

    return config.rows.filter((row) =>
      row.join(" ").toLowerCase().includes(value),
    );
  }, [config.rows, search]);

  function saveDraft() {
    setMessage("Draft saved locally for this frontend preview.");
    setShowForm(false);
  }

  return (
    <main className="acadlyx-page-container acadlyx-content-standard min-w-0">
      <DashboardPageHeader
        title={config.title}
        actions={
          <button
            type="button"
            onClick={() => {
              setShowForm((value) => !value);
              setMessage("");
            }}
            className="acadlyx-button acadlyx-button-primary"
          >
            {showForm ? "Close" : config.action}
          </button>
        }
      />

      {message ? (
        <div className="acadlyx-feedback acadlyx-feedback-success" role="status" aria-live="polite">
          {message}
        </div>
      ) : null}

      <section className="grid gap-4 sm:grid-cols-3" aria-label="Module overview">
        {config.metrics.map(([label, value, caption]) => (
          <DashboardCard key={label} className="acadlyx-metric-card">
            <div className="acadlyx-metric-content">
              <p className="acadlyx-metric-label">{label}</p>
              <p className="acadlyx-metric-value">{value}</p>
              <p className="acadlyx-metric-caption">{caption}</p>
            </div>
          </DashboardCard>
        ))}
      </section>

      {showForm ? (
        <DashboardCard title={config.action}>
          <div className="grid gap-4 sm:grid-cols-2">
            {config.fields.map((field) => (
              <label key={field} className="acadlyx-form-field">
                <span className="acadlyx-form-label">{field}</span>
                {field.toLowerCase().includes("description") ||
                field.toLowerCase().includes("reason") ? (
                  <textarea rows={4} placeholder={field} className="acadlyx-form-control" />
                ) : (
                  <input type="text" placeholder={field} className="acadlyx-form-control" />
                )}
              </label>
            ))}
          </div>
          <button type="button" onClick={saveDraft} className="acadlyx-button acadlyx-button-primary mt-6">
            Save draft
          </button>
        </DashboardCard>
      ) : null}

      <DashboardCard
        title="Records"
        action={
          <label className="block w-full sm:w-72">
            <span className="sr-only">Search records</span>
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search records"
              className="acadlyx-form-control"
            />
          </label>
        }
      >
        <div className="overflow-x-auto" data-horizontal-scroll>
          <table className="min-w-full text-left">
            <thead>
              <tr>
                {config.columns.map((column) => (
                  <th key={column} className="whitespace-nowrap px-4 py-3">
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredRows.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {row.map((cell, cellIndex) => (
                    <td key={`${rowIndex}-${cellIndex}`} className="whitespace-nowrap px-4 py-3">
                      {cellIndex === row.length - 1 ? (
                        <span className="inline-flex rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                          {cell}
                        </span>
                      ) : cell}
                    </td>
                  ))}
                </tr>
              ))}
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={config.columns.length} className="px-4 py-12 text-center text-sm text-slate-500">
                    No matching records found.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </DashboardCard>
    </main>
  );
}}
