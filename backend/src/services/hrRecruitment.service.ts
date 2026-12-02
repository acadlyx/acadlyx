import { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma";
import { AppError } from "../middleware/errorHandler";
import { AuthenticatedUser } from "../types/auth";
import { PaginationParams } from "../utils/pagination";
import { recordAuditLog } from "./audit.service";
import { canTransitionApplicant, canTransitionRequisition } from "./hrRecruitment.domain";
import {
  CreateApplicantInput,
  CreateRequisitionInput,
  UpdateRequisitionInput,
} from "../validators/hrRecruitment.validators";

type Meta = { ipAddress?: string; userAgent?: string };

const requisitionInclude = {
  department: { select: { id: true, name: true, code: true } },
  _count: { select: { applicants: true } },
} satisfies Prisma.HrRequisitionInclude;

const applicantInclude = {
  requisition: { select: { id: true, title: true, departmentId: true } },
} satisfies Prisma.HrApplicantInclude;

async function assertDepartment(institutionId: string, departmentId?: string | null) {
  if (!departmentId) return;
  const row = await prisma.department.findFirst({
    where: { id: departmentId, institutionId },
    select: { id: true },
  });
  if (!row) throw new AppError("Department not found in this institution", 404);
}

export async function listRequisitions(
  institutionId: string,
  pagination: PaginationParams,
  filters: { status?: string; departmentId?: string; search?: string },
) {
  const where: Prisma.HrRequisitionWhereInput = {
    institutionId,
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.departmentId ? { departmentId: filters.departmentId } : {}),
    ...(filters.search ? {
      OR: [
        { title: { contains: filters.search, mode: "insensitive" } },
        { description: { contains: filters.search, mode: "insensitive" } },
        { location: { contains: filters.search, mode: "insensitive" } },
      ],
    } : {}),
  };
  const [items, total] = await Promise.all([
    prisma.hrRequisition.findMany({
      where, include: requisitionInclude,
      orderBy: [{ createdAt: "desc" }, { title: "asc" }],
      skip: pagination.skip, take: pagination.take,
    }),
    prisma.hrRequisition.count({ where }),
  ]);
  return { items, total };
}

export async function createRequisition(
  institutionId: string,
  actor: AuthenticatedUser,
  input: CreateRequisitionInput,
  meta: Meta,
) {
  await assertDepartment(institutionId, input.departmentId);
  if (input.closingDate && input.closingDate.getTime() < Date.now()) {
    throw new AppError("Closing date must be in the future", 400);
  }
  const row = await prisma.hrRequisition.create({
    data: {
      institutionId,
      departmentId: input.departmentId ?? null,
      title: input.title,
      description: input.description,
      requirements: input.requirements,
      employmentType: input.employmentType,
      openings: input.openings,
      location: input.location,
      closingDate: input.closingDate,
      createdById: actor.id,
    },
    include: requisitionInclude,
  });
  await recordAuditLog({
    institutionId, userId: actor.id, action: "hr.recruitment.requisition.create",
    entityType: "HrRequisition", entityId: row.id,
    metadata: { title: row.title, openings: row.openings }, ...meta,
  });
  return row;
}

export async function updateRequisition(
  institutionId: string,
  actor: AuthenticatedUser,
  id: string,
  input: UpdateRequisitionInput,
  meta: Meta,
) {
  const existing = await prisma.hrRequisition.findFirst({ where: { id, institutionId } });
  if (!existing) throw new AppError("Recruitment requisition not found", 404);
  if (existing.status === "CLOSED") throw new AppError("Closed requisitions cannot be edited", 409);
  await assertDepartment(institutionId, input.departmentId);
  if (input.status && input.status !== existing.status && !canTransitionRequisition(existing.status, input.status)) {
    throw new AppError("Invalid requisition status transition from " + existing.status + " to " + input.status, 409);
  }
  const closingDate = input.closingDate ?? existing.closingDate;
  if (closingDate && closingDate.getTime() < Date.now() && input.status === "OPEN") {
    throw new AppError("An expired requisition cannot be opened", 409);
  }
  const changed = await prisma.hrRequisition.updateMany({
    where: { id, institutionId, status: existing.status },
    data: {
      title: input.title,
      description: input.description,
      requirements: input.requirements,
      employmentType: input.employmentType,
      openings: input.openings,
      departmentId: input.departmentId,
      location: input.location,
      closingDate: input.closingDate,
      status: input.status,
      ...(input.status === "OPEN" && existing.status !== "OPEN" ? { openDate: new Date() } : {}),
    },
  });
  if (changed.count !== 1) {
    throw new AppError("Requisition changed concurrently; refresh and retry", 409);
  }
  const row = await prisma.hrRequisition.findFirstOrThrow({
    where: { id, institutionId },
    include: requisitionInclude,
  });
  await recordAuditLog({
    institutionId, userId: actor.id, action: "hr.recruitment.requisition.update",
    entityType: "HrRequisition", entityId: id,
    metadata: { changed: Object.keys(input), fromStatus: existing.status, toStatus: row.status }, ...meta,
  });
  return row;
}

export async function listApplicants(
  institutionId: string,
  requisitionId: string,
  pagination: PaginationParams,
  filters: { status?: string; search?: string },
) {
  const requisition = await prisma.hrRequisition.findFirst({
    where: { id: requisitionId, institutionId }, select: { id: true },
  });
  if (!requisition) throw new AppError("Recruitment requisition not found", 404);
  const where: Prisma.HrApplicantWhereInput = {
    institutionId, requisitionId,
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.search ? {
      OR: [
        { firstName: { contains: filters.search, mode: "insensitive" } },
        { lastName: { contains: filters.search, mode: "insensitive" } },
        { email: { contains: filters.search, mode: "insensitive" } },
      ],
    } : {}),
  };
  const [items, total] = await Promise.all([
    prisma.hrApplicant.findMany({
      where, include: applicantInclude,
      orderBy: { createdAt: "desc" },
      skip: pagination.skip, take: pagination.take,
    }),
    prisma.hrApplicant.count({ where }),
  ]);
  return { items, total };
}

export async function createApplicant(
  institutionId: string,
  actor: AuthenticatedUser,
  requisitionId: string,
  input: CreateApplicantInput,
  meta: Meta,
) {
  const requisition = await prisma.hrRequisition.findFirst({
    where: { id: requisitionId, institutionId },
    select: { id: true, status: true, closingDate: true },
  });
  if (!requisition) throw new AppError("Recruitment requisition not found", 404);
  if (requisition.status !== "OPEN") throw new AppError("Applicants can only be added to open requisitions", 409);
  if (requisition.closingDate && requisition.closingDate.getTime() < Date.now()) {
    throw new AppError("Applications are closed for this requisition", 409);
  }

  try {
    const applicant = await prisma.$transaction(async (tx) => {
      const created = await tx.hrApplicant.create({
        data: {
          institutionId, requisitionId,
          firstName: input.firstName, lastName: input.lastName,
          email: input.email, phone: input.phone,
          source: input.source ?? "MANUAL", coverNote: input.coverNote,
          status: "APPLIED",
        },
        include: applicantInclude,
      });
      await tx.hrApplicantEvent.create({
        data: {
          institutionId, applicantId: created.id, fromStatus: null,
          toStatus: "APPLIED", note: "Application recorded",
          changedById: actor.id,
        },
      });
      return created;
    });
    await recordAuditLog({
      institutionId, userId: actor.id, action: "hr.recruitment.applicant.create",
      entityType: "HrApplicant", entityId: applicant.id,
      metadata: { requisitionId, status: applicant.status }, ...meta,
    });
    return applicant;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new AppError("This email already has an application for the requisition", 409);
    }
    throw error;
  }
}

export async function changeApplicantStage(
  institutionId: string,
  actor: AuthenticatedUser,
  id: string,
  nextStatus: string,
  note: string | undefined,
  meta: Meta,
) {
  const existing = await prisma.hrApplicant.findFirst({
    where: { id, institutionId },
    select: { id: true, status: true, requisitionId: true },
  });
  if (!existing) throw new AppError("Applicant not found", 404);
  if (!canTransitionApplicant(existing.status, nextStatus)) {
    throw new AppError("Invalid applicant stage transition from " + existing.status + " to " + nextStatus, 409);
  }
  const applicant = await prisma.$transaction(async (tx) => {
    const changed = await tx.hrApplicant.updateMany({
      where: { id, institutionId, status: existing.status },
      data: { status: nextStatus },
    });
    if (changed.count !== 1) throw new AppError("Applicant stage changed concurrently; refresh and retry", 409);
    await tx.hrApplicantEvent.create({
      data: {
        institutionId, applicantId: id,
        fromStatus: existing.status, toStatus: nextStatus,
        note, changedById: actor.id,
      },
    });
    return tx.hrApplicant.findFirstOrThrow({
      where: { id, institutionId }, include: applicantInclude,
    });
  });
  await recordAuditLog({
    institutionId, userId: actor.id, action: "hr.recruitment.applicant.stage",
    entityType: "HrApplicant", entityId: id,
    metadata: { from: existing.status, to: nextStatus, requisitionId: existing.requisitionId }, ...meta,
  });
  return applicant;
}

export async function listApplicantHistory(institutionId: string, applicantId: string) {
  const applicant = await prisma.hrApplicant.findFirst({
    where: { id: applicantId, institutionId },
    select: { id: true },
  });
  if (!applicant) throw new AppError("Applicant not found", 404);
  return prisma.hrApplicantEvent.findMany({
    where: { applicantId, institutionId },
    include: { changedBy: { select: { id: true, firstName: true, lastName: true } } },
    orderBy: { createdAt: "desc" },
  });
}
