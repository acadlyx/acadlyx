import { z } from "zod";
import { optionalText, pageQuery } from "./common";

export const employeeDocumentsQuery = z.object({ ...pageQuery });
export const employeeDocumentCreateSchema = z.object({
  fileAssetId: z.string().uuid(),
  title: z.string().trim().min(2).max(160),
  category: z.enum(["IDENTITY", "EDUCATION", "EXPERIENCE", "ADDRESS", "BANK", "TAX", "CONTRACT", "OTHER"]),
  issueDate: z.coerce.date().optional(),
  expiryDate: z.coerce.date().optional(),
});
export const employeeDocumentStatusSchema = z.object({
  status: z.enum(["VERIFIED", "REJECTED", "ARCHIVED"]),
  note: optionalText(1000),
});
export const onboardingTasksQuery = z.object({ ...pageQuery });
export const onboardingTaskCreateSchema = z.object({
  title: z.string().trim().min(2).max(160),
  description: optionalText(2000),
  isRequired: z.boolean().default(true),
  dueDate: z.coerce.date().optional(),
  assignedToId: z.string().uuid().optional(),
});
export const onboardingTaskUpdateSchema = z.object({
  status: z.enum(["PENDING", "IN_PROGRESS", "COMPLETED", "WAIVED"]).optional(),
  dueDate: z.preprocess((value) => value === "" ? null : value, z.coerce.date().nullable().optional()),
  assignedToId: z.preprocess((value) => value === "" ? null : value, z.string().uuid().nullable().optional()),
  completionNote: z.preprocess((value) => value === "" ? null : value, z.string().trim().max(1000).nullable().optional()),
}).refine((value) => Object.values(value).some((item) => item !== undefined), {
  message: "At least one onboarding task field must be provided",
});
