import { z } from "zod";
import { pageQuery } from "./common";

const uuid = z.string().uuid();
const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const money = z.string().regex(/^\d{1,16}(?:\.\d{1,2})?$/);
const noteSchema = z.object({ note: z.string().trim().min(3).max(2000) });

export const accountingAccountCreateSchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9._-]{2,32}$/),
  name: z.string().trim().min(2).max(160),
  accountType: z.enum(["ASSET","LIABILITY","EQUITY","INCOME","EXPENSE"]),
  parentId: uuid.optional(),
  description: z.string().trim().max(1000).optional(),
});
export const accountingAccountUpdateSchema = z.object({
  name: z.string().trim().min(2).max(160).optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  parentId: uuid.nullable().optional(),
  isActive: z.boolean().optional(),
}).refine((value) => Object.values(value).some((field) => field !== undefined), {
  message: "Provide at least one account field to update",
});
const journalLineSchema = z.object({
  accountId: uuid,
  description: z.string().trim().max(500).optional(),
  debit: money.default("0"),
  credit: money.default("0"),
}).superRefine((line, context) => {
  const debit = Number(line.debit);
  const credit = Number(line.credit);
  if (!Number.isFinite(debit) || !Number.isFinite(credit) || debit < 0 || credit < 0) {
    context.addIssue({ code: "custom", path: ["debit"], message: "Debit and credit must be finite nonnegative amounts" });
  }
  if ((debit > 0) === (credit > 0)) {
    context.addIssue({ code: "custom", path: ["debit"], message: "Enter either a positive debit or a positive credit on each line" });
  }
});
export const accountingJournalCreateSchema = z.object({
  entryDate: dateKey,
  description: z.string().trim().min(3).max(500),
  referenceType: z.string().trim().max(80).optional(),
  referenceNumber: z.string().trim().max(120).optional(),
  lines: z.array(journalLineSchema).min(2).max(100),
});
export const accountingListQuery = z.object({
  ...pageQuery,
  status: z.enum(["DRAFT","PENDING_APPROVAL","APPROVED","POSTED","REVERSED"]).optional(),
  dateFrom: dateKey.optional(),
  dateTo: dateKey.optional(),
});
export const accountingAccountListQuery = z.object({
  accountType: z.enum(["ASSET","LIABILITY","EQUITY","INCOME","EXPENSE"]).optional(),
  activeOnly: z.coerce.boolean().optional(),
});
export const accountingTrialBalanceQuery = z.object({
  dateFrom: dateKey.optional(),
  dateTo: dateKey.optional(),
});
export const accountingNoteSchema = noteSchema;
