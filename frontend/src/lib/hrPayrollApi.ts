import { authedFetch } from "./auth";
import { Employee, listEmployees } from "./hrApi";

interface Envelope<T> { success: boolean; data: T; }
interface PageEnvelope<T> {
  success: boolean;
  data: T[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
}
export type PayrollMoney = string | number;

export interface PayrollComponent {
  id: string;
  code: string;
  name: string;
  category: "EARNING" | "DEDUCTION";
  calculationType: "FIXED" | "PERCENTAGE_OF_BASIC" | "PERCENTAGE_OF_GROSS";
  isTaxable: boolean;
  isActive: boolean;
}
export interface PayrollStructureItem {
  id: string;
  amount: PayrollMoney;
  percentage: PayrollMoney | null;
  component: PayrollComponent;
}
export interface PayrollSalaryStructure {
  id: string;
  name: string;
  code: string;
  currency: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  status: "DRAFT" | "ACTIVE" | "ARCHIVED";
  items: PayrollStructureItem[];
  _count?: { assignments: number; payrollLines: number };
}
export interface PayrollStatutoryRule {
  id: string;
  code: string;
  name: string;
  ruleType: "PF" | "ESI" | "TDS" | "OTHER";
  contributionSide: "EMPLOYEE" | "EMPLOYER" | "BOTH";
  calculationBase: "BASIC" | "GROSS" | "TAXABLE_GROSS";
  ratePercent: PayrollMoney;
  fixedAmount: PayrollMoney | null;
  calculationCap: PayrollMoney | null;
  isApplicable: boolean;
  verificationStatus: "DRAFT" | "VERIFIED" | "SUSPENDED";
  jurisdiction: string | null;
  referenceUrl: string | null;
  verificationNote: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  verifiedBy?: { firstName: string; lastName: string } | null;
}
export interface PayrollRun {
  id: string;
  periodStart: string;
  periodEnd: string;
  currency: string;
  status: "DRAFT" | "APPROVED" | "REJECTED" | "PAID" | "VOID";
  employeeCount: number;
  grossTotal: PayrollMoney;
  employeeDeductions: PayrollMoney;
  employerContributions: PayrollMoney;
  netTotal: PayrollMoney;
  createdAt: string;
  _count?: { lines: number };
}
export interface PayrollSlipLineItem {
  id: string;
  code: string;
  name: string;
  category: "EARNING" | "DEDUCTION" | "EMPLOYER_CONTRIBUTION";
  amount: PayrollMoney;
  sourceType: string;
}
export interface PayrollSlip {
  id: string;
  payslipNumber: string;
  basicAmount: PayrollMoney;
  grossAmount: PayrollMoney;
  employeeDeduction: PayrollMoney;
  employerContribution: PayrollMoney;
  netAmount: PayrollMoney;
  employeeProfile?: {
    employeeCode: string;
    designation: string;
    user: { firstName: string; lastName: string; email?: string };
    department?: { name: string } | null;
  };
  salaryStructure: { name: string; code: string; currency: string };
  items: PayrollSlipLineItem[];
  payrollRun: { periodStart: string; periodEnd: string; status: string; currency: string };
}
export interface PageResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}
function pageResult<T>(response: PageEnvelope<T>): PageResult<T> {
  return { items: response.data, ...response.meta };
}

export async function listPayrollComponents(): Promise<PayrollComponent[]> {
  return (await authedFetch<Envelope<PayrollComponent[]>>("/hr/payroll/components")).data;
}
export async function createPayrollComponent(input: {
  code: string;
  name: string;
  category: PayrollComponent["category"];
  calculationType: PayrollComponent["calculationType"];
  isTaxable: boolean;
}): Promise<PayrollComponent> {
  return (await authedFetch<Envelope<PayrollComponent>>("/hr/payroll/components", {
    method: "POST", body: JSON.stringify(input),
  })).data;
}
export async function listPayrollStructures(): Promise<PayrollSalaryStructure[]> {
  return (await authedFetch<Envelope<PayrollSalaryStructure[]>>("/hr/payroll/structures")).data;
}
export async function createPayrollStructure(input: {
  name: string; code: string; currency: string; effectiveFrom: string; effectiveTo?: string;
  items: Array<{ componentId: string; amount: number; percentage?: number | null }>;
}): Promise<PayrollSalaryStructure> {
  return (await authedFetch<Envelope<PayrollSalaryStructure>>("/hr/payroll/structures", {
    method: "POST", body: JSON.stringify(input),
  })).data;
}
export async function updatePayrollStructureStatus(id: string, status: "ACTIVE" | "ARCHIVED"): Promise<PayrollSalaryStructure> {
  return (await authedFetch<Envelope<PayrollSalaryStructure>>("/hr/payroll/structures/" + id + "/status", {
    method: "PATCH", body: JSON.stringify({ status }),
  })).data;
}
export async function listPayrollEmployees(): Promise<Employee[]> {
  return (await listEmployees({ page: 1, pageSize: 100 })).items;
}
export async function assignPayrollStructure(input: {
  employeeProfileId: string; salaryStructureId: string; effectiveFrom: string; effectiveTo?: string;
}) {
  return (await authedFetch<Envelope<unknown>>("/hr/payroll/assignments", {
    method: "POST", body: JSON.stringify(input),
  })).data;
}
export async function listPayrollAssignments(): Promise<PageResult<unknown>> {
  return pageResult(await authedFetch<PageEnvelope<unknown>>("/hr/payroll/assignments?page=1&pageSize=100"));
}
export async function listStatutoryRules(): Promise<PayrollStatutoryRule[]> {
  return (await authedFetch<Envelope<PayrollStatutoryRule[]>>("/hr/payroll/statutory-rules")).data;
}
export async function createStatutoryRule(input: {
  code: string; name: string; ruleType: PayrollStatutoryRule["ruleType"];
  contributionSide: PayrollStatutoryRule["contributionSide"];
  calculationBase: PayrollStatutoryRule["calculationBase"]; ratePercent: number;
  fixedAmount?: number; calculationCap?: number; isApplicable: boolean;
  jurisdiction?: string; referenceUrl?: string; effectiveFrom: string; effectiveTo?: string;
}): Promise<PayrollStatutoryRule> {
  return (await authedFetch<Envelope<PayrollStatutoryRule>>("/hr/payroll/statutory-rules", {
    method: "POST", body: JSON.stringify(input),
  })).data;
}
export async function verifyStatutoryRule(id: string, verificationNote: string): Promise<PayrollStatutoryRule> {
  return (await authedFetch<Envelope<PayrollStatutoryRule>>("/hr/payroll/statutory-rules/" + id + "/verify", {
    method: "PATCH", body: JSON.stringify({ verificationNote }),
  })).data;
}
export async function listPayrollRuns(): Promise<PageResult<PayrollRun>> {
  return pageResult(await authedFetch<PageEnvelope<PayrollRun>>("/hr/payroll/runs?page=1&pageSize=100"));
}
export async function createPayrollRun(input: { periodStart: string; periodEnd: string; currency: string }): Promise<PayrollRun> {
  return (await authedFetch<Envelope<PayrollRun>>("/hr/payroll/runs", {
    method: "POST", body: JSON.stringify(input),
  })).data;
}
export async function reviewPayrollRun(id: string, input: { status: "APPROVED" | "REJECTED"; reviewNote?: string }): Promise<PayrollRun> {
  return (await authedFetch<Envelope<PayrollRun>>("/hr/payroll/runs/" + id + "/review", {
    method: "PATCH", body: JSON.stringify(input),
  })).data;
}
export async function listPayrollSlips(runId: string): Promise<PageResult<PayrollSlip>> {
  return pageResult(await authedFetch<PageEnvelope<PayrollSlip>>(
    "/hr/payroll/runs/" + runId + "/payslips?page=1&pageSize=100",
  ));
}
export async function listMyPayslips(): Promise<PageResult<PayrollSlip>> {
  return pageResult(await authedFetch<PageEnvelope<PayrollSlip>>("/hr/payroll/me/payslips?page=1&pageSize=100"));
}

export async function markPayrollRunPaid(id: string, paymentReference: string): Promise<PayrollRun> {
  return (await authedFetch<Envelope<PayrollRun>>("/hr/payroll/runs/" + id + "/paid", {
    method: "POST", body: JSON.stringify({ paymentReference }),
  })).data;
}
