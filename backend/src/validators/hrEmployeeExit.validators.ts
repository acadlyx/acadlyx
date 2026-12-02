import {z} from "zod";
import {optionalText,pageQuery} from "./common";
const dateKey=z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const exitCreateSchema=z.object({
 separationType:z.enum(["RESIGNATION","TERMINATION","RETIREMENT","CONTRACT_END"]),
 noticeDate:dateKey,proposedLastWorkingDate:dateKey,reason:z.string().trim().min(10).max(3000),
});
export const exitListQuery=z.object({...pageQuery,status:z.enum(["SUBMITTED","IN_REVIEW","CLEARANCE_PENDING","SETTLEMENT_PENDING","REJECTED","COMPLETED","CANCELLED"]).optional(),employeeProfileId:z.string().uuid().optional()});
export const exitReviewSchema=z.object({status:z.enum(["CLEARANCE_PENDING","REJECTED"]),approvedLastWorkingDate:dateKey.optional(),reviewNote:optionalText(1500)});
export const exitClearanceCreateSchema=z.object({title:z.string().trim().min(2).max(160),department:optionalText(120),isRequired:z.boolean().default(true),assignedToId:z.string().uuid().optional(),note:optionalText(1000)});
export const exitClearanceUpdateSchema=z.object({status:z.enum(["CLEARED","WAIVED","PENDING"]),note:optionalText(1200)});
export const exitSettlementSchema=z.object({
 unpaidSalary:z.coerce.number().min(0),leaveEncashment:z.coerce.number().min(0),gratuityAmount:z.coerce.number().min(0),
 bonusAmount:z.coerce.number().min(0),otherSettlement:z.coerce.number().min(0),deductions:z.coerce.number().min(0),recoveries:z.coerce.number().min(0),
 currency:z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/),settlementNote:optionalText(2000),
});
export const exitPaidSchema=z.object({
 paymentReference:z.string().trim().min(4).max(180),
 relievingCertificateReference:z.string().trim().min(2).max(180),
 experienceCertificateReference:z.string().trim().min(2).max(180),
});
