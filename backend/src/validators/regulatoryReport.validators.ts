import {z} from "zod";
import {optionalText,pageQuery} from "./common";
const metricsSchema=z.object({
 totalStudents:z.coerce.number().int().min(0),
 totalEmployees:z.coerce.number().int().min(0),
 totalDepartments:z.coerce.number().int().min(0),
 totalPrograms:z.coerce.number().int().min(0),
 totalCourses:z.coerce.number().int().min(0),
});
export const regulatoryCreateSchema=z.object({reportType:z.enum(["AISHE","NIRF"]),reportingPeriod:z.string().trim().min(2).max(40),title:z.string().trim().min(2).max(180)});
export const regulatoryListQuery=z.object({...pageQuery,reportType:z.enum(["AISHE","NIRF"]).optional(),reportingPeriod:z.string().optional(),status:z.string().optional()});
export const regulatoryRevisionSchema=z.object({metrics:metricsSchema,overrideReason:z.string().trim().min(10).max(2000)});
export const regulatoryTemplateSchema=z.object({templateReference:z.string().trim().min(3).max(240)});
export const regulatorySubmissionSchema=z.object({status:z.enum(["SUBMITTED","ACKNOWLEDGED","RETURNED"]),submissionReference:optionalText(240),note:optionalText(1500)});

export const regulatoryAttachmentSchema=z.object({
 fileAssetId:z.string().uuid(),
 title:z.string().trim().min(2).max(180),
});
