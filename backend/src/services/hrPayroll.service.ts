import { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma";
import { AppError } from "../middleware/errorHandler";
import { AuthenticatedUser } from "../types/auth";
import { PaginationParams } from "../utils/pagination";
import { recordAuditLog } from "./audit.service";
import { calculatePayroll, PayrollComponentInput, PayrollStatutoryRuleInput } from "./hrPayroll.domain";
import { parseDateKey } from "./hrTimekeeping.domain";

type Meta = { ipAddress?: string; userAgent?: string };
type StructureItemInput = { componentId: string; amount: number; percentage?: number | null };
type StructureInput = { name: string; code: string; currency: string; effectiveFrom: string; effectiveTo?: string; items: StructureItemInput[] };

const dateOnly = (value: string) => new Date(value + "T00:00:00.000Z");
const dateKey = (value: Date) => value.toISOString().slice(0, 10);
const decimal = (value: number) => new Prisma.Decimal(value.toFixed(2));

function validateDateRange(from: string, to?: string) {
  if (!parseDateKey(from) || (to && !parseDateKey(to))) throw new AppError("Dates must use valid YYYY-MM-DD values", 422);
  if (to && to < from) throw new AppError("End date must not precede start date", 422);
}

function validateStructureInput(input: StructureInput) {
  validateDateRange(input.effectiveFrom, input.effectiveTo);
  if (!input.name.trim() || input.name.length > 140) throw new AppError("Salary structure name must be 1 to 140 characters", 422);
  if (!/^[A-Z0-9_-]{2,24}$/.test(input.code)) throw new AppError("Salary structure code must be 2 to 24 uppercase letters, numbers, hyphens or underscores", 422);
  if (!/^[A-Z]{3}$/.test(input.currency)) throw new AppError("Currency must be a three-letter ISO code", 422);
  if (!input.items.length || input.items.length > 100) throw new AppError("A salary structure must contain between 1 and 100 components", 422);
  if (new Set(input.items.map((item) => item.componentId)).size !== input.items.length) {
    throw new AppError("A salary component can appear only once in a structure", 422);
  }
  for (const item of input.items) {
    if (!Number.isFinite(item.amount) || item.amount < 0) throw new AppError("Salary component amount must be zero or greater", 422);
    if (item.percentage !== undefined && item.percentage !== null
      && (!Number.isFinite(item.percentage) || item.percentage < 0 || item.percentage > 100)) {
      throw new AppError("Salary component percentage must be between 0 and 100", 422);
    }
  }
}

export async function listComponents(institutionId: string) {
  return prisma.payrollComponent.findMany({
    where: { institutionId }, orderBy: [{ isActive: "desc" }, { category: "asc" }, { name: "asc" }],
  });
}

export async function createComponent(
  institutionId: string, actor: AuthenticatedUser,
  input: { code: string; name: string; category: "EARNING" | "DEDUCTION"; calculationType: "FIXED" | "PERCENTAGE_OF_BASIC" | "PERCENTAGE_OF_GROSS"; isTaxable: boolean },
  meta: Meta,
) {
  const code = input.code.trim().toUpperCase();
  if (!/^[A-Z0-9_-]{2,24}$/.test(code)) throw new AppError("Component code must be 2 to 24 uppercase letters, numbers, hyphens or underscores", 422);
  if (!input.name.trim() || input.name.length > 120) throw new AppError("Component name must be 1 to 120 characters", 422);
  const row = await prisma.payrollComponent.create({
    data: {
      institutionId, code, name: input.name.trim(), category: input.category,
      calculationType: input.calculationType, isTaxable: input.isTaxable,
    },
  }).catch((error) => {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new AppError("A payroll component with this code already exists", 409);
    throw error;
  });
  await recordAuditLog({
    institutionId, userId: actor.id, action: "hr.payroll.component.created",
    entityType: "PayrollComponent", entityId: row.id, metadata: { code, category: row.category, calculationType: row.calculationType }, ...meta,
  });
  return row;
}

export async function listSalaryStructures(institutionId: string) {
  return prisma.payrollSalaryStructure.findMany({
    where: { institutionId },
    include: { items: { include: { component: true } }, _count: { select: { assignments: true, payrollLines: true } } },
    orderBy: [{ status: "asc" }, { effectiveFrom: "desc" }, { name: "asc" }],
  });
}

export async function createSalaryStructure(
  institutionId: string, actor: AuthenticatedUser, input: StructureInput, meta: Meta,
) {
  validateStructureInput(input);
  const componentIds = input.items.map((item) => item.componentId);
  const components = await prisma.payrollComponent.findMany({
    where: { institutionId, id: { in: componentIds }, isActive: true },
    select: { id: true, code: true, category: true, calculationType: true },
  });
  if (components.length !== componentIds.length) throw new AppError("One or more active payroll components were not found in this institution", 404);
  const componentMap = new Map(components.map((component) => [component.id, component]));
  for (const item of input.items) {
    const component = componentMap.get(item.componentId)!;
    if (component.calculationType === "FIXED" && item.percentage != null) {
      throw new AppError("Fixed components must use an amount, not a percentage", 422);
    }
    if (component.calculationType !== "FIXED" && item.percentage == null) {
      throw new AppError("Percentage-based components require a percentage value", 422);
    }
    if (component.category === "EARNING" && component.calculationType === "PERCENTAGE_OF_GROSS") {
      throw new AppError("Percentage-of-gross earnings are not supported because they create circular calculations", 422);
    }
  }
  const row = await prisma.$transaction(async (tx) => {
    const structure = await tx.payrollSalaryStructure.create({
      data: {
        institutionId, name: input.name.trim(), code: input.code,
        currency: input.currency, effectiveFrom: dateOnly(input.effectiveFrom),
        effectiveTo: input.effectiveTo ? dateOnly(input.effectiveTo) : null,
        status: "DRAFT",
      },
    });
    await tx.payrollStructureItem.createMany({
      data: input.items.map((item) => ({
        institutionId, salaryStructureId: structure.id, componentId: item.componentId,
        amount: decimal(item.amount), percentage: item.percentage ?? null,
      })),
    });
    return tx.payrollSalaryStructure.findFirstOrThrow({
      where: { id: structure.id, institutionId },
      include: { items: { include: { component: true } } },
    });
  });
  await recordAuditLog({
    institutionId, userId: actor.id, action: "hr.payroll.structure.created",
    entityType: "PayrollSalaryStructure", entityId: row.id,
    metadata: { code: row.code, components: row.items.length, effectiveFrom: input.effectiveFrom, effectiveTo: input.effectiveTo ?? null }, ...meta,
  });
  return row;
}

export async function updateSalaryStructureStatus(
  institutionId: string, actor: AuthenticatedUser, id: string,
  status: "ACTIVE" | "ARCHIVED", meta: Meta,
) {
  const structure = await prisma.payrollSalaryStructure.findFirst({
    where: { id, institutionId },
    include: { items: { include: { component: true } } },
  });
  if (!structure) throw new AppError("Salary structure not found", 404);
  if (structure.status === "ARCHIVED") throw new AppError("Archived salary structures cannot be reactivated", 409);
  if (status === "ACTIVE") {
    const basicItems = structure.items.filter((item) => item.component.code === "BASIC" && item.component.category === "EARNING");
    if (basicItems.length !== 1 || basicItems[0].component.calculationType !== "FIXED" || Number(basicItems[0].amount) <= 0) {
      throw new AppError("An active salary structure must contain exactly one positive fixed BASIC earning component", 422);
    }
    for (const item of structure.items) {
      if (item.component.calculationType === "FIXED" && item.percentage !== null) throw new AppError("Fixed salary components cannot have a percentage", 422);
      if (item.component.calculationType !== "FIXED" && item.percentage === null) throw new AppError("Percentage-based salary components require a percentage", 422);
    }
  }
  const changed = await prisma.payrollSalaryStructure.updateMany({
    where: { id, institutionId, updatedAt: structure.updatedAt },
    data: { status },
  });
  if (changed.count !== 1) throw new AppError("Salary structure changed concurrently; refresh and retry", 409);
  const row = await prisma.payrollSalaryStructure.findFirstOrThrow({
    where: { id, institutionId }, include: { items: { include: { component: true } } },
  });
  await recordAuditLog({
    institutionId, userId: actor.id, action: "hr.payroll.structure.status_changed",
    entityType: "PayrollSalaryStructure", entityId: id, metadata: { from: structure.status, to: status }, ...meta,
  });
  return row;
}

export async function assignSalaryStructure(
  institutionId: string, actor: AuthenticatedUser,
  input: { employeeProfileId: string; salaryStructureId: string; effectiveFrom: string; effectiveTo?: string },
  meta: Meta,
) {
  validateDateRange(input.effectiveFrom, input.effectiveTo);
  const [employee, structure] = await Promise.all([
    prisma.employeeProfile.findFirst({ where: { id: input.employeeProfileId, institutionId, status: "ACTIVE" }, select: { id: true } }),
    prisma.payrollSalaryStructure.findFirst({ where: { id: input.salaryStructureId, institutionId, status: "ACTIVE" }, select: { id: true, effectiveFrom: true, effectiveTo: true } }),
  ]);
  if (!employee) throw new AppError("Active employee record not found in this institution", 404);
  if (!structure) throw new AppError("Active salary structure not found in this institution", 404);
  if (dateKey(structure.effectiveFrom) > input.effectiveFrom
    || (structure.effectiveTo && dateKey(structure.effectiveTo) < (input.effectiveTo ?? input.effectiveFrom))) {
    throw new AppError("Salary structure is not effective for the full salary assignment period", 422);
  }
  const newEnd = input.effectiveTo ?? "9999-12-31";
  try {
    const row = await prisma.$transaction(async (tx) => {
      const overlap = await tx.employeeSalaryAssignment.findFirst({
        where: {
          institutionId, employeeProfileId: input.employeeProfileId, isActive: true,
          effectiveFrom: { lte: dateOnly(newEnd) },
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: dateOnly(input.effectiveFrom) } }],
        },
        select: { id: true },
      });
      if (overlap) throw new AppError("Employee has an overlapping active salary assignment; close the previous assignment first", 409);
      return tx.employeeSalaryAssignment.create({
        data: {
          institutionId, employeeProfileId: input.employeeProfileId,
          salaryStructureId: input.salaryStructureId,
          effectiveFrom: dateOnly(input.effectiveFrom),
          effectiveTo: input.effectiveTo ? dateOnly(input.effectiveTo) : null,
          assignedById: actor.id,
        },
        include: { salaryStructure: { select: { id: true, name: true, code: true, currency: true } } },
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    await recordAuditLog({
      institutionId, userId: actor.id, action: "hr.payroll.salary_assigned",
      entityType: "EmployeeSalaryAssignment", entityId: row.id,
      metadata: { employeeProfileId: input.employeeProfileId, salaryStructureId: input.salaryStructureId, effectiveFrom: input.effectiveFrom, effectiveTo: input.effectiveTo ?? null }, ...meta,
    });
    return row;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") throw new AppError("Salary assignment changed concurrently; refresh and retry", 409);
    throw error;
  }
}

export async function listSalaryAssignments(institutionId: string, pagination: PaginationParams) {
  const where = { institutionId };
  const [items, total] = await Promise.all([
    prisma.employeeSalaryAssignment.findMany({
      where,
      include: {
        employeeProfile: { select: { id: true, employeeCode: true, user: { select: { firstName: true, lastName: true } }, department: { select: { name: true } } } },
        salaryStructure: { select: { id: true, name: true, code: true, currency: true, status: true } },
      },
      orderBy: [{ effectiveFrom: "desc" }, { createdAt: "desc" }],
      skip: pagination.skip, take: pagination.take,
    }),
    prisma.employeeSalaryAssignment.count({ where }),
  ]);
  return { items, total };
}

export async function listStatutoryRules(institutionId: string) {
  return prisma.payrollStatutoryRule.findMany({
    where: { institutionId },
    include: { verifiedBy: { select: { id: true, firstName: true, lastName: true } } },
    orderBy: [{ isApplicable: "desc" }, { ruleType: "asc" }, { effectiveFrom: "desc" }],
  });
}

export async function createStatutoryRule(
  institutionId: string, actor: AuthenticatedUser,
  input: {
    code: string; name: string; ruleType: "PF" | "ESI" | "TDS" | "OTHER";
    contributionSide: "EMPLOYEE" | "EMPLOYER" | "BOTH";
    calculationBase: "BASIC" | "GROSS" | "TAXABLE_GROSS";
    ratePercent: number; fixedAmount?: number; calculationCap?: number;
    isApplicable: boolean; jurisdiction?: string; referenceUrl?: string;
    effectiveFrom: string; effectiveTo?: string;
  }, meta: Meta,
) {
  validateDateRange(input.effectiveFrom, input.effectiveTo);
  const code = input.code.trim().toUpperCase();
  if (!/^[A-Z0-9_-]{2,24}$/.test(code)) throw new AppError("Rule code must be 2 to 24 uppercase letters, numbers, hyphens or underscores", 422);
  if (!input.name.trim() || input.name.length > 160) throw new AppError("Rule name must be 1 to 160 characters", 422);
  if (!Number.isFinite(input.ratePercent) || input.ratePercent < 0 || input.ratePercent > 100) throw new AppError("Rule percentage must be between 0 and 100", 422);
  if (input.fixedAmount !== undefined && input.fixedAmount < 0) throw new AppError("Fixed statutory amount cannot be negative", 422);
  if (input.fixedAmount !== undefined && input.ratePercent > 0) throw new AppError("Configure either a fixed statutory amount or a percentage, not both", 422);
  if (input.calculationCap !== undefined && input.calculationCap < 0) throw new AppError("Statutory calculation cap cannot be negative", 422);
  if (input.isApplicable && !input.referenceUrl?.trim()) throw new AppError("Applicable statutory rules require an official or institution-approved reference URL", 422);
  if (input.ruleType === "TDS" && input.contributionSide !== "EMPLOYEE") throw new AppError("TDS must be configured as an employee-side deduction only", 422);
  if (input.ratePercent === 0 && input.fixedAmount === undefined) throw new AppError("Configure a rate or a fixed amount for this rule", 422);
  try {
    const row = await prisma.payrollStatutoryRule.create({
      data: {
        institutionId, code, name: input.name.trim(), ruleType: input.ruleType,
        contributionSide: input.contributionSide, calculationBase: input.calculationBase,
        ratePercent: new Prisma.Decimal(input.ratePercent),
        fixedAmount: input.fixedAmount === undefined ? null : decimal(input.fixedAmount),
        calculationCap: input.calculationCap === undefined ? null : decimal(input.calculationCap),
        isApplicable: input.isApplicable, jurisdiction: input.jurisdiction?.trim() || null,
        referenceUrl: input.referenceUrl?.trim() || null,
        effectiveFrom: dateOnly(input.effectiveFrom),
        effectiveTo: input.effectiveTo ? dateOnly(input.effectiveTo) : null,
      },
    });
    await recordAuditLog({
      institutionId, userId: actor.id, action: "hr.payroll.statutory_rule.created",
      entityType: "PayrollStatutoryRule", entityId: row.id,
      metadata: { code, ruleType: input.ruleType, isApplicable: input.isApplicable, verificationStatus: row.verificationStatus }, ...meta,
    });
    return row;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new AppError("A statutory rule with this code already exists", 409);
    throw error;
  }
}

export async function verifyStatutoryRule(
  institutionId: string, actor: AuthenticatedUser, id: string,
  input: { verificationNote: string }, meta: Meta,
) {
  if (!input.verificationNote.trim()) throw new AppError("A verification note is required", 422);
  const rule = await prisma.payrollStatutoryRule.findFirst({ where: { id, institutionId } });
  if (!rule) throw new AppError("Statutory rule not found", 404);
  if (rule.verificationStatus === "VERIFIED") throw new AppError("This statutory rule is already verified", 409);
  if (rule.isApplicable && !rule.referenceUrl) throw new AppError("An applicable rule needs a reference URL before verification", 422);
  const changed = await prisma.payrollStatutoryRule.updateMany({
    where: { id, institutionId, verificationStatus: rule.verificationStatus, updatedAt: rule.updatedAt },
    data: { verificationStatus: "VERIFIED", verifiedById: actor.id, verifiedAt: new Date(), verificationNote: input.verificationNote.trim() },
  });
  if (changed.count !== 1) throw new AppError("Statutory rule changed concurrently; refresh and retry", 409);
  const row = await prisma.payrollStatutoryRule.findFirstOrThrow({ where: { id, institutionId }, include: { verifiedBy: { select: { firstName: true, lastName: true } } } });
  await recordAuditLog({
    institutionId, userId: actor.id, action: "hr.payroll.statutory_rule.verified",
    entityType: "PayrollStatutoryRule", entityId: id,
    metadata: { code: row.code, verificationNote: row.verificationNote }, ...meta,
  });
  return row;
}

type LoadedAssignment = Prisma.EmployeeSalaryAssignmentGetPayload<{
  include: {
    employeeProfile: { include: { user: true } };
    salaryStructure: { include: { items: { include: { component: true } } } };
  };
}>;

function buildPayrollCalculation(assignment: LoadedAssignment, rules: Array<PayrollStatutoryRuleInput>) {
  const components: PayrollComponentInput[] = assignment.salaryStructure.items.map((item) => ({
    code: item.component.code,
    name: item.component.name,
    category: item.component.category as "EARNING" | "DEDUCTION",
    calculationType: item.component.calculationType as "FIXED" | "PERCENTAGE_OF_BASIC" | "PERCENTAGE_OF_GROSS",
    amount: item.amount.toNumber(),
    percentage: item.percentage?.toNumber() ?? null,
    isTaxable: item.component.isTaxable,
  }));
  return calculatePayroll(components, rules);
}

export async function createPayrollRun(
  institutionId: string, actor: AuthenticatedUser,
  input: { periodStart: string; periodEnd: string; currency: string }, meta: Meta,
) {
  validateDateRange(input.periodStart, input.periodEnd);
  if (!/^[A-Z]{3}$/.test(input.currency)) throw new AppError("Currency must be a three-letter ISO code", 422);
  const periodStart = dateOnly(input.periodStart), periodEnd = dateOnly(input.periodEnd);
  const [assignments, overlappingRules] = await Promise.all([
    prisma.employeeSalaryAssignment.findMany({
      where: {
        institutionId, isActive: true,
        effectiveFrom: { lte: periodStart },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: periodEnd } }],
      },
      include: {
        employeeProfile: { include: { user: true } },
        salaryStructure: { include: { items: { include: { component: true } } } },
      },
      orderBy: [{ employeeProfile: { employeeCode: "asc" } }, { effectiveFrom: "desc" }],
    }),
    prisma.payrollStatutoryRule.findMany({
      where: {
        institutionId, isApplicable: true,
        effectiveFrom: { lte: periodEnd },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: periodStart } }],
      },
    }),
  ]);
  if (!assignments.length) throw new AppError("No employee salary assignments cover this payroll period", 409);
  const byEmployee = new Map<string, LoadedAssignment[]>();
  for (const assignment of assignments) {
    if (assignment.employeeProfile.status !== "ACTIVE") continue;
    if (assignment.salaryStructure.status !== "ACTIVE") continue;
    if (dateKey(assignment.salaryStructure.effectiveFrom) > input.periodStart
      || (assignment.salaryStructure.effectiveTo && dateKey(assignment.salaryStructure.effectiveTo) < input.periodEnd)) continue;
    const rows = byEmployee.get(assignment.employeeProfileId) ?? [];
    rows.push(assignment);
    byEmployee.set(assignment.employeeProfileId, rows);
  }
  const selectedAssignments: LoadedAssignment[] = [];
  for (const [employeeProfileId, rows] of byEmployee) {
    if (rows.length !== 1) throw new AppError("Overlapping salary assignments found for employee " + employeeProfileId, 409);
    selectedAssignments.push(rows[0]);
  }
  if (!selectedAssignments.length) throw new AppError("No active employees have an active salary structure for this payroll period", 409);
  const currencies = new Set(selectedAssignments.map((row) => row.salaryStructure.currency));
  if (currencies.size !== 1 || !currencies.has(input.currency)) throw new AppError("All employees in a payroll run must use the selected payroll currency", 422);
  for (const rule of overlappingRules) {
    const covered = dateKey(rule.effectiveFrom) <= input.periodStart
      && (!rule.effectiveTo || dateKey(rule.effectiveTo) >= input.periodEnd);
    if (!covered) throw new AppError("Applicable statutory rule " + rule.code + " changes within the payroll period; split the run or update its effective dates", 409);
    if (rule.verificationStatus !== "VERIFIED") throw new AppError("Applicable statutory rule " + rule.code + " is not verified", 409);
  }
  const statutoryRules: PayrollStatutoryRuleInput[] = overlappingRules.map((rule) => ({
    code: rule.code, name: rule.name, ruleType: rule.ruleType as "PF" | "ESI" | "TDS" | "OTHER",
    contributionSide: rule.contributionSide as "EMPLOYEE" | "EMPLOYER" | "BOTH",
    calculationBase: rule.calculationBase as "BASIC" | "GROSS" | "TAXABLE_GROSS",
    ratePercent: rule.ratePercent.toNumber(),
    fixedAmount: rule.fixedAmount?.toNumber() ?? null,
    calculationCap: rule.calculationCap?.toNumber() ?? null,
    isApplicable: rule.isApplicable,
    verificationStatus: rule.verificationStatus as "DRAFT" | "VERIFIED" | "SUSPENDED",
  }));
  const calculations = selectedAssignments.map((assignment) => ({
    assignment, calculation: buildPayrollCalculation(assignment, statutoryRules),
  }));
  const totals = calculations.reduce((acc, item) => ({
    gross: acc.gross + item.calculation.grossAmount,
    deductions: acc.deductions + item.calculation.employeeDeduction,
    employer: acc.employer + item.calculation.employerContribution,
    net: acc.net + item.calculation.netAmount,
  }), { gross: 0, deductions: 0, employer: 0, net: 0 });

  try {
    const run = await prisma.$transaction(async (tx) => {
      const createdRun = await tx.payrollRun.create({
        data: {
          institutionId, periodStart, periodEnd, currency: input.currency,
          status: "DRAFT", employeeCount: calculations.length,
          grossTotal: decimal(totals.gross),
          employeeDeductions: decimal(totals.deductions),
          employerContributions: decimal(totals.employer),
          netTotal: decimal(totals.net),
          createdById: actor.id,
        },
      });
      await tx.payrollRunEvent.create({
        data: {
          institutionId, payrollRunId: createdRun.id, fromStatus: null, toStatus: "DRAFT",
          changedById: actor.id, note: "Payroll run generated from approved salary and statutory configuration",
        },
      });
      const slips = [];
      for (const { assignment, calculation } of calculations) {
        const safeCode = assignment.employeeProfile.employeeCode.replace(/[^A-Za-z0-9_-]/g, "").toUpperCase();
        const payslipNumber = "PAY-" + input.periodStart.slice(0, 7).replace("-", "") + "-" + safeCode;
        const line = await tx.payrollLine.create({
          data: {
            institutionId, payrollRunId: createdRun.id,
            employeeProfileId: assignment.employeeProfileId,
            salaryStructureId: assignment.salaryStructureId,
            basicAmount: decimal(calculation.basicAmount),
            grossAmount: decimal(calculation.grossAmount),
            employeeDeduction: decimal(calculation.employeeDeduction),
            employerContribution: decimal(calculation.employerContribution),
            netAmount: decimal(calculation.netAmount),
            payslipNumber,
          },
        });
        if (calculation.items.length) {
          await tx.payrollLineItem.createMany({
            data: calculation.items.map((item) => ({
              institutionId, payrollLineId: line.id, code: item.code,
              name: item.name, category: item.category,
              amount: decimal(item.amount), sourceType: item.sourceType,
            })),
          });
        }
        slips.push({ id: line.id, payslipNumber, employeeProfileId: assignment.employeeProfileId, netAmount: calculation.netAmount });
      }
      return { ...createdRun, slips };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    await recordAuditLog({
      institutionId, userId: actor.id, action: "hr.payroll.run.created",
      entityType: "PayrollRun", entityId: run.id,
      metadata: { periodStart: input.periodStart, periodEnd: input.periodEnd, employeeCount: run.employeeCount, grossTotal: run.grossTotal.toString(), netTotal: run.netTotal.toString() }, ...meta,
    });
    return run;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new AppError("A payroll run already exists for this institution and period", 409);
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") throw new AppError("Payroll data changed during calculation; refresh and retry", 409);
    if (error instanceof Error && !(error instanceof AppError)) throw new AppError(error.message, 422);
    throw error;
  }
}

export async function listPayrollRuns(institutionId: string, pagination: PaginationParams) {
  const where = { institutionId };
  const [items, total] = await Promise.all([
    prisma.payrollRun.findMany({
      where,
      include: { createdBy: { select: { firstName: true, lastName: true } }, approvedBy: { select: { firstName: true, lastName: true } }, _count: { select: { lines: true } } },
      orderBy: [{ periodStart: "desc" }, { createdAt: "desc" }],
      skip: pagination.skip, take: pagination.take,
    }),
    prisma.payrollRun.count({ where }),
  ]);
  return { items, total };
}

export async function listPayrollSlips(
  institutionId: string, payrollRunId: string, pagination: PaginationParams,
) {
  const run = await prisma.payrollRun.findFirst({ where: { id: payrollRunId, institutionId }, select: { id: true, status: true } });
  if (!run) throw new AppError("Payroll run not found", 404);
  if (run.status === "DRAFT" || run.status === "REJECTED" || run.status === "VOID") {
    throw new AppError("Payslips are not available until the payroll run is approved", 409);
  }
  const where = { institutionId, payrollRunId };
  const [items, total] = await Promise.all([
    prisma.payrollLine.findMany({
      where,
      include: {
        employeeProfile: { select: { employeeCode: true, designation: true, user: { select: { firstName: true, lastName: true, email: true } }, department: { select: { name: true } } } },
        salaryStructure: { select: { name: true, code: true, currency: true } },
        items: { orderBy: [{ category: "asc" }, { code: "asc" }] },
        payrollRun: { select: { periodStart: true, periodEnd: true, status: true, currency: true } },
      },
      orderBy: [{ employeeProfile: { employeeCode: "asc" } }],
      skip: pagination.skip, take: pagination.take,
    }),
    prisma.payrollLine.count({ where }),
  ]);
  return { items, total };
}

export async function listMyPayslips(
  institutionId: string, actor: AuthenticatedUser, pagination: PaginationParams,
) {
  const employee = await prisma.employeeProfile.findFirst({ where: { institutionId, userId: actor.id }, select: { id: true } });
  if (!employee) throw new AppError("Employee profile not found", 404);
  const where = { institutionId, employeeProfileId: employee.id, payrollRun: { status: { in: ["APPROVED", "PAID"] } } };
  const [items, total] = await Promise.all([
    prisma.payrollLine.findMany({
      where,
      include: {
        items: { orderBy: [{ category: "asc" }, { code: "asc" }] },
        payrollRun: { select: { periodStart: true, periodEnd: true, currency: true, status: true } },
        salaryStructure: { select: { name: true, code: true } },
      },
      orderBy: [{ generatedAt: "desc" }],
      skip: pagination.skip, take: pagination.take,
    }),
    prisma.payrollLine.count({ where }),
  ]);
  return { items, total };
}


export async function reviewPayrollRun(
  institutionId: string, actor: AuthenticatedUser, id: string,
  input: { status: "APPROVED" | "REJECTED"; reviewNote?: string }, meta: Meta,
) {
  const existing = await prisma.payrollRun.findFirst({
    where: { id, institutionId },
    select: { id: true, status: true, employeeCount: true, updatedAt: true, createdById: true },
  });
  if (!existing) throw new AppError("Payroll run not found", 404);
  if (existing.status !== "DRAFT") throw new AppError("Only draft payroll runs can be reviewed", 409);
  if (existing.employeeCount < 1) throw new AppError("Empty payroll runs cannot be approved", 409);
  if (existing.createdById === actor.id) throw new AppError("Payroll creator cannot approve or reject their own payroll run", 403);
  if (input.status === "REJECTED" && !input.reviewNote?.trim()) throw new AppError("A reason is required when rejecting payroll", 422);
  const row = await prisma.$transaction(async (tx) => {
    const changed = await tx.payrollRun.updateMany({
      where: { id, institutionId, status: "DRAFT", updatedAt: existing.updatedAt },
      data: {
        status: input.status,
        approvedById: input.status === "APPROVED" ? actor.id : null,
        approvedAt: input.status === "APPROVED" ? new Date() : null,
        reviewNote: input.reviewNote?.trim() || null,
      },
    });
    if (changed.count !== 1) throw new AppError("Payroll run changed concurrently; refresh and retry", 409);
    await tx.payrollRunEvent.create({
      data: {
        institutionId, payrollRunId: id, fromStatus: existing.status, toStatus: input.status,
        changedById: actor.id, note: input.reviewNote?.trim() || null,
      },
    });
    return tx.payrollRun.findFirstOrThrow({ where: { id, institutionId } });
  });
  await recordAuditLog({
    institutionId, userId: actor.id, action: "hr.payroll.run.reviewed",
    entityType: "PayrollRun", entityId: id,
    metadata: { from: existing.status, to: row.status, employeeCount: existing.employeeCount }, ...meta,
  });
  return row;
}

export async function markPayrollRunPaid(
  institutionId: string, actor: AuthenticatedUser, id: string,
  input: { paymentReference: string }, meta: Meta,
) {
  const paymentReference = input.paymentReference.trim();
  if (paymentReference.length < 3 || paymentReference.length > 160) {
    throw new AppError("Payment reference must contain 3 to 160 characters", 422);
  }
  const existing = await prisma.payrollRun.findFirst({
    where: { id, institutionId },
    select: { id: true, status: true, createdById: true, approvedById: true, updatedAt: true, netTotal: true, currency: true },
  });
  if (!existing) throw new AppError("Payroll run not found", 404);
  if (existing.status !== "APPROVED") throw new AppError("Only approved payroll runs can be marked paid", 409);
  if (existing.createdById === actor.id || existing.approvedById === actor.id) {
    throw new AppError("Payroll creator and approver cannot record payment for the same run", 403);
  }
  const paidAt = new Date();
  const row = await prisma.$transaction(async (tx) => {
    const changed = await tx.payrollRun.updateMany({
      where: { id, institutionId, status: "APPROVED", updatedAt: existing.updatedAt },
      data: { status: "PAID", paidById: actor.id, paidAt, paymentReference },
    });
    if (changed.count !== 1) throw new AppError("Payroll run changed concurrently; refresh and retry", 409);
    await tx.payrollRunEvent.create({
      data: {
        institutionId, payrollRunId: id, fromStatus: "APPROVED", toStatus: "PAID",
        changedById: actor.id, note: "Payment recorded: " + paymentReference,
      },
    });
    return tx.payrollRun.findFirstOrThrow({
      where: { id, institutionId },
      include: { paidBy: { select: { id: true, firstName: true, lastName: true } } },
    });
  });
  await recordAuditLog({
    institutionId, userId: actor.id, action: "hr.payroll.run.paid",
    entityType: "PayrollRun", entityId: id,
    metadata: { paymentReference, paidAt: paidAt.toISOString(), netTotal: existing.netTotal.toString(), currency: existing.currency }, ...meta,
  });
  return row;
}

export async function buildPayrollRunExport(institutionId: string, id: string) {
  const run = await prisma.payrollRun.findFirst({
    where: { id, institutionId, status: { in: ["APPROVED", "PAID"] } },
    include: {
      lines: {
        include: {
          employeeProfile: {
            select: {
              employeeCode: true, designation: true,
              user: { select: { firstName: true, lastName: true, email: true } },
              department: { select: { name: true } },
            },
          },
          items: { orderBy: [{ category: "asc" }, { code: "asc" }] },
        },
        orderBy: { employeeProfile: { employeeCode: "asc" } },
      },
    },
  });
  if (!run) throw new AppError("Approved or paid payroll run not found", 404);
  const fields = ["employeeCode", "employeeName", "email", "department", "designation", "basic", "gross", "employeeDeductions", "employerContributions", "netPay", "itemCode", "itemName", "itemCategory", "itemAmount", "sourceType"];
  const quote = (value: unknown) => '"' + String(value ?? "").replace(/"/g, '""') + '"';
  const rows = [fields.map(quote).join(",")];
  for (const line of run.lines) {
    const base = [
      line.employeeProfile.employeeCode,
      [line.employeeProfile.user.firstName, line.employeeProfile.user.lastName].filter(Boolean).join(" "),
      line.employeeProfile.user.email,
      line.employeeProfile.department?.name ?? "",
      line.employeeProfile.designation ?? "",
      line.basicAmount.toString(), line.grossAmount.toString(),
      line.employeeDeduction.toString(), line.employerContribution.toString(),
      line.netAmount.toString(),
    ];
    if (!line.items.length) rows.push([...base, "", "", "", "", ""].map(quote).join(","));
    for (const item of line.items) rows.push([...base, item.code, item.name, item.category, item.amount.toString(), item.sourceType].map(quote).join(","));
  }
  return { filename: "payroll-" + run.periodStart.toISOString().slice(0, 7) + ".csv", csv: "\uFEFF" + rows.join("\r\n") };
}
