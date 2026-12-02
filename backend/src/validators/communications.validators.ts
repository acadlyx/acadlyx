import { z } from "zod";
import { pageQuery } from "./common";

export const communicationConsentSchema = z.object({
  channel: z.enum(["EMAIL","SMS","WHATSAPP"]),
  purpose: z.enum(["ACADEMIC","FINANCE","HR","SECURITY","TRANSACTIONAL","MARKETING","GENERAL"]),
  granted: z.boolean(),
  source: z.string().trim().max(80).optional(),
  policyVersion: z.string().trim().max(60).optional(),
});
export const communicationSendSchema = z.object({
  userId: z.string().uuid(),
  channel: z.enum(["EMAIL","SMS","WHATSAPP"]),
  purpose: z.enum(["ACADEMIC","FINANCE","HR","SECURITY","TRANSACTIONAL","MARKETING","GENERAL"]),
  subject: z.string().trim().min(1).max(200).optional(),
  body: z.string().min(1).max(20000),
  idempotencyKey: z.string().trim().min(8).max(120).optional(),
}).superRefine((value, context) => {
  if (value.channel === "EMAIL" && !value.subject?.trim()) {
    context.addIssue({ code: "custom", path: ["subject"], message: "An email subject is required" });
  }
});
export const communicationDeliveryQuery = z.object({
  ...pageQuery,
  status: z.enum(["QUEUED","SENT","DELIVERED","FAILED","BOUNCED"]).optional(),
  channel: z.enum(["EMAIL","SMS","WHATSAPP"]).optional(),
  purpose: z.enum(["ACADEMIC","FINANCE","HR","SECURITY","TRANSACTIONAL","MARKETING","GENERAL"]).optional(),
  userId: z.string().uuid().optional(),
});
