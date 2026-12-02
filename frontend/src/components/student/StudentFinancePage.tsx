"use client";

import { useEffect, useState } from "react";
import { DashboardCard } from "@/components/dashboard/DashboardCard";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { DashboardPageHeader } from "@/components/dashboard/DashboardPageHeader";
import { ErrorState, LoadingState } from "@/components/ui/AcadlyxDesignSystem";
import {
  financeInvoices,
  financeOverview,
  financePayments,
  financeReceipts,
} from "@/lib/financeApi";

const money = (value: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(Number(value || 0));

export default function StudentFinancePage() {
  const [data, setData] = useState<any>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    Promise.all([
      financeOverview(),
      financeInvoices({ pageSize: 100 }),
      financePayments(),
      financeReceipts(),
    ])
      .then(([overview, invoices, payments, receipts]) => {
        if (alive) setData({ overview, invoices, payments, receipts });
      })
      .catch((reason) => {
        if (alive) setError(reason instanceof Error ? reason.message : "Unable to load fees");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  return (
    <DashboardShell
      title="Fees & Payments"
      subtitle="Your invoices, payments and receipts"
      allowedRoles={["STUDENT"]}
    >
      <main className="acadlyx-content-standard min-w-0 space-y-5">
        <DashboardPageHeader
          title="Fees & Payments"
          breadcrumbs={[{ label: "Student dashboard", href: "/student" }, { label: "Fees & Payments" }]}
        />

        {loading ? <LoadingState label="Loading financial records" /> : null}
        {!loading && error ? (
          <ErrorState title="Financial records could not be loaded" description={error} />
        ) : null}

        {!loading && !error ? (
          <>
            <div role="note" className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
              Only your own financial records are available here.
            </div>

            <section className="grid gap-4 sm:grid-cols-3" aria-label="Fee summary">
              <DashboardCard title="Outstanding">
                <p className="text-2xl font-semibold tabular-nums text-slate-950">{money(data.overview.outstanding)}</p>
              </DashboardCard>
              <DashboardCard title="Overdue">
                <p className="text-2xl font-semibold tabular-nums text-slate-950">{money(data.overview.overdue)}</p>
              </DashboardCard>
              <DashboardCard title="Paid">
                <p className="text-2xl font-semibold tabular-nums text-slate-950">{money(data.overview.collected)}</p>
              </DashboardCard>
            </section>

            <DashboardCard title="Invoices">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="p-3">Invoice</th>
                      <th className="p-3">Source</th>
                      <th className="p-3">Amount</th>
                      <th className="p-3">Paid</th>
                      <th className="p-3">Outstanding</th>
                      <th className="p-3">Status</th>
                      <th className="p-3">Due</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(data.invoices.items || []).map((invoice: any) => (
                      <tr key={invoice.id}>
                        <td className="p-3 font-medium">{invoice.invoiceNumber || invoice.title}</td>
                        <td className="p-3">
                          <span className="font-medium">{invoice.sourceModule || "FEES"}</span>
                          <span className="block text-xs text-slate-500">{invoice.sourceType || "FEE"}</span>
                        </td>
                        <td className="p-3 tabular-nums">{money(invoice.amount)}</td>
                        <td className="p-3 tabular-nums">{money(invoice.paidAmount)}</td>
                        <td className="p-3 tabular-nums">{money(Math.max(0, Number(invoice.amount) - Number(invoice.paidAmount) - Number(invoice.refundedAmount || 0)))}</td>
                        <td className="p-3">{invoice.status}</td>
                        <td className="p-3">{invoice.dueDate ? new Date(invoice.dueDate).toLocaleDateString("en-IN") : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </DashboardCard>

            <section className="grid gap-5 lg:grid-cols-2">
              <DashboardCard title="Payment history">
                <div className="space-y-3">
                  {(data.payments || []).map((payment: any) => (
                    <div key={payment.id} className="flex justify-between gap-4 border-b border-slate-100 pb-3 last:border-0">
                      <div>
                        <p className="font-medium">{payment.method} · {payment.reference || "No reference"}</p>
                        <p className="text-xs text-slate-500">{new Date(payment.paidAt).toLocaleString("en-IN")}</p>
                      </div>
                      <strong className="shrink-0 font-semibold tabular-nums">{money(payment.amount)}</strong>
                    </div>
                  ))}
                  {!data.payments?.length ? <p className="text-sm text-slate-500">No payment history is available.</p> : null}
                </div>
              </DashboardCard>

              <DashboardCard title="Receipts">
                <div className="space-y-3">
                  {(data.receipts || []).map((receipt: any) => (
                    <div key={receipt.id} className="flex justify-between gap-4 border-b border-slate-100 pb-3 last:border-0">
                      <div>
                        <p className="font-medium">{receipt.receiptNumber}</p>
                        <p className="text-xs text-slate-500">{new Date(receipt.issuedAt).toLocaleString("en-IN")}</p>
                      </div>
                      <strong className="shrink-0 font-semibold tabular-nums">{money(receipt.payment?.amount)}</strong>
                    </div>
                  ))}
                  {!data.receipts?.length ? <p className="text-sm text-slate-500">No receipts are available.</p> : null}
                </div>
              </DashboardCard>
            </section>
          </>
        ) : null}
      </main>
    </DashboardShell>
  );
}
