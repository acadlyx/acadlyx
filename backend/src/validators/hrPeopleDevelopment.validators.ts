import { z } from "zod";
import { optionalText,pageQuery } from "./common";
const dateKey=z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const trainingTypes=["FDP","WORKSHOP","SEMINAR","WEBINAR","CERTIFICATION","OTHER"] as const;

export const trainingProgramCreateSchema=z.object({
  code:z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{2,24}$/),
  title:z.string().trim().min(2).max(180),
  programType:z.enum(trainingTypes),
  provider:optionalText(160),description:optionalText(3000),
  deliveryMode:z.enum(["ONSITE","ONLINE","HYBRID"]).default("ONSITE"),
  venue:optionalText(180),startDate:dateKey,endDate:dateKey,
  durationHours:z.coerce.number().positive().max(10000),
  capacity:z.coerce.number().int().positive().max(10000).optional(),
});
export const trainingEnrollmentQuery=z.object({...pageQuery});
export const trainingEnrollmentUpdateSchema=z.object({
  status:z.enum(["ATTENDED","COMPLETED","NOT_COMPLETED","CANCELLED"]),
  attendancePercent:z.coerce.number().min(0).max(100),
  certificateReference:optionalText(160),completionNote:optionalText(1000),
});
export const appraisalCycleCreateSchema=z.object({
  name:z.string().trim().min(2).max(160),
  periodStart:dateKey,periodEnd:dateKey,dueDate:dateKey.optional(),
});
export const appraisalCycleStatusSchema=z.object({status:z.enum(["OPEN","CLOSED"])});
export const appraisalCreateSchema=z.object({
  cycleId:z.string().uuid(),employeeProfileId:z.string().uuid(),reviewerId:z.string().uuid(),
  kpis:z.array(z.object({code:z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{2,24}$/),title:z.string().trim().min(2).max(160),description:optionalText(800),weightPercent:z.coerce.number().positive().max(100)})).min(1).max(50),
});
export const appraisalSubmitSchema=z.object({
  selfSummary:z.string().trim().min(10).max(4000),
  kpis:z.array(z.object({kpiId:z.string().uuid(),selfRating:z.coerce.number().int().min(1).max(5)})).min(1).max(50),
});
export const appraisalReviewSchema=z.object({
  managerSummary:z.string().trim().min(10).max(4000),
  kpis:z.array(z.object({kpiId:z.string().uuid(),reviewerRating:z.coerce.number().int().min(1).max(5),reviewerComment:optionalText(1000)})).min(1).max(50),
});
export const appraisalListQuery=z.object({
  ...pageQuery,status:z.enum(["DRAFT","SELF_SUBMITTED","REVIEWED","ACKNOWLEDGED"]).optional(),
  reviewerId:z.string().uuid().optional(),employeeProfileId:z.string().uuid().optional(),
});
export const appraisalAcknowledgeSchema=z.object({note:optionalText(1000)});
export const workloadCreateSchema=z.object({
  employeeProfileId:z.string().uuid(),periodStart:dateKey,periodEnd:dateKey,
  teachingHours:z.coerce.number().min(0).max(168),labHours:z.coerce.number().min(0).max(168),
  researchHours:z.coerce.number().min(0).max(168),mentoringHours:z.coerce.number().min(0).max(168),
  administrativeHours:z.coerce.number().min(0).max(168),notes:optionalText(1500),
});
export const workloadListQuery=z.object({...pageQuery,employeeProfileId:z.string().uuid().optional()});
export const benefitCreateSchema=z.object({
  employeeProfileId:z.string().uuid(),benefitType:z.enum(["HEALTH_INSURANCE","LIFE_INSURANCE","ACCIDENT","RETIREMENT","OTHER"]),
  provider:z.string().trim().min(2).max(160),planName:z.string().trim().min(2).max(160),
  maskedPolicyReference:optionalText(80),
  coverageAmount:z.coerce.number().min(0).optional(),annualPremium:z.coerce.number().min(0).optional(),
  currency:z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/).default("INR"),
  effectiveFrom:dateKey,effectiveTo:dateKey.optional(),notes:optionalText(1500),
});
export const benefitStatusSchema=z.object({status:z.enum(["EXPIRED","TERMINATED"])});
export const benefitListQuery=z.object({...pageQuery,employeeProfileId:z.string().uuid().optional()});
