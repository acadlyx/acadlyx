import { z } from "zod";
import { optionalText, pageQuery } from "./common";
const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const payrollComponentCreateSchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{2,24}$/),
  name: z.string().trim().min(1).max(120),
  category: z.enum(["EARNING", "DEDUCTION"]),
  calculationType: z.enum(["FIXED", "PERCENTAGE_OF_BASIC", "PERCENTAGE_OF_GROSS"]),
  isTaxable: z.boolean().default(true),
});
export const payrollStructureCreateSchema = z.object({
  name: z.string().trim().min(1).max(140),
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{2,24}$/),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/).default("INR"),
  effectiveFrom: dateKey,
  effectiveTo: dateKey.optional(),
  items: z.array(z.object({
    componentId: z.string().uuid(),
    amount: z.coerce.number().min(0).max(100000000),
    percentage: z.coerce.number().min(0).max(100).nullable().optional(),
  })).min(1).max(100),
});
export const payrollStructureStatusSchema = z.object({ status: z.enum(["ACTIVE", "ARCHIVED"]) });
export const salaryAssignmentSchema = z.object({
  employeeProfileId: z.string().uuid(), salaryStructureId: z.string().uuid(),
  effectiveFrom: dateKey, effectiveTo: dateKey.optional(),
});
export const statutoryRuleCreateSchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{2,24}$/),
  name: z.string().trim().min(1).max(160),
  ruleType: z.enum(["PF", "ESI", "TDS", "OTHER"]),
  contributionSide: z.enum(["EMPLOYEE", "EMPLOYER", "BOTH"]),
  calculationBase: z.enum(["BASIC", "GROSS", "TAXABLE_GROSS"]),
  ratePercent: z.coerce.number().min(0).max(100).default(0),
  fixedAmount: z.coerce.number().min(0).optional(),
  calculationCap: z.coerce.number().min(0).optional(),
  isApplicable: z.boolean().default(false),
  jurisdiction: optionalText(120),
  referenceUrl: z.string().url().max(1000).optional(),
  effectiveFrom: dateKey,
  effectiveTo: dateKey.optional(),
}).superRefine((value, context) => {
  if (value.isApplicable && value.fixedAmount !== undefined && value.ratePercent > 0) {
    context.addIssue({ code: "custom", path: ["fixedAmount"], message: "Use either a fixed amount or a percentage, not both" });
  }
  if (value.isApplicable && value.fixedAmount === undefined && value.ratePercent === 0) {
    context.addIssue({ code: "custom", path: ["ratePercent"], message: "Applicable rules require a positive rate or a fixed amount" });
  }
});
export const statutoryRuleVerifySchema = z.object({
  verificationNote: z.string().trim().min(10).max(1500),
});
export const payrollRunCreateSchema = z.object({
  periodStart: dateKey, periodEnd: dateKey,
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/).default("INR"),
}).refine((value) => value.periodStart <= value.periodEnd, "periodEnd must not precede periodStart");
export const payrollRunReviewSchema = z.object({
  status: z.enum(["APPROVED", "REJECTED"]),
  reviewNote: optionalText(1500),
});
export const payrollListQuery = z.object({ ...pageQuery });

export const payrollRunPaidSchema = z.object({
  paymentReference: z.string().trim().min(3).max(160),
});
