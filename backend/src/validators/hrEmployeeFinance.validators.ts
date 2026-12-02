import { z } from "zod";
import { optionalText, pageQuery } from "./common";

const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const currencyCode = z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/);

export const expenseCreateSchema = z.object({
  category: z.enum(["TRAVEL","MEALS","SUPPLIES","COMMUNICATION","TRAINING","MEDICAL","ACCOMMODATION","OTHER"]),
  merchantName: optionalText(160),
  description: z.string().trim().min(5).max(2000),
  incurredOn: dateKey,
  currency: currencyCode.default("INR"),
  requestedAmount: z.coerce.number().positive().max(100000000),
});
export const expenseListQuery = z.object({
  ...pageQuery,
  status: z.enum(["DRAFT","SUBMITTED","APPROVED","REJECTED","PAID","VOID"]).optional(),
  employeeProfileId: z.string().uuid().optional(),
  fromDate: dateKey.optional(),
  toDate: dateKey.optional(),
});
export const expenseSubmitSchema = z.object({ note: optionalText(1000) });
export const expenseReviewSchema = z.object({
  status: z.enum(["APPROVED","REJECTED"]),
  approvedAmount: z.coerce.number().positive().max(100000000).optional(),
  reviewNote: optionalText(1500),
});
export const expensePaymentSchema = z.object({
  paymentReference: z.string().trim().min(4).max(160),
  paidAt: z.coerce.date().optional(),
});

export const advanceCreateSchema = z.object({
  purpose: z.string().trim().min(5).max(1500),
  currency: currencyCode.default("INR"),
  requestedAmount: z.coerce.number().positive().max(100000000),
});
export const advanceListQuery = z.object({
  ...pageQuery,
  status: z.enum(["PENDING","APPROVED","REJECTED","DISBURSED","PARTIALLY_REPAID","SETTLED","VOID"]).optional(),
  employeeProfileId: z.string().uuid().optional(),
});
export const advanceReviewSchema = z.object({
  status: z.enum(["APPROVED","REJECTED"]),
  approvedAmount: z.coerce.number().positive().max(100000000).optional(),
  approvalNote: optionalText(1500),
});
export const advanceDisbursementSchema = z.object({
  disbursementReference: z.string().trim().min(4).max(160),
  disbursedAt: z.coerce.date().optional(),
});
export const advanceRepaymentSchema = z.object({
  amount: z.coerce.number().positive().max(100000000),
  repaymentDate: dateKey,
  method: z.enum(["BANK_TRANSFER","PAYROLL_DEDUCTION","CASH","OTHER"]),
  reference: optionalText(160),
  note: optionalText(1000),
});
