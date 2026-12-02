import { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma";
import { AppError } from "../middleware/errorHandler";
import { AuthenticatedUser } from "../types/auth";
import { PaginationParams } from "../utils/pagination";
import { recordAuditLog } from "./audit.service";
import { canTransitionComplianceStatus, isComplianceStatusTerminal, isIndependentComplianceAttester, isIndependentComplianceReviewer } from "./complianceRegister.domain";
import { parseDateKey } from "./hrTimekeeping.domain";

type Meta = { ipAddress?: string; userAgent?: string };
type ComplianceStatus = "DRAFT" | "OPEN" | "IN_REVIEW" | "APPROVED" | "COMPLIANT" | "RETURNED" | "WAIVED" | "CLOSED";
const TERMINAL_STATUSES: ComplianceStatus[] = ["COMPLIANT", "WAIVED", "CLOSED"];
const dateOnly = (value: string) => new Date(value + "T00:00:00.000Z");
function validateDate(value?: string) {
  if (value && !parseDateKey(value)) throw new AppError("Due date must be a valid YYYY-MM-DD date", 422);
}
async function assertPrivateEvidence(institutionId: string, fileAssetId: string | undefined, itemId: string) {
  if (!fileAssetId) return;
  const file = await prisma.fileAsset.findFirst({
    where: { id: fileAssetId, institutionId, module: "compliance", referenceId: itemId, visibility: "private" },
    select: { id: true },
  });
  if (!file) throw new AppError("Evidence must be a private file uploaded for this exact compliance obligation", 404);
}
async function findItem(institutionId: string, id: string) {
  const item = await prisma.complianceRegisterItem.findFirst({ where: { id, institutionId } });
  if (!item) throw new AppError("Compliance register item not found", 404);
  return item;
}
async function appendEvent(
  tx: Prisma.TransactionClient,
  input: { institutionId: string; itemId: string; fromStatus: string | null; toStatus: string; changedById: string; note?: string | null },
) {
  await tx.complianceRegisterEvent.create({
    data: {
      institutionId: input.institutionId,
      itemId: input.itemId,
      fromStatus: input.fromStatus,
      toStatus: input.toStatus,
      changedById: input.changedById,
      note: input.note ?? null,
    },
  });
}
function isOverdue(item: { dueDate: Date | null; status: string }, now = new Date()) {
  return Boolean(item.dueDate && item.dueDate < new Date(now.toISOString().slice(0, 10) + "T00:00:00.000Z")
    && !isComplianceStatusTerminal(item.status));
}

export async function listComplianceItems(
  institutionId: string,
  pagination: PaginationParams,
  filters: { status?: string; category?: string; riskLevel?: string; ownerId?: string; overdueOnly?: boolean; search?: string },
) {
  const today = dateOnly(new Date().toISOString().slice(0, 10));
  const where: Prisma.ComplianceRegisterItemWhereInput = {
    institutionId,
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.category ? { category: filters.category } : {}),
    ...(filters.riskLevel ? { riskLevel: filters.riskLevel } : {}),
    ...(filters.ownerId ? { ownerId: filters.ownerId } : {}),
    ...(filters.overdueOnly ? {
      dueDate: { lt: today },
      status: { notIn: TERMINAL_STATUSES },
    } : {}),
    ...(filters.search ? { OR: [
      { title: { contains: filters.search, mode: "insensitive" } },
      { referenceCode: { contains: filters.search, mode: "insensitive" } },
      { authority: { contains: filters.search, mode: "insensitive" } },
    ] } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.complianceRegisterItem.findMany({
      where,
      include: {
        owner: { select: { id: true, firstName: true, lastName: true, email: true } },
        createdBy: { select: { id: true, firstName: true, lastName: true } },
        reviewedBy: { select: { id: true, firstName: true, lastName: true } },
        approvedBy: { select: { id: true, firstName: true, lastName: true } },
        _count: { select: { events: true } },
      },
      orderBy: [{ dueDate: "asc" }, { riskLevel: "desc" }, { updatedAt: "desc" }],
      skip: pagination.skip,
      take: pagination.take,
    }),
    prisma.complianceRegisterItem.count({ where }),
  ]);
  return { items: rows.map((item) => ({ ...item, isOverdue: isOverdue(item) })), total };
}

export async function complianceDashboard(institutionId: string) {
  const today = dateOnly(new Date().toISOString().slice(0, 10));
  const [total, statuses, overdue, dueSoon, criticalRisk] = await Promise.all([
    prisma.complianceRegisterItem.count({ where: { institutionId } }),
    prisma.complianceRegisterItem.groupBy({ by: ["status"], where: { institutionId }, _count: { _all: true } }),
    prisma.complianceRegisterItem.count({
      where: { institutionId, dueDate: { lt: today }, status: { notIn: TERMINAL_STATUSES } },
    }),
    prisma.complianceRegisterItem.count({
      where: { institutionId, dueDate: { gte: today, lte: new Date(today.getTime() + 30 * 86400000) }, status: { notIn: TERMINAL_STATUSES } },
    }),
    prisma.complianceRegisterItem.count({ where: { institutionId, riskLevel: "CRITICAL", status: { notIn: TERMINAL_STATUSES } } }),
  ]);
  return {
    total,
    overdue,
    dueWithin30Days: dueSoon,
    criticalOpenItems: criticalRisk,
    byStatus: Object.fromEntries(statuses.map((row) => [row.status, row._count._all])),
  };
}

export async function createComplianceItem(
  institutionId: string,
  actor: AuthenticatedUser,
  input: {
    referenceCode: string; title: string; category: string; authority: string; description?: string;
    requirement: string; frequency: string; riskLevel: string; dueDate?: string;
    ownerId: string; evidenceFileAssetId?: string; evidenceReference?: string;
  },
  meta: Meta,
) {
  validateDate(input.dueDate);
  if (!await prisma.user.findFirst({
    where: { id: input.ownerId, institutionId, isActive: true, deletedAt: null },
    select: { id: true },
  })) throw new AppError("Compliance owner must be an active user in this institution", 422);
  if (input.evidenceFileAssetId) throw new AppError("Create the obligation first, then upload evidence against its reference", 422);
  try {
    const item = await prisma.$transaction(async (tx) => {
      const created = await tx.complianceRegisterItem.create({
        data: {
          institutionId,
          referenceCode: input.referenceCode.trim().toUpperCase(),
          title: input.title.trim(),
          category: input.category,
          authority: input.authority.trim(),
          description: input.description?.trim() || null,
          requirement: input.requirement.trim(),
          frequency: input.frequency,
          riskLevel: input.riskLevel,
          dueDate: input.dueDate ? dateOnly(input.dueDate) : null,
          ownerId: input.ownerId,
          evidenceFileAssetId: input.evidenceFileAssetId,
          evidenceReference: input.evidenceReference?.trim() || null,
          status: "DRAFT",
          createdById: actor.id,
        },
      });
      await appendEvent(tx, {
        institutionId, itemId: created.id, fromStatus: null, toStatus: "DRAFT",
        changedById: actor.id, note: "Compliance obligation registered",
      });
      return created;
    });
    await recordAuditLog({
      institutionId, userId: actor.id, action: "compliance.item.created",
      entityType: "ComplianceRegisterItem", entityId: item.id,
      metadata: { referenceCode: item.referenceCode, category: item.category, riskLevel: item.riskLevel }, ...meta,
    });
    return item;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new AppError("A compliance item with this reference code already exists", 409);
    }
    throw error;
  }
}

export async function updateComplianceItem(
  institutionId: string, actor: AuthenticatedUser, id: string,
  input: {
    title?: string; category?: string; authority?: string; description?: string;
    requirement?: string; frequency?: string; riskLevel?: string; dueDate?: string | null;
    ownerId?: string; evidenceFileAssetId?: string | null; evidenceReference?: string | null;
  }, meta: Meta,
) {
  const existing = await findItem(institutionId, id);
  if (!["DRAFT", "OPEN", "RETURNED"].includes(existing.status)) throw new AppError("Only draft, open or returned items can be edited", 409);
  if (input.dueDate) validateDate(input.dueDate);
  if (input.ownerId && !await prisma.user.findFirst({
    where: { id: input.ownerId, institutionId, isActive: true, deletedAt: null }, select: { id: true },
  })) throw new AppError("Compliance owner must be an active user in this institution", 422);
  if (input.evidenceFileAssetId) await assertPrivateEvidence(institutionId, input.evidenceFileAssetId, id);
  const updated = await prisma.complianceRegisterItem.updateMany({
    where: { id, institutionId, status: existing.status, updatedAt: existing.updatedAt },
    data: {
      title: input.title?.trim(), category: input.category, authority: input.authority?.trim(),
      description: input.description?.trim(), requirement: input.requirement?.trim(),
      frequency: input.frequency, riskLevel: input.riskLevel,
      dueDate: input.dueDate === undefined ? undefined : input.dueDate ? dateOnly(input.dueDate) : null,
      ownerId: input.ownerId,
      evidenceFileAssetId: input.evidenceFileAssetId === undefined ? undefined : input.evidenceFileAssetId,
      evidenceReference: input.evidenceReference === undefined ? undefined : input.evidenceReference,
    },
  });
  if (updated.count !== 1) throw new AppError("Compliance item changed concurrently; refresh and retry", 409);
  const row = await findItem(institutionId, id);
  await recordAuditLog({
    institutionId, userId: actor.id, action: "compliance.item.updated",
    entityType: "ComplianceRegisterItem", entityId: id, metadata: { changedFields: Object.keys(input) }, ...meta,
  });
  return row;
}

export async function openComplianceItem(institutionId: string, actor: AuthenticatedUser, id: string, meta: Meta) {
  const existing = await findItem(institutionId, id);
  if (!canTransitionComplianceStatus(existing.status, "OPEN")) throw new AppError("Only draft items can be opened", 409);
  const changed = await prisma.$transaction(async (tx) => {
    const updated = await tx.complianceRegisterItem.updateMany({
      where: { id, institutionId, status: "DRAFT", updatedAt: existing.updatedAt },
      data: { status: "OPEN" },
    });
    if (updated.count !== 1) throw new AppError("Compliance item changed concurrently; refresh and retry", 409);
    await appendEvent(tx, { institutionId, itemId: id, fromStatus: "DRAFT", toStatus: "OPEN", changedById: actor.id });
    return tx.complianceRegisterItem.findFirstOrThrow({ where: { id, institutionId } });
  });
  await recordAuditLog({ institutionId, userId: actor.id, action: "compliance.item.opened", entityType: "ComplianceRegisterItem", entityId: id, metadata: {}, ...meta });
  return changed;
}

export async function submitComplianceItem(institutionId: string, actor: AuthenticatedUser, id: string, note: string, meta: Meta) {
  const existing = await findItem(institutionId, id);
  if (!canTransitionComplianceStatus(existing.status, "IN_REVIEW")) throw new AppError("Only open or returned items can be submitted for review", 409);
  if (existing.ownerId !== actor.id && !actor.permissions.includes("compliance.manage")) throw new AppError("Only the assigned owner or compliance manager can submit this item", 403);
  if (!existing.evidenceFileAssetId && !existing.evidenceReference) throw new AppError("Attach private evidence or an external evidence reference before review", 422);
  const changed = await prisma.$transaction(async (tx) => {
    const updated = await tx.complianceRegisterItem.updateMany({
      where: { id, institutionId, status: existing.status, updatedAt: existing.updatedAt },
      data: { status: "IN_REVIEW", submittedAt: new Date() },
    });
    if (updated.count !== 1) throw new AppError("Compliance item changed concurrently; refresh and retry", 409);
    await appendEvent(tx, { institutionId, itemId: id, fromStatus: existing.status, toStatus: "IN_REVIEW", changedById: actor.id, note });
    return tx.complianceRegisterItem.findFirstOrThrow({ where: { id, institutionId } });
  });
  await recordAuditLog({ institutionId, userId: actor.id, action: "compliance.item.submitted", entityType: "ComplianceRegisterItem", entityId: id, metadata: { note }, ...meta });
  return changed;
}

export async function reviewComplianceItem(
  institutionId: string, actor: AuthenticatedUser, id: string,
  input: { decision: "APPROVED" | "RETURNED"; note: string }, meta: Meta,
) {
  const existing = await findItem(institutionId, id);
  if (!canTransitionComplianceStatus(existing.status, input.decision)) throw new AppError("Only items in review can be approved or returned", 409);
  if (!isIndependentComplianceReviewer(existing.createdById, existing.ownerId, actor.id)) {
    throw new AppError("The compliance creator and assigned owner cannot review their own item", 403);
  }
  if (!input.note.trim()) throw new AppError("A review note is required", 422);
  const updated = await prisma.$transaction(async (tx) => {
    const changed = await tx.complianceRegisterItem.updateMany({
      where: { id, institutionId, status: "IN_REVIEW", updatedAt: existing.updatedAt },
      data: {
        status: input.decision,
        reviewNote: input.note.trim(),
        reviewedById: actor.id,
        reviewedAt: new Date(),
        approvedById: input.decision === "APPROVED" ? actor.id : null,
        approvedAt: input.decision === "APPROVED" ? new Date() : null,
      },
    });
    if (changed.count !== 1) throw new AppError("Compliance item changed concurrently; refresh and retry", 409);
    await appendEvent(tx, { institutionId, itemId: id, fromStatus: "IN_REVIEW", toStatus: input.decision, changedById: actor.id, note: input.note.trim() });
    return tx.complianceRegisterItem.findFirstOrThrow({ where: { id, institutionId } });
  });
  await recordAuditLog({ institutionId, userId: actor.id, action: "compliance.item.reviewed", entityType: "ComplianceRegisterItem", entityId: id, metadata: { decision: input.decision, note: input.note }, ...meta });
  return updated;
}

export async function attestComplianceItem(
  institutionId: string, actor: AuthenticatedUser, id: string,
  input: { note: string; evidenceFileAssetId?: string; evidenceReference?: string }, meta: Meta,
) {
  const existing = await findItem(institutionId, id);
  if (!canTransitionComplianceStatus(existing.status, "COMPLIANT")) throw new AppError("Only approved obligations can be attested as compliant", 409);
  if (existing.ownerId !== actor.id && !actor.permissions.includes("compliance.manage")) throw new AppError("Only the assigned owner or compliance manager can attest this item", 403);
  if (!isIndependentComplianceAttester(existing.approvedById, actor.id)) throw new AppError("The approver cannot attest their own approval", 403);
  if (!input.note.trim()) throw new AppError("A compliance attestation note is required", 422);
  const fileAssetId = input.evidenceFileAssetId ?? existing.evidenceFileAssetId ?? undefined;
  const evidenceReference = input.evidenceReference ?? existing.evidenceReference ?? undefined;
  if (!fileAssetId && !evidenceReference) throw new AppError("Final compliance attestation requires evidence", 422);
  await assertPrivateEvidence(institutionId, fileAssetId, id);
  const updated = await prisma.$transaction(async (tx) => {
    const changed = await tx.complianceRegisterItem.updateMany({
      where: { id, institutionId, status: "APPROVED", updatedAt: existing.updatedAt },
      data: { status: "COMPLIANT", attestedAt: new Date(), attestationNote: input.note.trim(), evidenceFileAssetId: fileAssetId, evidenceReference },
    });
    if (changed.count !== 1) throw new AppError("Compliance item changed concurrently; refresh and retry", 409);
    await appendEvent(tx, { institutionId, itemId: id, fromStatus: "APPROVED", toStatus: "COMPLIANT", changedById: actor.id, note: input.note.trim() });
    return tx.complianceRegisterItem.findFirstOrThrow({ where: { id, institutionId } });
  });
  await recordAuditLog({ institutionId, userId: actor.id, action: "compliance.item.attested", entityType: "ComplianceRegisterItem", entityId: id, metadata: { evidenceFileAssetId: fileAssetId, hasExternalEvidence: Boolean(evidenceReference) }, ...meta });
  return updated;
}

export async function waiveComplianceItem(
  institutionId: string, actor: AuthenticatedUser, id: string, reason: string, meta: Meta,
) {
  const existing = await findItem(institutionId, id);
  if (!canTransitionComplianceStatus(existing.status, "WAIVED")) throw new AppError("This compliance item cannot be waived from its current status", 409);
  if (actor.id === existing.createdById || actor.id === existing.ownerId) throw new AppError("The creator and owner cannot approve their own waiver", 403);
  if (!reason.trim()) throw new AppError("A written waiver reason is required", 422);
  const updated = await prisma.$transaction(async (tx) => {
    const changed = await tx.complianceRegisterItem.updateMany({
      where: { id, institutionId, status: existing.status, updatedAt: existing.updatedAt },
      data: { status: "WAIVED", approvedById: actor.id, approvedAt: new Date(), reviewNote: reason.trim() },
    });
    if (changed.count !== 1) throw new AppError("Compliance item changed concurrently; refresh and retry", 409);
    await appendEvent(tx, { institutionId, itemId: id, fromStatus: existing.status, toStatus: "WAIVED", changedById: actor.id, note: reason.trim() });
    return tx.complianceRegisterItem.findFirstOrThrow({ where: { id, institutionId } });
  });
  await recordAuditLog({ institutionId, userId: actor.id, action: "compliance.item.waived", entityType: "ComplianceRegisterItem", entityId: id, metadata: { reason }, ...meta });
  return updated;
}

export async function closeComplianceItem(institutionId: string, actor: AuthenticatedUser, id: string, note: string, meta: Meta) {
  const existing = await findItem(institutionId, id);
  if (!canTransitionComplianceStatus(existing.status, "CLOSED")) throw new AppError("Only compliant or waived items can be closed", 409);
  if (!note.trim()) throw new AppError("A closure note is required", 422);
  const updated = await prisma.$transaction(async (tx) => {
    const changed = await tx.complianceRegisterItem.updateMany({
      where: { id, institutionId, status: existing.status, updatedAt: existing.updatedAt },
      data: { status: "CLOSED" },
    });
    if (changed.count !== 1) throw new AppError("Compliance item changed concurrently; refresh and retry", 409);
    await appendEvent(tx, { institutionId, itemId: id, fromStatus: existing.status, toStatus: "CLOSED", changedById: actor.id, note: note.trim() });
    return tx.complianceRegisterItem.findFirstOrThrow({ where: { id, institutionId } });
  });
  await recordAuditLog({ institutionId, userId: actor.id, action: "compliance.item.closed", entityType: "ComplianceRegisterItem", entityId: id, metadata: { note }, ...meta });
  return updated;
}

export async function listComplianceEvents(institutionId: string, id: string, pagination: PaginationParams) {
  await findItem(institutionId, id);
  const where = { institutionId, itemId: id };
  const [items, total] = await Promise.all([
    prisma.complianceRegisterEvent.findMany({
      where, include: { changedBy: { select: { id: true, firstName: true, lastName: true } } },
      orderBy: { createdAt: "desc" }, skip: pagination.skip, take: pagination.take,
    }),
    prisma.complianceRegisterEvent.count({ where }),
  ]);
  return { items, total };
}
