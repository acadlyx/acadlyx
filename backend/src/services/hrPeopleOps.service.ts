import { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma";
import { AppError } from "../middleware/errorHandler";
import { AuthenticatedUser } from "../types/auth";
import { PaginationParams } from "../utils/pagination";
import { recordAuditLog } from "./audit.service";
import { canTransitionOnboardingTask } from "./hrPeopleOps.domain";

type Meta = { ipAddress?: string; userAgent?: string };

async function assertEmployee(institutionId: string, employeeProfileId: string) {
  const employee = await prisma.employeeProfile.findFirst({
    where: { id: employeeProfileId, institutionId },
    select: { id: true },
  });
  if (!employee) throw new AppError("Employee record not found", 404);
}

export async function listEmployeeDocuments(
  institutionId: string,
  employeeProfileId: string,
  pagination: PaginationParams,
) {
  await assertEmployee(institutionId, employeeProfileId);
  const where = { institutionId, employeeProfileId, status: { not: "ARCHIVED" } };
  const [items,total] = await Promise.all([
    prisma.employeeDocument.findMany({
      where,
      include: {
        fileAsset: { select: { id: true, originalName: true, mimeType: true, size: true, createdAt: true } },
        uploadedBy: { select: { id: true, firstName: true, lastName: true } },
        verifiedBy: { select: { id: true, firstName: true, lastName: true } },
      },
      orderBy: [{ category: "asc" }, { createdAt: "desc" }],
      skip: pagination.skip, take: pagination.take,
    }),
    prisma.employeeDocument.count({ where }),
  ]);
  return { items, total };
}

export async function createEmployeeDocument(
  institutionId: string,
  actor: AuthenticatedUser,
  employeeProfileId: string,
  input: { fileAssetId: string; title: string; category: string; issueDate?: Date; expiryDate?: Date },
  meta: Meta,
) {
  await assertEmployee(institutionId, employeeProfileId);
  if (input.issueDate && input.expiryDate && input.expiryDate < input.issueDate) {
    throw new AppError("Document expiry date cannot be earlier than its issue date", 422);
  }
  const file = await prisma.fileAsset.findFirst({
    where: {
      id: input.fileAssetId,
      institutionId,
      module: "hr",
      referenceId: employeeProfileId,
      ownerId: actor.id,
      visibility: "private",
      mimeType: { in: ["application/pdf", "image/jpeg", "image/png", "image/webp"] },
    },
    select: { id: true },
  });
  if (!file) throw new AppError("Upload a private HR document for this employee before attaching it", 404);
  try {
    const document = await prisma.employeeDocument.create({
      data: {
        institutionId,
        employeeProfileId,
        fileAssetId: file.id,
        uploadedById: actor.id,
        title: input.title,
        category: input.category,
        issueDate: input.issueDate,
        expiryDate: input.expiryDate,
      },
      include: {
        fileAsset: { select: { id: true, originalName: true, mimeType: true, size: true, createdAt: true } },
      },
    });
    await recordAuditLog({
      institutionId, userId: actor.id, action: "hr.employee_document.uploaded",
      entityType: "EmployeeDocument", entityId: document.id,
      metadata: { employeeProfileId, category: document.category, fileAssetId: file.id }, ...meta,
    });
    return document;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new AppError("This uploaded file is already attached to a personnel record", 409);
    }
    throw error;
  }
}

export async function updateEmployeeDocumentStatus(
  institutionId: string,
  actor: AuthenticatedUser,
  id: string,
  input: { status: "VERIFIED" | "REJECTED" | "ARCHIVED"; note?: string },
  meta: Meta,
) {
  const existing = await prisma.employeeDocument.findFirst({
    where: { id, institutionId },
    select: { id: true, status: true, employeeProfileId: true },
  });
  if (!existing) throw new AppError("Personnel document not found", 404);
  if (existing.status === "ARCHIVED") throw new AppError("Archived personnel documents cannot be changed", 409);
  if (input.status === "REJECTED" && !input.note?.trim()) {
    throw new AppError("A reason is required when rejecting a personnel document", 422);
  }
  if (input.status === "ARCHIVED" && !input.note?.trim()) {
    throw new AppError("A reason is required when archiving a personnel document", 422);
  }
  if (input.status !== "ARCHIVED" && existing.status === input.status) {
    throw new AppError("The personnel document already has this status", 409);
  }
  const changed = await prisma.employeeDocument.updateMany({
    where: { id, institutionId, status: existing.status },
    data: {
      status: input.status,
      verificationNote: input.note?.trim() || null,
      ...(input.status === "ARCHIVED"
        ? {}
        : { verifiedById: actor.id, verifiedAt: new Date() }),
    },
  });
  if (changed.count !== 1) throw new AppError("Personnel document changed concurrently; refresh and retry", 409);
  const document = await prisma.employeeDocument.findFirstOrThrow({
    where: { id, institutionId },
    include: { fileAsset: { select: { id: true, originalName: true, mimeType: true, size: true, createdAt: true } } },
  });
  await recordAuditLog({
    institutionId, userId: actor.id, action: "hr.employee_document.status_changed",
    entityType: "EmployeeDocument", entityId: id,
    metadata: { employeeProfileId: existing.employeeProfileId, from: existing.status, to: input.status }, ...meta,
  });
  return document;
}

export async function listOnboardingTasks(
  institutionId: string,
  employeeProfileId: string,
  pagination: PaginationParams,
) {
  await assertEmployee(institutionId, employeeProfileId);
  const where = { institutionId, employeeProfileId };
  const [items,total] = await Promise.all([
    prisma.employeeOnboardingTask.findMany({
      where,
      include: {
        assignedTo: { select: { id: true, firstName: true, lastName: true } },
        completedBy: { select: { id: true, firstName: true, lastName: true } },
        createdBy: { select: { id: true, firstName: true, lastName: true } },
      },
      orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }],
      skip: pagination.skip, take: pagination.take,
    }),
    prisma.employeeOnboardingTask.count({ where }),
  ]);
  return { items, total };
}

export async function createOnboardingTask(
  institutionId: string,
  actor: AuthenticatedUser,
  employeeProfileId: string,
  input: { title: string; description?: string; dueDate?: Date; assignedToId?: string; isRequired: boolean },
  meta: Meta,
) {
  await assertEmployee(institutionId, employeeProfileId);
  if (input.assignedToId) {
    const assignee = await prisma.user.findFirst({
      where: { id: input.assignedToId, institutionId, isActive: true, deletedAt: null },
      select: { id: true },
    });
    if (!assignee) throw new AppError("Onboarding assignee must be an active user in this institution", 422);
  }
  try {
    const task = await prisma.employeeOnboardingTask.create({
      data: {
        institutionId,
        employeeProfileId,
        title: input.title,
        description: input.description,
        dueDate: input.dueDate,
        assignedToId: input.assignedToId,
        isRequired: input.isRequired,
        createdById: actor.id,
      },
      include: { assignedTo: { select: { id: true, firstName: true, lastName: true } } },
    });
    await recordAuditLog({
      institutionId, userId: actor.id, action: "hr.onboarding.task_created",
      entityType: "EmployeeOnboardingTask", entityId: task.id,
      metadata: { employeeProfileId, title: task.title, isRequired: task.isRequired }, ...meta,
    });
    return task;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new AppError("An onboarding task with this title already exists for this employee", 409);
    }
    throw error;
  }
}

export async function updateOnboardingTask(
  institutionId: string,
  actor: AuthenticatedUser,
  id: string,
  input: { status?: string; dueDate?: Date | null; assignedToId?: string | null; completionNote?: string | null },
  meta: Meta,
) {
  const existing = await prisma.employeeOnboardingTask.findFirst({
    where: { id, institutionId },
    select: { id: true, employeeProfileId: true, status: true },
  });
  if (!existing) throw new AppError("Onboarding task not found", 404);
  if (input.assignedToId) {
    const assignee = await prisma.user.findFirst({
      where: { id: input.assignedToId, institutionId, isActive: true, deletedAt: null },
      select: { id: true },
    });
    if (!assignee) throw new AppError("Onboarding assignee must be an active institution user", 422);
  }
  if (input.status && input.status !== existing.status && !canTransitionOnboardingTask(existing.status, input.status)) {
    throw new AppError("Invalid onboarding status transition", 409);
  }
  const status = input.status ?? existing.status;
  if (status === "WAIVED" && !input.completionNote?.trim()) {
    throw new AppError("A reason is required when waiving an onboarding task", 422);
  }
  if (status === "COMPLETED" && input.completionNote !== undefined && !input.completionNote.trim()) {
    throw new AppError("Completion note cannot be empty", 422);
  }
  const changed = await prisma.employeeOnboardingTask.updateMany({
    where: { id, institutionId, status: existing.status },
    data: {
      dueDate: input.dueDate,
      assignedToId: input.assignedToId,
      status,
      completionNote: input.completionNote,
      completedAt: status === "COMPLETED" || status === "WAIVED" ? new Date() : null,
      completedById: status === "COMPLETED" || status === "WAIVED" ? actor.id : null,
    },
  });
  if (changed.count !== 1) throw new AppError("Onboarding task changed concurrently; refresh and retry", 409);
  const task = await prisma.employeeOnboardingTask.findFirstOrThrow({
    where: { id, institutionId },
    include: { assignedTo: { select: { id: true, firstName: true, lastName: true } } },
  });
  await recordAuditLog({
    institutionId, userId: actor.id, action: "hr.onboarding.task_updated",
    entityType: "EmployeeOnboardingTask", entityId: id,
    metadata: { employeeProfileId: existing.employeeProfileId, from: existing.status, to: task.status }, ...meta,
  });
  return task;
}
