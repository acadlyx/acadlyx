import {Prisma} from "@prisma/client";
import {prisma} from "../lib/prisma";
import {AppError} from "../middleware/errorHandler";
import {AuthenticatedUser} from "../types/auth";
import {PaginationParams} from "../utils/pagination";
import {recordAuditLog} from "./audit.service";

type Meta={ipAddress?:string;userAgent?:string};
type ReportType="AISHE"|"NIRF";
type Metrics={
 totalStudents:number;totalEmployees:number;totalDepartments:number;totalPrograms:number;totalCourses:number;
};
function asObject(value:Prisma.JsonValue):Record<string,unknown>{
 return value!==null&&typeof value==="object"&&!Array.isArray(value)?value as Record<string,unknown>:{};
}
async function captureSourceMetrics(institutionId:string):Promise<Metrics>{
 const [totalStudents,totalEmployees,totalDepartments,totalPrograms,totalCourses]=await Promise.all([
  prisma.studentProfile.count({where:{institutionId}}),
  prisma.employeeProfile.count({where:{institutionId}}),
  prisma.department.count({where:{institutionId}}),
  prisma.program.count({where:{institutionId}}),
  prisma.course.count({where:{institutionId}}),
 ]);
 return {totalStudents,totalEmployees,totalDepartments,totalPrograms,totalCourses};
}
function validateMetrics(value:unknown):string[]{
 const issues:string[]=[];
 if(!value||typeof value!=="object"||Array.isArray(value))return ["Report metrics object is missing"];
 const obj=value as Record<string,unknown>;
 for(const key of ["totalStudents","totalEmployees","totalDepartments","totalPrograms","totalCourses"]){
  const v=obj[key];
  if(typeof v!=="number"||!Number.isFinite(v)||v<0||!Number.isInteger(v))issues.push(key+" must be a non-negative whole number");
 }
 return issues;
}
export async function listRegulatoryReports(institutionId:string,pagination:PaginationParams,filters:{reportType?:string;reportingPeriod?:string;status?:string}){
 const where={institutionId,...(filters.reportType?{reportType:filters.reportType}:{}),...(filters.reportingPeriod?{reportingPeriod:filters.reportingPeriod}:{}),...(filters.status?{status:filters.status}:{})};
 const [items,total]=await Promise.all([
  prisma.regulatoryReport.findMany({where,include:{createdBy:{select:{firstName:true,lastName:true}},mappingConfirmedBy:{select:{firstName:true,lastName:true}},submittedBy:{select:{firstName:true,lastName:true}}},orderBy:[{reportType:"asc"},{reportingPeriod:"desc"},{version:"desc"}],skip:pagination.skip,take:pagination.take}),
  prisma.regulatoryReport.count({where}),
 ]);
 return {items,total};
}
export async function createRegulatoryReport(institutionId:string,actor:AuthenticatedUser,input:{reportType:ReportType;reportingPeriod:string;title:string},meta:Meta){
 const sourceMetrics=await captureSourceMetrics(institutionId);
 const sourceSnapshot:Prisma.InputJsonObject={
  capturedAt:new Date().toISOString(),
  description:"Internal baseline counts captured from ACADLYX records. These fields are not an official AISHE/NIRF template mapping.",
  sources:{
   totalStudents:{model:"StudentProfile",count:sourceMetrics.totalStudents},
   totalEmployees:{model:"EmployeeProfile",count:sourceMetrics.totalEmployees},
   totalDepartments:{model:"Department",count:sourceMetrics.totalDepartments},
   totalPrograms:{model:"Program",count:sourceMetrics.totalPrograms},
   totalCourses:{model:"Course",count:sourceMetrics.totalCourses},
  },
 };
 const payload:Prisma.InputJsonObject={
  metrics:sourceMetrics,
  fieldNotes:{},
  templateVersion:null,
  manualOverrides:{},
 };
 const existing=await prisma.regulatoryReport.findFirst({
  where:{institutionId,reportType:input.reportType,reportingPeriod:input.reportingPeriod},
  orderBy:{version:"desc"},select:{version:true},
 });
 const report=await prisma.regulatoryReport.create({
  data:{
   institutionId,reportType:input.reportType,reportingPeriod:input.reportingPeriod.trim(),
   title:input.title.trim(),version:(existing?.version??0)+1,status:"DRAFT",
   payload,sourceSnapshot,createdById:actor.id,
  },
 });
 await prisma.regulatoryReportEvent.create({data:{institutionId,reportId:report.id,fromStatus:null,toStatus:"DRAFT",changedById:actor.id,note:"Report snapshot created from current institutional records"}});
 await recordAuditLog({institutionId,userId:actor.id,action:"regulatory.report.created",entityType:"RegulatoryReport",entityId:report.id,metadata:{reportType:report.reportType,reportingPeriod:report.reportingPeriod,version:report.version,sourceMetrics},...meta});
 return report;
}
export async function reviseRegulatoryReport(institutionId:string,actor:AuthenticatedUser,id:string,input:{metrics:Metrics;overrideReason:string},meta:Meta){
 const existing=await prisma.regulatoryReport.findFirst({where:{id,institutionId}});
 if(!existing)throw new AppError("Regulatory report not found",404);
 if(!["DRAFT","VALIDATION_PENDING","RETURNED"].includes(existing.status))throw new AppError("Submitted or ready report revisions must be created as a new reporting period/version workflow",409);
 const issues=validateMetrics(input.metrics);
 if(issues.length)throw new AppError(issues.join("; "),422);
 if(!input.overrideReason.trim())throw new AppError("An explanation for metric revisions is required",422);
 const latest=await prisma.regulatoryReport.findFirst({where:{institutionId,reportType:existing.reportType,reportingPeriod:existing.reportingPeriod},orderBy:{version:"desc"},select:{version:true}});
 const currentPayload=asObject(existing.payload);
 const nextPayload:Prisma.InputJsonObject={
  ...currentPayload,
  metrics:input.metrics,
  manualOverrides:{reason:input.overrideReason.trim(),changedBy:actor.id,changedAt:new Date().toISOString()},
  templateVersion:null,
 };
 const row=await prisma.regulatoryReport.create({
  data:{
   institutionId,reportType:existing.reportType,reportingPeriod:existing.reportingPeriod,title:existing.title,
   version:(latest?.version??existing.version)+1,status:"DRAFT",payload:nextPayload,
   sourceSnapshot:existing.sourceSnapshot,createdById:actor.id,
  },
 });
 await prisma.regulatoryReportEvent.create({data:{institutionId,reportId:row.id,fromStatus:null,toStatus:"DRAFT",changedById:actor.id,note:"Revision created from report version "+existing.version+": "+input.overrideReason.trim()}});
 await recordAuditLog({institutionId,userId:actor.id,action:"regulatory.report.revised",entityType:"RegulatoryReport",entityId:row.id,metadata:{previousVersion:existing.version,newVersion:row.version,reason:input.overrideReason},...meta});
 return row;
}
export async function validateRegulatoryReport(institutionId:string,actor:AuthenticatedUser,id:string,meta:Meta){
 const report=await prisma.regulatoryReport.findFirst({where:{id,institutionId}});
 if(!report)throw new AppError("Regulatory report not found",404);
 if(!["DRAFT","VALIDATION_PENDING","RETURNED"].includes(report.status))throw new AppError("Only draft or returned reports can be validated",409);
 const payload=asObject(report.payload),metrics=payload.metrics;
 const issues=validateMetrics(metrics);
 if(!report.mappingConfirmed||!report.templateReference)issues.push("Institution must confirm the applicable external government template and its version");
 const status=issues.length?"VALIDATION_PENDING":"READY";
 const updated=await prisma.regulatoryReport.update({
  where:{id},
  data:{status,validationIssues:issues as Prisma.InputJsonValue,validatedAt:new Date()},
 });
 await prisma.regulatoryReportEvent.create({data:{institutionId,reportId:id,fromStatus:report.status,toStatus:status,changedById:actor.id,note:issues.length?issues.join("; "):"Internal field validation passed and template mapping is confirmed"}});
 await recordAuditLog({institutionId,userId:actor.id,action:"regulatory.report.validated",entityType:"RegulatoryReport",entityId:id,metadata:{status,issueCount:issues.length},...meta});
 return updated;
}
export async function confirmRegulatoryTemplate(institutionId:string,actor:AuthenticatedUser,id:string,input:{templateReference:string},meta:Meta){
 const report=await prisma.regulatoryReport.findFirst({where:{id,institutionId},select:{id:true,status:true}});
 if(!report)throw new AppError("Regulatory report not found",404);
 if(!["DRAFT","VALIDATION_PENDING","RETURNED"].includes(report.status))throw new AppError("Template mapping cannot change after report readiness or submission",409);
 if(!input.templateReference.trim())throw new AppError("Applicable template name/version/reference is required",422);
 const updated=await prisma.regulatoryReport.update({where:{id},data:{mappingConfirmed:true,mappingConfirmedById:actor.id,mappingConfirmedAt:new Date(),templateReference:input.templateReference.trim(),status:"DRAFT",validationIssues:Prisma.JsonNull}});
 await prisma.regulatoryReportEvent.create({data:{institutionId,reportId:id,fromStatus:report.status,toStatus:"DRAFT",changedById:actor.id,note:"Institution confirmed template mapping: "+input.templateReference.trim()}});
 await recordAuditLog({institutionId,userId:actor.id,action:"regulatory.report.template_confirmed",entityType:"RegulatoryReport",entityId:id,metadata:{templateReference:input.templateReference},...meta});
 return updated;
}
export async function updateRegulatorySubmission(institutionId:string,actor:AuthenticatedUser,id:string,input:{status:"SUBMITTED"|"ACKNOWLEDGED"|"RETURNED";submissionReference?:string;note?:string},meta:Meta){
 const existing=await prisma.regulatoryReport.findFirst({where:{id,institutionId},select:{id:true,status:true,mappingConfirmed:true,validationIssues:true}});
 if(!existing)throw new AppError("Regulatory report not found",404);
 const allowed:Record<string,string[]>={READY:["SUBMITTED"],SUBMITTED:["ACKNOWLEDGED","RETURNED"]};
 if(!allowed[existing.status]?.includes(input.status))throw new AppError("Report must be validated and ready before submission, or already submitted for acknowledgment",409);
 if(input.status==="SUBMITTED"&&(!input.submissionReference||!input.submissionReference.trim()))throw new AppError("External government submission reference is required",422);
 const updated=await prisma.regulatoryReport.update({where:{id},data:{
  status:input.status,
  submissionReference:input.submissionReference?.trim()||undefined,
  submittedAt:input.status==="SUBMITTED"?new Date():undefined,
  submittedById:input.status==="SUBMITTED"?actor.id:undefined,
 }});
 await prisma.regulatoryReportEvent.create({data:{institutionId,reportId:id,fromStatus:existing.status,toStatus:input.status,changedById:actor.id,note:input.note?.trim()||input.submissionReference?.trim()||null}});
 await recordAuditLog({institutionId,userId:actor.id,action:"regulatory.report.submission_status",entityType:"RegulatoryReport",entityId:id,metadata:{from:existing.status,to:input.status,submissionReference:input.submissionReference},...meta});
 return updated;
}
export async function listRegulatoryEvents(institutionId:string,id:string,pagination:PaginationParams){
 const report=await prisma.regulatoryReport.findFirst({where:{id,institutionId},select:{id:true}});
 if(!report)throw new AppError("Regulatory report not found",404);
 const where={institutionId,reportId:id};
 const [items,total]=await Promise.all([
  prisma.regulatoryReportEvent.findMany({where,include:{changedBy:{select:{firstName:true,lastName:true}}},orderBy:{createdAt:"desc"},skip:pagination.skip,take:pagination.take}),
  prisma.regulatoryReportEvent.count({where}),
 ]);
 return {items,total};
}
