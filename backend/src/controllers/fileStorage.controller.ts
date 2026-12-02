import { Request, Response } from "express";
import { AppError } from "../middleware/errorHandler";
import { requireInstitution } from "../utils/requireInstitution";
import { prisma } from "../lib/prisma";
import { assertCanViewStudent } from "../services/accessScope.service";
import {
  deleteFile,
  getFileDelivery,
  storeFile,
  allowedMimeTypesForModule,
} from "../services/fileStorage.service";

const MODULE_PERMISSIONS: Record<string, string[]> = {
  "profile-photos": ["users.update"],

  site: ["site.manage"],
  students: ["students.create", "students.update"],
  faculty: ["users.update"],
  staff: ["users.update"],
  hr: ["hr.documents.manage"],
  accreditation: ["accreditation.evidence.manage"],
  compliance: ["compliance.manage"],
  regulatory: ["regulatory.manage"],
  admissions: ["admissions.manage"],
  assignments: ["assignments.create", "assignments.update", "assignments.submit"],
  notices: ["notices.manage"],
  examinations: ["exams.manage", "exams.approve"],
  results: ["results.read", "marks.enter"],
  certificates: ["certificates.issue"],
  documents: ["documents.manage"],
  lms: ["lms.manage", "lms.grade"],
  library: ["library.manage"],
  operations: ["operations.manage"],
  placements: ["placements.apply", "placements.manage"],
};

const BLOCKED_MIME_TYPES = new Set([
  "application/x-msdownload",
  "application/x-sh",
  "application/x-httpd-php",
  "text/html",
  "text/javascript",
  "application/javascript",
  "image/svg+xml",
]);

const MODULE_READ_PERMISSIONS: Record<string, string[]> = {
  hr: ["hr.documents.read", "hr.documents.manage"],
  accreditation: ["accreditation.evidence.read", "accreditation.evidence.manage"],
  compliance: ["compliance.read", "compliance.manage"],
  regulatory: ["regulatory.read", "regulatory.manage"],
};

function assertModuleAccess(req: Request, module: string): void {
  if (!req.user) throw new AppError("Authentication required", 401);
  if (req.user.roles.includes("SUPER_ADMIN")) return;

  const permissions = MODULE_PERMISSIONS[module];
  if (!permissions) {
    throw new AppError("Unsupported storage module", 400);
  }

  if (!permissions.some((permission) => req.user!.permissions.includes(permission))) {
    throw new AppError("You are not allowed to upload files for this module", 403);
  }
}

function resourceTypeFor(mimeType: string): "image" | "video" | "raw" {
  if (mimeType.startsWith("image/")) return "image";
  if (mimeType.startsWith("video/") || mimeType.startsWith("audio/")) return "video";
  return "raw";
}

export const upload = async (req: Request, res: Response): Promise<void> => {
  const institutionId = requireInstitution(req);
  const module = typeof req.body?.module === "string" ? req.body.module.trim().toLowerCase() : "";
  assertModuleAccess(req, module);

  if (!req.file) throw new AppError("File is required", 400);
  if (BLOCKED_MIME_TYPES.has(req.file.mimetype)) {
    throw new AppError("This file type is not allowed", 415);
  }

  const allowed = allowedMimeTypesForModule(module);
  if (!allowed.length) throw new AppError("Unsupported storage module", 400);

  let referenceId = typeof req.body?.referenceId === "string" ? req.body.referenceId : undefined;
  if (module === "placements") {
    if (req.user!.roles.includes("STUDENT")) {
      if (referenceId && referenceId !== req.user!.id) {
        throw new AppError("Students can upload placement documents only to their own profile.", 403);
      }
      referenceId = req.user!.id;
      const enrollment = await prisma.studentEnrollment.findFirst({
        where: { institutionId, userId: req.user!.id, status: "ACTIVE" },
        select: { id: true },
      });
      if (!enrollment) throw new AppError("An active student enrollment is required to upload a placement resume.", 403);
    } else {
      if (!req.user!.permissions.includes("placements.manage") || !referenceId) {
        throw new AppError("Placement managers must select an authorised student record for this file.", 403);
      }
      await assertCanViewStudent(institutionId, req.user!, referenceId);
    }
  }
  if (module === "hr") {
    if (!referenceId) throw new AppError("Employee reference is required for HR documents", 400);
    const employee = await prisma.employeeProfile.findFirst({ where: { id: referenceId, institutionId }, select: { id: true } });
    if (!employee) throw new AppError("Employee record not found in this institution", 404);
  }
  if (module === "accreditation") {
    if (!referenceId) throw new AppError("Accreditation criterion reference is required", 400);
    const criterion = await prisma.accreditationCriterion.findFirst({ where: { id: referenceId, institutionId }, select: { id: true } });
    if (!criterion) throw new AppError("Accreditation criterion not found in this institution", 404);
  }
  if (module === "compliance" && referenceId) {
    const item = await prisma.complianceRegisterItem.findFirst({ where: { id: referenceId, institutionId }, select: { id: true } });
    if (!item) throw new AppError("Compliance register item not found in this institution", 404);
  }
  if (module === "regulatory") {
    if (!referenceId) throw new AppError("Regulatory report reference is required", 400);
    const report = await prisma.regulatoryReport.findFirst({ where: { id: referenceId, institutionId }, select: { id: true } });
    if (!report) throw new AppError("Regulatory report not found in this institution", 404);
  }

  const visibility = ["hr", "accreditation", "compliance", "regulatory"].includes(module) ? "private" : req.body?.visibility === "public" ? "public" : "private";
  if (visibility === "public" && !["site"].includes(module)) {
    throw new AppError("Only public website media may use public delivery", 403);
  }

  const stored = await storeFile({
    institutionId,
    module,
    buffer: req.file.buffer,
    filename: req.file.originalname,
    mimeType: req.file.mimetype,
    ownerId: req.user!.id,
    referenceId,
    visibility,
    resourceType: resourceTypeFor(req.file.mimetype),
  });

  res.status(201).json({
    success: true,
    data: stored,
  });
};

export const get = async (req: Request, res: Response): Promise<void> => {
  const institutionId = requireInstitution(req);
  const result = await getFileDelivery(req.params.id, institutionId, req.query.download === "true");

  if (!req.user?.roles.includes("SUPER_ADMIN")) {
    const isOwner = result.file.ownerId === req.user!.id;
    const publicSiteAsset = result.file.module === "site" && result.file.visibility === "public";
    if (result.file.module === "placements") {
      if (!result.file.referenceId) throw new AppError("Placement file has no student ownership reference.", 403);
      await assertCanViewStudent(institutionId, req.user!, result.file.referenceId);
      if (!isOwner && !req.user!.permissions.includes("placements.read")) {
        throw new AppError("You are not allowed to access this placement file.", 403);
      }
    } else {
      const modulePermissions = MODULE_READ_PERMISSIONS[result.file.module] ?? MODULE_PERMISSIONS[result.file.module] ?? ["documents.read"];
      const canRead = modulePermissions.some((permission) => req.user!.permissions.includes(permission));
      if (!publicSiteAsset && !canRead && !isOwner) {
        throw new AppError("You are not allowed to access this file", 403);
      }
    }
  }

  res.json({
    success: true,
    data: {
      id: result.file.id,
      url: result.url,
      module: result.file.module,
      mimeType: result.file.mimeType,
      size: result.file.size,
      originalName: result.file.originalName,
    },
  });
};

export const remove = async (req: Request, res: Response): Promise<void> => {
  const institutionId = requireInstitution(req);
  const result = await getFileDelivery(req.params.id, institutionId);
  assertModuleAccess(req, result.file.module);
  if (result.file.module === "placements") {
    throw new AppError("Placement documents are retained as recruitment evidence and cannot be deleted through the generic file endpoint.", 409);
  }
  if (["hr", "accreditation", "compliance", "regulatory"].includes(result.file.module)) {
    throw new AppError("HR and institutional evidence files must be archived through their owning module, not deleted directly", 409);
  }
  await deleteFile(req.params.id, institutionId);
  res.json({ success: true, data: { id: req.params.id, deleted: true } });
};
