import { Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { prisma } from "../lib/prisma";
import { AppError } from "../middleware/errorHandler";
import { AuthenticatedUser } from "../types/auth";
import { PaginationParams } from "../utils/pagination";
import { recordAuditLog } from "./audit.service";
import {
  AdvanceStatus, ExpenseStatus, calculateAdvanceRepayment, canTransitionAdvance,
  canTransitionExpense, validateCurrencyCode,
} from "./hrEmployeeFinance.domain";
import { parseDateKey } from "./hrTimekeeping.domain";

type Meta = { ipAddress?: string; userAgent?: string };
const dateOnly = (value: string) => new Date(value + "T00:00:00.000Z");
const money = (value: number) => new Prisma.Decimal(value.toFixed(2));
const dateKey = (value: Date) => value.toISOString().slice(0,10);

async function requireOwnEmployee(institutionId: string, actorId: string) {
  const employee = await prisma.employeeProfile.findFirst({
    where: { institutionId, userId: actorId, status: "ACTIVE" },
    select: { id: true, employeeCode: true },
  });
  if (!employee) throw new AppError("An active employee profile is required", 404);
  return employee;
}
function makeNumber(prefix: "EXP" | "ADV") {
  const date = new Date().toISOString().slice(0,10).replace(/-/g,"");
  return prefix + "-" + date + "-" + randomUUID().slice(0,8).toUpperCase();
}
function validateAmount(amount: number, label: string) {
  if (!Number.isFinite(amount) || amount <= 0 || amount > 100000000) throw new AppError(label + " must be greater than zero and within the supported limit", 422);
}

export async function createOwnExpenseClaim(
  institutionId: string, actor: AuthenticatedUser,
  input: { category: string; merchantName?: string; description: string; incurredOn: string; currency: string; requestedAmount: number },
  meta: Meta,
) {
  if (!parseDateKey(input.incurredOn)) throw new AppError("Incurred date must be a valid calendar date", 422);
  if (!validateCurrencyCode(input.currency)) throw new AppError("Currency must be a three-letter code", 422);
  validateAmount(input.requestedAmount, "Requested expense");
  if (dateOnly(input.incurredOn).getTime() > Date.now()) throw new AppError("Expense incurred date cannot be in the future", 422);
  const employee = await requireOwnEmployee(institutionId, actor.id);
  const claim = await prisma.$transaction(async (tx) => {
    const created = await tx.employeeExpenseClaim.create({
      data: {
        institutionId, employeeProfileId: employee.id, claimNumber: makeNumber("EXP"),
        category: input.category, merchantName: input.merchantName?.trim() || null,
        description: input.description.trim(), incurredOn: dateOnly(input.incurredOn),
        currency: input.currency, requestedAmount: money(input.requestedAmount), status: "DRAFT",
      },
    });
    await tx.employeeExpenseEvent.create({
      data: { institutionId, claimId: created.id, fromStatus: null, toStatus: "DRAFT", changedById: actor.id, note: "Claim created" },
    });
    return created;
  });
  await recordAuditLog({
    institutionId, userId: actor.id, action: "hr.expense.claim.created",
    entityType: "EmployeeExpenseClaim", entityId: claim.id,
    metadata: { claimNumber: claim.claimNumber, requestedAmount: claim.requestedAmount.toString(), category: claim.category }, ...meta,
  });
  return claim;
}

export async function submitOwnExpenseClaim(
  institutionId: string, actor: AuthenticatedUser, id: string, note: string | undefined, meta: Meta,
) {
  const claim = await prisma.$transaction(async (tx) => {
    const existing = await tx.employeeExpenseClaim.findFirst({
      where: { id, institutionId, employeeProfile: { userId: actor.id } },
      select: { id: true, status: true, claimNumber: true },
    });
    if (!existing) throw new AppError("Expense claim not found", 404);
    if (!canTransitionExpense(existing.status, "SUBMITTED")) throw new AppError("Only draft expense claims can be submitted", 409);
    const changed = await tx.employeeExpenseClaim.updateMany({
      where: { id, institutionId, status: "DRAFT" },
      data: { status: "SUBMITTED", submittedAt: new Date() },
    });
    if (changed.count !== 1) throw new AppError("Expense claim changed concurrently; refresh and retry", 409);
    await tx.employeeExpenseEvent.create({
      data: { institutionId, claimId: id, fromStatus: "DRAFT", toStatus: "SUBMITTED", changedById: actor.id, note: note?.trim() || null },
    });
    return tx.employeeExpenseClaim.findFirstOrThrow({ where: { id, institutionId } });
  });
  await recordAuditLog({
    institutionId, userId: actor.id, action: "hr.expense.claim.submitted",
    entityType: "EmployeeExpenseClaim", entityId: id,
    metadata: { claimNumber: claim.claimNumber }, ...meta,
  });
  return claim;
}

export async function listOwnExpenseClaims(institutionId: string, actor: AuthenticatedUser, pagination: PaginationParams) {
  const employee = await requireOwnEmployee(institutionId, actor.id);
  const where = { institutionId, employeeProfileId: employee.id };
  const [items,total] = await Promise.all([
    prisma.employeeExpenseClaim.findMany({
      where, include: { events: { orderBy: { createdAt: "desc" }, take: 1 } },
      orderBy: [{ incurredOn: "desc" }, { createdAt: "desc" }],
      skip: pagination.skip, take: pagination.take,
    }),
    prisma.employeeExpenseClaim.count({ where }),
  ]);
  return { items, total };
}

export async function listExpenseClaims(
  institutionId: string, pagination: PaginationParams,
  filters: { status?: string; employeeProfileId?: string; fromDate?: string; toDate?: string },
) {
  const where: Prisma.EmployeeExpenseClaimWhereInput = {
    institutionId,
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.employeeProfileId ? { employeeProfileId: filters.employeeProfileId } : {}),
    ...(filters.fromDate || filters.toDate ? { incurredOn: {
      ...(filters.fromDate ? { gte: dateOnly(filters.fromDate) } : {}),
      ...(filters.toDate ? { lte: dateOnly(filters.toDate) } : {}),
    } } : {}),
  };
  const [items,total] = await Promise.all([
    prisma.employeeExpenseClaim.findMany({
      where,
      include: {
        employeeProfile: { select: { id: true, employeeCode: true, designation: true, user: { select: { firstName: true, lastName: true } }, department: { select: { name: true } } },
        events: { orderBy: { createdAt: "desc" }, take: 1 },
      },
      orderBy: [{ submittedAt: "desc" }, { incurredOn: "desc" }],
      skip: pagination.skip, take: pagination.take,
    }),
    prisma.employeeExpenseClaim.count({ where }),
  ]);
  return { items, total };
}

export async function reviewExpenseClaim(
  institutionId: string, actor: AuthenticatedUser, id: string,
  input: { status: "APPROVED" | "REJECTED"; approvedAmount?: number; reviewNote?: string }, meta: Meta,
) {
  const existing = await prisma.employeeExpenseClaim.findFirst({
    where: { id, institutionId },
    select: { id: true, claimNumber: true, status: true, requestedAmount: true },
  });
  if (!existing) throw new AppError("Expense claim not found", 404);
  if (existing.status !== "SUBMITTED") throw new AppError("Only submitted claims can be reviewed", 409);
  if (input.status === "REJECTED" && !input.reviewNote?.trim()) throw new AppError("A rejection reason is required", 422);
  const approvedAmount = input.status === "APPROVED" ? (input.approvedAmount ?? existing.requestedAmount.toNumber()) : null;
  if (input.status === "APPROVED" && (!approvedAmount || approvedAmount <= 0 || approvedAmount > existing.requestedAmount.toNumber())) {
    throw new AppError("Approved reimbursement must be greater than zero and cannot exceed the requested amount", 422);
  }
  const claim = await prisma.$transaction(async (tx) => {
    const changed = await tx.employeeExpenseClaim.updateMany({
      where: { id, institutionId, status: "SUBMITTED" },
      data: {
        status: input.status, approvedAmount: approvedAmount === null ? null : money(approvedAmount),
        reviewedById: actor.id, reviewedAt: new Date(), reviewNote: input.reviewNote?.trim() || null,
      },
    });
    if (changed.count !== 1) throw new AppError("Expense claim changed concurrently; refresh and retry", 409);
    await tx.employeeExpenseEvent.create({
      data: {
        institutionId, claimId: id, fromStatus: "SUBMITTED", toStatus: input.status,
        changedById: actor.id, note: input.reviewNote?.trim() || null,
        amount: approvedAmount === null ? null : money(approvedAmount),
      },
    });
    return tx.employeeExpenseClaim.findFirstOrThrow({ where: { id, institutionId } });
  });
  await recordAuditLog({
    institutionId, userId: actor.id, action: "hr.expense.claim.reviewed",
    entityType: "EmployeeExpenseClaim", entityId: id,
    metadata: { claimNumber: existing.claimNumber, from: existing.status, to: input.status, approvedAmount }, ...meta,
  });
  return claim;
}

export async function markExpenseClaimPaid(
  institutionId: string, actor: AuthenticatedUser, id: string,
  paymentReference: string, paidAt: Date | undefined, meta: Meta,
) {
  const existing = await prisma.employeeExpenseClaim.findFirst({
    where: { id, institutionId }, select: { id: true, claimNumber: true, status: true, approvedAmount: true },
  });
  if (!existing) throw new AppError("Expense claim not found", 404);
  if (!canTransitionExpense(existing.status, "PAID")) throw new AppError("Only approved expense claims can be recorded as paid", 409);
  const claim = await prisma.$transaction(async (tx) => {
    const changed = await tx.employeeExpenseClaim.updateMany({
      where: { id, institutionId, status: "APPROVED" },
      data: { status: "PAID", paidById: actor.id, paidAt: paidAt ?? new Date(), paymentReference: paymentReference.trim() },
    });
    if (changed.count !== 1) throw new AppError("Expense claim changed concurrently; refresh and retry", 409);
    await tx.employeeExpenseEvent.create({
      data: { institutionId, claimId: id, fromStatus: "APPROVED", toStatus: "PAID", changedById: actor.id, note: paymentReference, amount: existing.approvedAmount },
    });
    return tx.employeeExpenseClaim.findFirstOrThrow({ where: { id, institutionId } });
  });
  await recordAuditLog({
    institutionId, userId: actor.id, action: "hr.expense.claim.payment_recorded",
    entityType: "EmployeeExpenseClaim", entityId: id,
    metadata: { claimNumber: existing.claimNumber, paymentReference, amount: existing.approvedAmount?.toString() }, ...meta,
  });
  return claim;
}

export async function createOwnAdvanceRequest(
  institutionId: string, actor: AuthenticatedUser,
  input: { purpose: string; currency: string; requestedAmount: number }, meta: Meta,
) {
  if (!validateCurrencyCode(input.currency)) throw new AppError("Currency must be a three-letter code", 422);
  validateAmount(input.requestedAmount, "Advance request");
  const employee = await requireOwnEmployee(institutionId, actor.id);
  const advance = await prisma.$transaction(async (tx) => {
    const created = await tx.employeeAdvanceRequest.create({
      data: {
        institutionId, employeeProfileId: employee.id, advanceNumber: makeNumber("ADV"),
        purpose: input.purpose.trim(), currency: input.currency,
        requestedAmount: money(input.requestedAmount), status: "PENDING",
      },
    });
    await tx.employeeAdvanceEvent.create({
      data: { institutionId, advanceId: created.id, fromStatus: null, toStatus: "PENDING", changedById: actor.id, note: "Advance requested" },
    });
    return created;
  });
  await recordAuditLog({
    institutionId, userId: actor.id, action: "hr.advance.request.created",
    entityType: "EmployeeAdvanceRequest", entityId: advance.id,
    metadata: { advanceNumber: advance.advanceNumber, requestedAmount: advance.requestedAmount.toString() }, ...meta,
  });
  return advance;
}

export async function listOwnAdvanceRequests(institutionId: string, actor: AuthenticatedUser, pagination: PaginationParams) {
  const employee = await requireOwnEmployee(institutionId, actor.id);
  const where = { institutionId, employeeProfileId: employee.id };
  const [items,total] = await Promise.all([
    prisma.employeeAdvanceRequest.findMany({
      where,
      include: { repayments: { orderBy: { repaymentDate: "desc" }, take: 5 } },
      orderBy: [{ requestedAt: "desc" }],
      skip: pagination.skip, take: pagination.take,
    }),
    prisma.employeeAdvanceRequest.count({ where }),
  ]);
  return { items, total };
}

export async function listAdvanceRequests(
  institutionId: string, pagination: PaginationParams,
  filters: { status?: string; employeeProfileId?: string },
) {
  const where = {
    institutionId,
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.employeeProfileId ? { employeeProfileId: filters.employeeProfileId } : {}),
  };
  const [items,total] = await Promise.all([
    prisma.employeeAdvanceRequest.findMany({
      where,
      include: {
        employeeProfile: { select: { id: true, employeeCode: true, designation: true, user: { select: { firstName: true, lastName: true } }, department: { select: { name: true } } },
        repayments: { orderBy: { repaymentDate: "desc" }, take: 5 },
      },
      orderBy: { requestedAt: "desc" }, skip: pagination.skip, take: pagination.take,
    }),
    prisma.employeeAdvanceRequest.count({ where }),
  ]);
  return { items, total };
}

export async function reviewAdvanceRequest(
  institutionId: string, actor: AuthenticatedUser, id: string,
  input: { status: "APPROVED" | "REJECTED"; approvedAmount?: number; approvalNote?: string }, meta: Meta,
) {
  const existing = await prisma.employeeAdvanceRequest.findFirst({
    where: { id, institutionId }, select: { id: true, advanceNumber: true, status: true, requestedAmount: true },
  });
  if (!existing) throw new AppError("Employee advance not found", 404);
  if (existing.status !== "PENDING") throw new AppError("Only pending advance requests can be reviewed", 409);
  if (input.status === "REJECTED" && !input.approvalNote?.trim()) throw new AppError("A rejection reason is required", 422);
  const approvedAmount = input.status === "APPROVED" ? (input.approvedAmount ?? existing.requestedAmount.toNumber()) : null;
  if (input.status === "APPROVED" && (!approvedAmount || approvedAmount <= 0 || approvedAmount > existing.requestedAmount.toNumber())) {
    throw new AppError("Approved advance amount must be greater than zero and no more than requested", 422);
  }
  const advance = await prisma.$transaction(async (tx) => {
    const changed = await tx.employeeAdvanceRequest.updateMany({
      where: { id, institutionId, status: "PENDING" },
      data: {
        status: input.status, approvedAmount: approvedAmount === null ? null : money(approvedAmount),
        approvedById: actor.id, approvedAt: new Date(), approvalNote: input.approvalNote?.trim() || null,
      },
    });
    if (changed.count !== 1) throw new AppError("Advance request changed concurrently; refresh and retry", 409);
    await tx.employeeAdvanceEvent.create({
      data: {
        institutionId, advanceId: id, fromStatus: "PENDING", toStatus: input.status,
        changedById: actor.id, note: input.approvalNote?.trim() || null,
        amount: approvedAmount === null ? null : money(approvedAmount),
      },
    });
    return tx.employeeAdvanceRequest.findFirstOrThrow({ where: { id, institutionId } });
  });
  await recordAuditLog({
    institutionId, userId: actor.id, action: "hr.advance.request.reviewed",
    entityType: "EmployeeAdvanceRequest", entityId: id,
    metadata: { advanceNumber: existing.advanceNumber, from: existing.status, to: input.status, approvedAmount }, ...meta,
  });
  return advance;
}

export async function disburseAdvance(
  institutionId: string, actor: AuthenticatedUser, id: string,
  disbursementReference: string, disbursedAt: Date | undefined, meta: Meta,
) {
  const existing = await prisma.employeeAdvanceRequest.findFirst({
    where: { id, institutionId }, select: { id: true, advanceNumber: true, status: true, approvedAmount: true },
  });
  if (!existing) throw new AppError("Employee advance not found", 404);
  if (!canTransitionAdvance(existing.status, "DISBURSED") || existing.approvedAmount === null) {
    throw new AppError("Only approved employee advances can be disbursed", 409);
  }
  const amount = existing.approvedAmount;
  const advance = await prisma.$transaction(async (tx) => {
    const changed = await tx.employeeAdvanceRequest.updateMany({
      where: { id, institutionId, status: "APPROVED" },
      data: {
        status: "DISBURSED", disbursedAmount: amount, repaidAmount: money(0),
        outstandingAmount: amount, disbursedById: actor.id, disbursedAt: disbursedAt ?? new Date(),
        disbursementReference: disbursementReference.trim(),
      },
    });
    if (changed.count !== 1) throw new AppError("Advance request changed concurrently; refresh and retry", 409);
    await tx.employeeAdvanceEvent.create({
      data: { institutionId, advanceId: id, fromStatus: "APPROVED", toStatus: "DISBURSED", changedById: actor.id, note: disbursementReference, amount },
    });
    return tx.employeeAdvanceRequest.findFirstOrThrow({ where: { id, institutionId } });
  });
  await recordAuditLog({
    institutionId, userId: actor.id, action: "hr.advance.disbursed",
    entityType: "EmployeeAdvanceRequest", entityId: id,
    metadata: { advanceNumber: existing.advanceNumber, amount: amount.toString(), disbursementReference }, ...meta,
  });
  return advance;
}

export async function recordAdvanceRepayment(
  institutionId: string, actor: AuthenticatedUser, id: string,
  input: { amount: number; repaymentDate: string; method: string; reference?: string; note?: string }, meta: Meta,
) {
  if (!parseDateKey(input.repaymentDate)) throw new AppError("Repayment date must be a valid calendar date", 422);
  validateAmount(input.amount, "Repayment");
  const result = await prisma.$transaction(async (tx) => {
    const existing = await tx.employeeAdvanceRequest.findFirst({
      where: { id, institutionId },
      select: { id: true, advanceNumber: true, status: true, repaidAmount: true, outstandingAmount: true, updatedAt: true },
    });
    if (!existing) throw new AppError("Employee advance not found", 404);
    if (!["DISBURSED","PARTIALLY_REPAID"].includes(existing.status)) throw new AppError("Only disbursed advances can receive repayments", 409);
    let calculated: ReturnType<typeof calculateAdvanceRepayment>;
    try {
      calculated = calculateAdvanceRepayment(existing.outstandingAmount.toNumber(), input.amount);
    } catch (error) {
      throw new AppError(error instanceof Error ? error.message : "Invalid repayment amount", 422);
    }
    const changed = await tx.employeeAdvanceRequest.updateMany({
      where: {
        id, institutionId, status: existing.status, updatedAt: existing.updatedAt,
        outstandingAmount: existing.outstandingAmount,
      },
      data: {
        repaidAmount: money(existing.repaidAmount.toNumber() + calculated.repaidAmount),
        outstandingAmount: money(calculated.outstandingAmount),
        status: calculated.status,
      },
    });
    if (changed.count !== 1) throw new AppError("Advance balance changed concurrently; refresh and retry", 409);
    const repayment = await tx.employeeAdvanceRepayment.create({
      data: {
        institutionId, advanceId: id, amount: money(input.amount),
        repaymentDate: dateOnly(input.repaymentDate), method: input.method,
        reference: input.reference?.trim() || null, note: input.note?.trim() || null,
        recordedById: actor.id,
      },
    });
    await tx.employeeAdvanceEvent.create({
      data: {
        institutionId, advanceId: id, fromStatus: existing.status, toStatus: calculated.status,
        changedById: actor.id, note: input.note?.trim() || "Repayment recorded", amount: money(input.amount),
      },
    });
    const updated = await tx.employeeAdvanceRequest.findFirstOrThrow({ where: { id, institutionId } });
    return { repayment, advance: updated };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  await recordAuditLog({
    institutionId, userId: actor.id, action: "hr.advance.repayment.recorded",
    entityType: "EmployeeAdvanceRepayment", entityId: result.repayment.id,
    metadata: { advanceNumber: result.advance.advanceNumber, amount: input.amount, outstandingAmount: result.advance.outstandingAmount.toString(), method: input.method }, ...meta,
  });
  return result;
}

export async function listAdvanceRepayments(institutionId: string, id: string, pagination: PaginationParams) {
  const advance = await prisma.employeeAdvanceRequest.findFirst({
    where: { id, institutionId }, select: { id: true },
  });
  if (!advance) throw new AppError("Employee advance not found", 404);
  const where = { institutionId, advanceId: id };
  const [items,total] = await Promise.all([
    prisma.employeeAdvanceRepayment.findMany({
      where,
      include: { recordedBy: { select: { firstName: true, lastName: true } } },
      orderBy: [{ repaymentDate: "desc" }, { createdAt: "desc" }],
      skip: pagination.skip, take: pagination.take,
    }),
    prisma.employeeAdvanceRepayment.count({ where }),
  ]);
  return { items, total };
}
