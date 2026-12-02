import { z } from "zod";
import { emptyToUndefined, optionalText, optionalUuid, pageQuery } from "./common";
import { APPLICANT_STAGES, REQUISITION_STATUSES } from "../services/hrRecruitment.domain";
import { EMPLOYMENT_TYPES } from "./hr.validators";

export const requisitionListQuery = z.object({
  ...pageQuery,
  status: z.enum(REQUISITION_STATUSES).optional(),
  departmentId: z.string().uuid().optional(),
  search: optionalText(120),
});

export const createRequisitionSchema = z.object({
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().min(10).max(8000),
  requirements: optionalText(8000),
  employmentType: z.enum(EMPLOYMENT_TYPES).default("FULL_TIME"),
  openings: z.coerce.number().int().min(1).max(500).default(1),
  departmentId: z.preprocess((value) => value === "" ? null : value, z.string().uuid().nullable().optional()),
  location: optionalText(160),
  closingDate: emptyToUndefined(z.coerce.date()),
});

export const updateRequisitionSchema = z.object({
  title: z.string().trim().min(3).max(160).optional(),
  description: z.string().trim().min(10).max(8000).optional(),
  requirements: optionalText(8000),
  employmentType: z.enum(EMPLOYMENT_TYPES).optional(),
  openings: z.coerce.number().int().min(1).max(500).optional(),
  departmentId: z.preprocess((value) => value === "" ? null : value, z.string().uuid().nullable().optional()),
  location: optionalText(160),
  closingDate: emptyToUndefined(z.coerce.date()),
  status: z.enum(REQUISITION_STATUSES).optional(),
});

export const applicantListQuery = z.object({
  ...pageQuery,
  status: z.enum(APPLICANT_STAGES).optional(),
  search: optionalText(120),
});

export const createApplicantSchema = z.object({
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
  email: z.string().trim().toLowerCase().email().max(200),
  phone: optionalText(30),
  source: optionalText(80),
  coverNote: optionalText(3000),
});

export const changeApplicantStageSchema = z.object({
  status: z.enum(APPLICANT_STAGES),
  note: optionalText(1000),
});

export type CreateRequisitionInput = z.infer<typeof createRequisitionSchema>;
export type UpdateRequisitionInput = z.infer<typeof updateRequisitionSchema>;
export type CreateApplicantInput = z.infer<typeof createApplicantSchema>;
