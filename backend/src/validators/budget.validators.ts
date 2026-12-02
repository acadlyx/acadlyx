import { z } from "zod";
import { pageQuery } from "./common";

const uuid = z.string().uuid();
const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const amount = z.string().regex(/^\d{1,16}(?:\.\d{1,2})?$/);
const line = z.object({
  accountId: uuid,
  allocatedAmount: amount,
  reserveAmount: amount.default("0"),
  notes: z.string().trim().max(1000).optional(),
  costCenterId: uuid.optional(),
  departmentId: uuid.optional(),
  programId: uuid.optional(),
});
export const budgetCreateSchema = z.object({
  fiscalYear: z.string().regex(/^FY\d{4}-\d{2}$/),
  title: z.string().trim().min(3).max(160),
  currency: z.string().regex(/^[A-Z]{3}$/).default("INR"),
  startDate: dateKey,
  endDate: dateKey,
  notes: z.string().trim().max(3000).optional(),
  lines: z.array(line).min(1).max(300),
});
export const budgetListQuery = z.object({
  ...pageQuery,
  status: z.enum(["DRAFT","PENDING_APPROVAL","RETURNED","APPROVED","ACTIVE","CLOSED"]).optional(),
  fiscalYear: z.string().regex(/^FY\d{4}-\d{2}$/).optional(),
});
export const budgetNoteSchema = z.object({ note: z.string().trim().min(3).max(2000) });
export const budgetReviewSchema = z.object({
  decision: z.enum(["APPROVED","RETURNED"]),
  note: z.string().trim().min(3).max(2000),
});
