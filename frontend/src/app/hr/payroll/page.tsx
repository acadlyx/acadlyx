"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { Button, Card, EmptyState, ErrorState, LoadingState, PageContainer, PageHeader } from "@/components/ui/AcadlyxDesignSystem";
import { getCurrentUser } from "@/lib/auth";
import {
  assignPayrollStructure, createPayrollComponent, createPayrollRun, createPayrollStructure,
  createStatutoryRule, listMyPayslips, listPayrollComponents, listPayrollEmployees,
  listPayrollRuns, listPayrollSlips, listPayrollStructures, listStatutoryRules,
  PayrollComponent, PayrollRun, PayrollSalaryStructure, PayrollSlip, PayrollStatutoryRule,
  reviewPayrollRun, markPayrollRunPaid, updatePayrollStructureStatus, verifyStatutoryRule,
} from "@/lib/hrPayrollApi";
import { Employee } from "@/lib/hrApi";

const money = (value: string | number, currency = "INR") =>
  new Intl.NumberFormat(undefined, { style: "currency", currency }).format(Number(value));
const displayDate = (value: string) => new Date(value).toLocaleDateString();
const statusTone: Record<string, string> = {
  DRAFT: "bg-slate-100 text-slate-700", ACTIVE: "bg-emerald-50 text-emerald-700",
  VERIFIED: "bg-emerald-50 text-emerald-700", APPROVED: "bg-emerald-50 text-emerald-700",
  REJECTED: "bg-rose-50 text-rose-700", SUSPENDED: "bg-amber-50 text-amber-700",
  ARCHIVED: "bg-slate-100 text-slate-500", PAID: "bg-emerald-50 text-emerald-700",
};
const emptyComponent = {
  code: "", name: "", category: "EARNING" as "EARNING" | "DEDUCTION",
  calculationType: "FIXED" as "FIXED" | "PERCENTAGE_OF_BASIC" | "PERCENTAGE_OF_GROSS",
  isTaxable: true,
};
const emptyStructure = {
  name: "", code: "", currency: "INR",
  effectiveFrom: new Date().toISOString().slice(0, 10), effectiveTo: "",
};
const emptyRule = {
  code: "", name: "", ruleType: "PF" as "PF" | "ESI" | "TDS" | "OTHER",
  contributionSide: "BOTH" as "EMPLOYEE" | "EMPLOYER" | "BOTH",
  calculationBase: "BASIC" as "BASIC" | "GROSS" | "TAXABLE_GROSS",
  ratePercent: "0", fixedAmount: "", calculationCap: "", isApplicable: false,
  jurisdiction: "India", referenceUrl: "",
  effectiveFrom: new Date().toISOString().slice(0, 10), effectiveTo: "",
};

export default function HrPayrollPage() {
  const [components, setComponents] = useState<PayrollComponent[]>([]);
  const [structures, setStructures] = useState<PayrollSalaryStructure[]>([]);
  const [rules, setRules] = useState<PayrollStatutoryRule[]>([]);
  const [runs, setRuns] = useState<PayrollRun[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [slips, setSlips] = useState<PayrollSlip[]>([]);
  const [selectedRun, setSelectedRun] = useState("");
  const [ownSlips, setOwnSlips] = useState<PayrollSlip[]>([]);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [componentForm, setComponentForm] = useState(emptyComponent);
  const [structureForm, setStructureForm] = useState(emptyStructure);
  const [selectedComponents, setSelectedComponents] = useState<string[]>([]);
  const [componentValues, setComponentValues] = useState<Record<string, { amount: string; percentage: string }>>({});
  const [employeeId, setEmployeeId] = useState("");
  const [structureId, setStructureId] = useState("");
  const [salaryEffectiveFrom, setSalaryEffectiveFrom] = useState(new Date().toISOString().slice(0, 10));
  const [ruleForm, setRuleForm] = useState(emptyRule);
  const [periodStart, setPeriodStart] = useState(new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10));
  const [periodEnd, setPeriodEnd] = useState(new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).toISOString().slice(0, 10));

  const canRead = permissions.includes("hr.payroll.read");
  const canManage = permissions.includes("hr.payroll.manage");
  const canVerify = permissions.includes("hr.payroll.verify");
  const canApprove = permissions.includes("hr.payroll.approve");
  const canPay = permissions.includes("hr.payroll.pay");

  const reload = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const user = await getCurrentUser();
      const grants = user?.permissions ?? [];
      setPermissions(grants);
      if (grants.includes("hr.payroll.read")) {
        const [componentRows, structureRows, ruleRows, runRows, people] = await Promise.all([
          listPayrollComponents(), listPayrollStructures(), listStatutoryRules(),
          listPayrollRuns(), listPayrollEmployees(),
        ]);
        setComponents(componentRows);
        setStructures(structureRows);
        setRules(ruleRows);
        setRuns(runRows.items);
        setEmployees(people);
      } else {
        const personal = await listMyPayslips();
        setOwnSlips(personal.items);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load payroll records");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void reload(); }, [reload]);

  const selectedStructureComponents = useMemo(
    () => selectedComponents.map((id) => components.find((item) => item.id === id)).filter((item): item is PayrollComponent => Boolean(item)),
    [selectedComponents, components],
  );

  async function saveComponent(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true); setError("");
    try {
      await createPayrollComponent(componentForm);
      setComponentForm(emptyComponent);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create salary component");
    } finally { setSaving(false); }
  }

  async function saveStructure(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true); setError("");
    try {
      const items = selectedStructureComponents.map((component) => ({
        componentId: component.id,
        amount: Number(componentValues[component.id]?.amount || 0),
        percentage: component.calculationType === "FIXED" ? null : Number(componentValues[component.id]?.percentage || 0),
      }));
      await createPayrollStructure({
        ...structureForm, effectiveTo: structureForm.effectiveTo || undefined, items,
      });
      setStructureForm(emptyStructure);
      setSelectedComponents([]);
      setComponentValues({});
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create salary structure");
    } finally { setSaving(false); }
  }

  async function activateStructure(structure: PayrollSalaryStructure) {
    setError("");
    try {
      await updatePayrollStructureStatus(structure.id, "ACTIVE");
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to activate salary structure");
    }
  }

  async function assignSalary(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true); setError("");
    try {
      await assignPayrollStructure({
        employeeProfileId: employeeId, salaryStructureId: structureId,
        effectiveFrom: salaryEffectiveFrom,
      });
      setEmployeeId(""); setStructureId("");
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to assign salary structure");
    } finally { setSaving(false); }
  }

  async function saveRule(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true); setError("");
    try {
      await createStatutoryRule({
        ...ruleForm,
        ratePercent: Number(ruleForm.ratePercent),
        fixedAmount: ruleForm.fixedAmount === "" ? undefined : Number(ruleForm.fixedAmount),
        calculationCap: ruleForm.calculationCap === "" ? undefined : Number(ruleForm.calculationCap),
        effectiveTo: ruleForm.effectiveTo || undefined,
        jurisdiction: ruleForm.jurisdiction || undefined,
        referenceUrl: ruleForm.referenceUrl || undefined,
      });
      setRuleForm(emptyRule);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create statutory rule");
    } finally { setSaving(false); }
  }

  async function verifyRule(rule: PayrollStatutoryRule) {
    const note = window.prompt("Confirm the source, applicable period and review basis. Enter at least 10 characters.");
    if (!note || note.trim().length < 10) return;
    setError("");
    try {
      await verifyStatutoryRule(rule.id, note.trim());
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to verify statutory rule");
    }
  }

  async function generateRun(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true); setError("");
    try {
      await createPayrollRun({ periodStart, periodEnd, currency: "INR" });
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to generate payroll");
    } finally { setSaving(false); }
  }

  async function reviewRun(run: PayrollRun, status: "APPROVED" | "REJECTED") {
    const reviewNote = status === "REJECTED" ? window.prompt("Reason for rejecting this payroll run") || "" : undefined;
    if (status === "REJECTED" && !(reviewNote ?? "").trim()) return;
    setError("");
    try {
      await reviewPayrollRun(run.id, { status, reviewNote });
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to review payroll");
    }
  }

  async function markRunPaid(run: PayrollRun) {
    const paymentReference = window.prompt("Enter bank transfer / payment batch reference");
    if (!paymentReference || paymentReference.trim().length < 3) return;
    setError("");
    try {
      await markPayrollRunPaid(run.id, paymentReference.trim());
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to record payroll payment");
    }
  }

  async function showSlips(run: PayrollRun) {
    setSelectedRun(run.id);
    setSlips([]);
    setError("");
    try {
      setSlips((await listPayrollSlips(run.id)).items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load payslips");
    }
  }

  return (
    <DashboardShell title="Payroll" subtitle="Salary structures, statutory rules and payroll statements" allowedRoles={["HR", "FACULTY", "INSTITUTION_ADMIN", "CHAIRMAN", "MANAGEMENT", "DIRECTOR", "DEAN", "REGISTRAR", "HOD", "ACCOUNTS", "ADMISSIONS", "EXAMINATION", "LIBRARIAN", "PLACEMENT", "IT"]}>
      <PageContainer className="space-y-5">
        <PageHeader
          title="Payroll"
          breadcrumb={<><Link href="/hr" className="hover:underline">HR Management</Link><span className="mx-2 text-slate-400">/</span><span>Payroll</span></>}
          actions={<Button variant="secondary" onClick={() => void reload()}>Refresh</Button>}
        />
        {error ? <ErrorState description={error} action={<Button variant="secondary" onClick={() => void reload()}>Retry</Button>} /> : null}
        {loading ? <LoadingState label="Loading payroll records" /> : null}

        {!canRead ? (
          <Card title="My payslips">
            {ownSlips.length ? (
              <div className="space-y-4">
                {ownSlips.map((slip) => (
                  <article key={slip.id} className="rounded-xl border border-slate-200 p-4">
                    <div className="flex flex-wrap justify-between gap-2">
                      <div><p className="font-semibold">{slip.payslipNumber}</p><p className="text-xs text-slate-500">{displayDate(slip.payrollRun.periodStart)} — {displayDate(slip.payrollRun.periodEnd)}</p></div>
                      <p className="text-lg font-semibold">{money(slip.netAmount, slip.payrollRun.currency)}</p>
                    </div>
                    <p className="mt-2 text-sm text-slate-600">Gross {money(slip.grossAmount, slip.payrollRun.currency)} · Deductions {money(slip.employeeDeduction, slip.payrollRun.currency)}</p>
                    <ul className="mt-3 space-y-1 border-t border-slate-100 pt-3 text-sm">{slip.items.map((item) => <li key={item.id} className="flex justify-between gap-3"><span>{item.name}</span><span>{money(item.amount, slip.payrollRun.currency)}</span></li>)}</ul>
                  </article>
                ))}
              </div>
            ) : <EmptyState title="No approved payslips" description="Payslips appear here after HR approves a payroll run." />}
          </Card>
        ) : null}

        {canManage ? (
          <Card title="Salary components">
            <form onSubmit={saveComponent} className="mb-4 grid gap-3 md:grid-cols-5">
              <input className="input" required placeholder="Code (BASIC)" value={componentForm.code} onChange={(event) => setComponentForm({ ...componentForm, code: event.target.value.toUpperCase() })} />
              <input className="input" required placeholder="Component name" value={componentForm.name} onChange={(event) => setComponentForm({ ...componentForm, name: event.target.value })} />
              <select className="input" value={componentForm.category} onChange={(event) => setComponentForm({ ...componentForm, category: event.target.value as typeof componentForm.category })}><option value="EARNING">Earning</option><option value="DEDUCTION">Deduction</option></select>
              <select className="input" value={componentForm.calculationType} onChange={(event) => setComponentForm({ ...componentForm, calculationType: event.target.value as typeof componentForm.calculationType })}><option value="FIXED">Fixed amount</option><option value="PERCENTAGE_OF_BASIC">% of basic</option><option value="PERCENTAGE_OF_GROSS">% of gross</option></select>
              <div className="flex items-center gap-2"><label className="text-xs"><input type="checkbox" checked={componentForm.isTaxable} onChange={(event) => setComponentForm({ ...componentForm, isTaxable: event.target.checked })} /> Taxable</label><Button type="submit" loading={saving}>Add</Button></div>
            </form>
            {components.length ? (
              <div className="overflow-x-auto"><table className="min-w-full text-left text-sm"><thead className="text-xs text-slate-500"><tr><th className="py-2 pr-4">Code</th><th className="py-2 pr-4">Name</th><th className="py-2 pr-4">Category</th><th className="py-2 pr-4">Calculation</th><th className="py-2">Taxable</th></tr></thead><tbody className="divide-y divide-slate-100">{components.map((item) => <tr key={item.id}><td className="py-3 pr-4 font-semibold">{item.code}</td><td className="py-3 pr-4">{item.name}</td><td className="py-3 pr-4">{item.category}</td><td className="py-3 pr-4">{item.calculationType.replaceAll("_", " ")}</td><td className="py-3">{item.isTaxable ? "Yes" : "No"}</td></tr>)}</tbody></table></div>
            ) : <EmptyState title="No salary components" description="Create BASIC first, then allowances and deductions." />}
          </Card>
        ) : null}

        {canManage ? (
          <Card title="Salary structures">
            <form onSubmit={saveStructure} className="mb-5 grid gap-3 md:grid-cols-4">
              <input className="input" required placeholder="Structure name" value={structureForm.name} onChange={(event) => setStructureForm({ ...structureForm, name: event.target.value })} />
              <input className="input" required placeholder="Code" value={structureForm.code} onChange={(event) => setStructureForm({ ...structureForm, code: event.target.value.toUpperCase() })} />
              <label className="grid gap-1 text-xs text-slate-500">Effective from<input className="input" type="date" required value={structureForm.effectiveFrom} onChange={(event) => setStructureForm({ ...structureForm, effectiveFrom: event.target.value })} /></label>
              <input className="input" placeholder="Currency" value={structureForm.currency} onChange={(event) => setStructureForm({ ...structureForm, currency: event.target.value.toUpperCase() })} maxLength={3} />
              <label className="grid gap-1 text-xs text-slate-500">Effective to (optional)<input className="input" type="date" value={structureForm.effectiveTo} onChange={(event) => setStructureForm({ ...structureForm, effectiveTo: event.target.value })} /></label>
              <div className="grid gap-2 rounded-xl bg-slate-50 p-3 md:col-span-4">
                <p className="text-sm font-semibold">Structure components</p>
                {components.filter((item) => item.isActive).map((component) => (
                  <div key={component.id} className="grid gap-2 sm:grid-cols-4 sm:items-center">
                    <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={selectedComponents.includes(component.id)} onChange={(event) => setSelectedComponents((current) => event.target.checked ? [...current, component.id] : current.filter((id) => id !== component.id))} />{component.code} · {component.name}</label>
                    <input className="input" type="number" min="0" step="0.01" placeholder="Fixed amount" disabled={!selectedComponents.includes(component.id) || component.calculationType !== "FIXED"} value={componentValues[component.id]?.amount ?? ""} onChange={(event) => setComponentValues({ ...componentValues, [component.id]: { amount: event.target.value, percentage: componentValues[component.id]?.percentage ?? "" } })} />
                    <input className="input" type="number" min="0" max="100" step="0.01" placeholder="Percentage" disabled={!selectedComponents.includes(component.id) || component.calculationType === "FIXED"} value={componentValues[component.id]?.percentage ?? ""} onChange={(event) => setComponentValues({ ...componentValues, [component.id]: { amount: componentValues[component.id]?.amount ?? "", percentage: event.target.value } })} />
                  </div>
                ))}
              </div>
              <Button type="submit" loading={saving} disabled={!selectedComponents.length}>Save draft structure</Button>
            </form>
            {structures.length ? (
              <div className="overflow-x-auto"><table className="min-w-full text-left text-sm"><thead className="text-xs text-slate-500"><tr><th className="py-2 pr-4">Structure</th><th className="py-2 pr-4">Effective from</th><th className="py-2 pr-4">Components</th><th className="py-2 pr-4">Status</th><th className="py-2">Action</th></tr></thead><tbody className="divide-y divide-slate-100">{structures.map((structure) => <tr key={structure.id}><td className="py-3 pr-4"><span className="font-semibold">{structure.name}</span><span className="block text-xs text-slate-500">{structure.code} · {structure.currency}</span></td><td className="py-3 pr-4">{displayDate(structure.effectiveFrom)}</td><td className="py-3 pr-4">{structure.items.length}</td><td className="py-3 pr-4"><span className={"rounded-full px-2 py-1 text-xs " + statusTone[structure.status]}>{structure.status}</span></td><td className="py-3">{structure.status === "DRAFT" ? <Button className="px-3 py-1.5 text-xs" onClick={() => void activateStructure(structure)}>Activate</Button> : "—"}</td></tr>)}</tbody></table></div>
            ) : <EmptyState title="No salary structures" description="Build a component set and activate it before assigning pay." />}
          </Card>
        ) : null}

        {canManage ? (
          <Card title="Assign salary structure">
            <form onSubmit={assignSalary} className="grid gap-3 md:grid-cols-4">
              <select className="input" required value={employeeId} onChange={(event) => setEmployeeId(event.target.value)}><option value="">Select employee</option>{employees.map((employee) => <option value={employee.id} key={employee.id}>{employee.employeeCode} · {employee.user.firstName} {employee.user.lastName}</option>)}</select>
              <select className="input" required value={structureId} onChange={(event) => setStructureId(event.target.value)}><option value="">Select active structure</option>{structures.filter((structure) => structure.status === "ACTIVE").map((structure) => <option value={structure.id} key={structure.id}>{structure.name} · {structure.code}</option>)}</select>
              <input className="input" type="date" required value={salaryEffectiveFrom} onChange={(event) => setSalaryEffectiveFrom(event.target.value)} />
              <Button type="submit" loading={saving}>Assign salary</Button>
            </form>
          </Card>
        ) : null}

        {canManage ? (
          <Card title="Statutory rules">
            <form onSubmit={saveRule} className="mb-5 grid gap-3 md:grid-cols-4">
              <input className="input" required placeholder="Rule code" value={ruleForm.code} onChange={(event) => setRuleForm({ ...ruleForm, code: event.target.value.toUpperCase() })} />
              <input className="input" required placeholder="Rule name" value={ruleForm.name} onChange={(event) => setRuleForm({ ...ruleForm, name: event.target.value })} />
              <select className="input" value={ruleForm.ruleType} onChange={(event) => setRuleForm({ ...ruleForm, ruleType: event.target.value as typeof ruleForm.ruleType })}><option value="PF">PF</option><option value="ESI">ESI</option><option value="TDS">TDS</option><option value="OTHER">Other</option></select>
              <select className="input" value={ruleForm.contributionSide} onChange={(event) => setRuleForm({ ...ruleForm, contributionSide: event.target.value as typeof ruleForm.contributionSide })}><option value="BOTH">Employee + employer</option><option value="EMPLOYEE">Employee only</option><option value="EMPLOYER">Employer only</option></select>
              <select className="input" value={ruleForm.calculationBase} onChange={(event) => setRuleForm({ ...ruleForm, calculationBase: event.target.value as typeof ruleForm.calculationBase })}><option value="BASIC">Basic</option><option value="GROSS">Gross</option><option value="TAXABLE_GROSS">Taxable gross</option></select>
              <input className="input" type="number" min="0" max="100" step="0.0001" value={ruleForm.ratePercent} onChange={(event) => setRuleForm({ ...ruleForm, ratePercent: event.target.value })} placeholder="Rate %" />
              <input className="input" type="number" min="0" step="0.01" value={ruleForm.fixedAmount} onChange={(event) => setRuleForm({ ...ruleForm, fixedAmount: event.target.value })} placeholder="Fixed amount (optional)" />
              <input className="input" type="number" min="0" step="0.01" value={ruleForm.calculationCap} onChange={(event) => setRuleForm({ ...ruleForm, calculationCap: event.target.value })} placeholder="Calculation cap (optional)" />
              <input className="input" type="date" required value={ruleForm.effectiveFrom} onChange={(event) => setRuleForm({ ...ruleForm, effectiveFrom: event.target.value })} />
              <input className="input" type="date" value={ruleForm.effectiveTo} onChange={(event) => setRuleForm({ ...ruleForm, effectiveTo: event.target.value })} placeholder="Effective to" />
              <input className="input" value={ruleForm.jurisdiction} onChange={(event) => setRuleForm({ ...ruleForm, jurisdiction: event.target.value })} placeholder="Jurisdiction" />
              <input className="input md:col-span-2" value={ruleForm.referenceUrl} onChange={(event) => setRuleForm({ ...ruleForm, referenceUrl: event.target.value })} placeholder="Official / institution-approved source URL" />
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={ruleForm.isApplicable} onChange={(event) => setRuleForm({ ...ruleForm, isApplicable: event.target.checked })} /> Applicable to payroll</label>
              <Button type="submit" loading={saving}>Save rule draft</Button>
            </form>
            {rules.length ? (
              <div className="overflow-x-auto"><table className="min-w-full text-left text-sm"><thead className="text-xs text-slate-500"><tr><th className="py-2 pr-3">Rule</th><th className="py-2 pr-3">Basis</th><th className="py-2 pr-3">Configured rate</th><th className="py-2 pr-3">Effective period</th><th className="py-2 pr-3">Status</th><th className="py-2">Verification</th></tr></thead><tbody className="divide-y divide-slate-100">{rules.map((rule) => <tr key={rule.id}><td className="py-3 pr-3"><span className="font-semibold">{rule.name}</span><span className="block text-xs text-slate-500">{rule.code} · {rule.ruleType} · {rule.contributionSide}</span></td><td className="py-3 pr-3">{rule.calculationBase}</td><td className="py-3 pr-3">{rule.fixedAmount !== null ? money(rule.fixedAmount) : Number(rule.ratePercent) + "%"}</td><td className="py-3 pr-3">{displayDate(rule.effectiveFrom)}{rule.effectiveTo ? " – " + displayDate(rule.effectiveTo) : " onward"}</td><td className="py-3 pr-3"><span className={"rounded-full px-2 py-1 text-xs " + statusTone[rule.verificationStatus]}>{rule.verificationStatus}{rule.isApplicable ? " · Applicable" : " · Not applied"}</span></td><td className="py-3">{canVerify && rule.verificationStatus !== "VERIFIED" ? <Button className="px-3 py-1.5 text-xs" onClick={() => void verifyRule(rule)}>Verify</Button> : "—"}</td></tr>)}</tbody></table></div>
            ) : <EmptyState title="No statutory rules configured" description="Rules are institution-configured and must be verified before an applicable rule can be used." />}
            <p className="mt-3 text-xs text-slate-500">ACADLYX does not prescribe statutory rates. Confirm each applicable rule and its effective dates with a qualified payroll/legal advisor before verification.</p>
          </Card>
        ) : null}

        {canManage ? (
          <Card title="Generate payroll">
            <form onSubmit={generateRun} className="grid gap-3 md:grid-cols-4">
              <label className="grid gap-1 text-xs text-slate-500">Period start<input className="input" type="date" required value={periodStart} onChange={(event) => setPeriodStart(event.target.value)} /></label>
              <label className="grid gap-1 text-xs text-slate-500">Period end<input className="input" type="date" required value={periodEnd} onChange={(event) => setPeriodEnd(event.target.value)} /></label>
              <label className="grid gap-1 text-xs text-slate-500">Currency<input className="input" value="INR" disabled /></label>
              <div className="flex items-end"><Button type="submit" loading={saving}>Generate draft payroll</Button></div>
            </form>
            <p className="mt-2 text-xs text-slate-500">Draft generation requires salary assignments covering the whole period and verified applicable rules. Approval is separate.</p>
          </Card>
        ) : null}

        {canRead ? (
          <Card title="Payroll runs">
            {runs.length ? (
              <div className="overflow-x-auto"><table className="min-w-full text-left text-sm"><thead className="text-xs text-slate-500"><tr><th className="py-2 pr-3">Period</th><th className="py-2 pr-3">Employees</th><th className="py-2 pr-3">Gross</th><th className="py-2 pr-3">Deductions</th><th className="py-2 pr-3">Net payable</th><th className="py-2 pr-3">Status</th><th className="py-2">Actions</th></tr></thead><tbody className="divide-y divide-slate-100">{runs.map((run) => <tr key={run.id}><td className="py-3 pr-3">{displayDate(run.periodStart)} – {displayDate(run.periodEnd)}</td><td className="py-3 pr-3">{run.employeeCount}</td><td className="py-3 pr-3">{money(run.grossTotal, run.currency)}</td><td className="py-3 pr-3">{money(run.employeeDeductions, run.currency)}</td><td className="py-3 pr-3 font-semibold">{money(run.netTotal, run.currency)}</td><td className="py-3 pr-3"><span className={"rounded-full px-2 py-1 text-xs " + statusTone[run.status]}>{run.status}</span></td><td className="py-3"><div className="flex flex-wrap gap-2"><Button type="button" variant="secondary" className="px-3 py-1.5 text-xs" onClick={() => void showSlips(run)}>Payslips</Button>{canApprove && run.status === "DRAFT" ? <><Button type="button" className="px-3 py-1.5 text-xs" onClick={() => void reviewRun(run, "APPROVED")}>Approve</Button><Button type="button" variant="danger" className="px-3 py-1.5 text-xs" onClick={() => void reviewRun(run, "REJECTED")}>Reject</Button></> : null}{canPay && run.status === "APPROVED" ? <Button type="button" className="px-3 py-1.5 text-xs" onClick={() => void markRunPaid(run)}>Record paid</Button> : null}</div></td></tr>)}</tbody></table></div>
            ) : <EmptyState title="No payroll runs" description="Generate a draft after components, structures, salary assignments and statutory rules are configured." />}
          </Card>
        ) : null}

        {selectedRun ? (
          <Card title="Payslip statements" action={<Button type="button" variant="ghost" onClick={() => { setSelectedRun(""); setSlips([]); }}>Close</Button>}>
            {slips.length ? (
              <div className="space-y-4">
                {slips.map((slip) => (
                  <article key={slip.id} className="rounded-xl border border-slate-200 p-4">
                    <div className="flex flex-wrap justify-between gap-3">
                      <div><p className="font-semibold">{slip.payslipNumber}</p><p className="text-xs text-slate-500">{slip.employeeProfile?.user.firstName} {slip.employeeProfile?.user.lastName} · {slip.employeeProfile?.employeeCode} · {slip.employeeProfile?.department?.name ?? ""}</p></div>
                      <p className="text-xl font-semibold">{money(slip.netAmount, slip.payrollRun.currency)}</p>
                    </div>
                    <div className="mt-3 grid gap-2 text-sm sm:grid-cols-4"><p>Basic {money(slip.basicAmount, slip.payrollRun.currency)}</p><p>Gross {money(slip.grossAmount, slip.payrollRun.currency)}</p><p>Employee deductions {money(slip.employeeDeduction, slip.payrollRun.currency)}</p><p>Employer contribution {money(slip.employerContribution, slip.payrollRun.currency)}</p></div>
                    <ul className="mt-3 grid gap-1 border-t border-slate-100 pt-3 text-sm sm:grid-cols-2">{slip.items.map((item) => <li key={item.id} className="flex justify-between gap-3"><span>{item.name} <span className="text-xs text-slate-400">({item.category})</span></span><span className="font-medium">{money(item.amount, slip.payrollRun.currency)}</span></li>)}</ul>
                  </article>
                ))}
              </div>
            ) : <EmptyState title="No payslips available" description="Approve the payroll run before employee payslip statements can be viewed." />}
          </Card>
        ) : null}
      </PageContainer>
    </DashboardShell>
  );
}
