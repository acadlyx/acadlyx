import { z } from "zod";
import { optionalText, pageQuery } from "./common";

const dateKey = z.string().regex(/^\\d{4}-\\d{2}-\\d{2}$/);
const uuid = z.string().uuid();
const evidenceUrl = z.string().url().max(500).optional();
export const complianceCreateSchema = z.object({
  referenceCode: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{2,32}$/),
  title: z.string().trim().min(3).max(180),
  category: z.enum(["STATUTORY","REGULATORY","POLICY","ACCREDITATION","SAFETY","DATA_PRIVACY","OTHER"]),
  authority: z.string().trim().min(2).max(180),
  description: optionalText(3000),
  requirement: z.string().trim().min(5).max(5000),
  frequency: z.enum(["ONE_TIME","MONTHLY","QUARTERLY","HALF_YEARLY","ANNUAL","ONGOING"]).default("ANNUAL"),
  riskLevel: z.enum(["LOW","MEDIUM","HIGH","CRITICAL"]).default("MEDIUM"),
  dueDate: dateKey.optional(),
  ownerId: uuid,
  evidenceFileAssetId: uuid.optional(),
  evidenceReference: evidenceUrl,
});
export const complianceUpdateSchema = z.object({
  title: z.string().trim().min(3).max(180).optional(),
  category: z.enum(["STATUTORY","REGULATORY","POLICY","ACCREDITATION","SAFETY","DATA_PRIVACY","OTHER"]).optional(),
  authority: z.string().trim().min(2).max(180).optional(),
  description: optionalText(3000),
  requirement: z.string().trim().min(5).max(5000).optional(),
  frequency: z.enum(["ONE_TIME","MONTHLY","QUARTERLY","HALF_YEARLY","ANNUAL","ONGOING"]).optional(),
  riskLevel: z.enum(["LOW","MEDIUM","HIGH","CRITICAL"]).optional(),
  dueDate: dateKey.nullable().optional(),
  ownerId: uuid.optional(),
  evidenceFileAssetId: uuid.nullable().optional(),
  evidenceReference: evidenceUrl.nullable(),
}).refine((value) => Object.values(value).some((item) => item !== undefined), {
  message: "Provide at least one field to update",
});
export const complianceListQuery = z.object({
  ...pageQuery,
  status: z.enum(["DRAFT","OPEN","IN_REVIEW","APPROVED","COMPLIANT","RETURNED","WAIVED","CLOSED"]).optional(),
  category: z.enum(["STATUTORY","REGULATORY","POLICY","ACCREDITATION","SAFETY","DATA_PRIVACY","OTHER"]).optional(),
  riskLevel: z.enum(["LOW","MEDIUM","HIGH","CRITICAL"]).optional(),
  ownerId: uuid.optional(),
  overdueOnly: z.coerce.boolean().optional(),
  search: z.string().trim().max(120).optional(),
});
export const complianceNoteSchema = z.object({ note: z.string().trim().min(3).max(2000) });
export const complianceReviewSchema = z.object({
  decision: z.enum(["APPROVED","RETURNED"]),
  note: z.string().trim().min(3).max(2000),
});
export const complianceAttestSchema = z.object({
  note: z.string().trim().min(3).max(2000),
  evidenceFileAssetId: uuid.optional(),
  evidenceReference: evidenceUrl,
});
