import {Prisma} from "@prisma/client";
import * as XLSX from "xlsx";
import {prisma} from "../lib/prisma";
import {AppError} from "../middleware/errorHandler";
import {AuthenticatedUser} from "../types/auth";
import {PaginationParams} from "../utils/pagination";
import {recordAuditLog} from "./audit.service";

type Meta={ipAddress?:string;userAgent?:string};
const dateOnly=(value:string)=>new Date(value+"T00:00:00.000Z");
const dateRegex=/^\d{4}-\d{2}-\d{2}$/;
function assertDateRange(start:string,end?:string){
 if(!dateRegex.test(start)||(end!==undefined&&!dateRegex.test(end))||(end!==undefined&&end<start))throw new AppError("Invalid date range",422);
}
async function frameworkOrThrow(institutionId:string,id:string){
 const row=await prisma.accreditationFramework.findFirst({where:{id,institutionId},select:{id:true,status:true}});
 if(!row)throw new AppError("Accreditation framework not found",404);
 return row;
}
async function criterionOrThrow(institutionId:string,id:string){
 const row=await prisma.accreditationCriterion.findFirst({where:{id,institutionId},select:{id:true,frameworkId:true}});
 if(!row)throw new AppError("Accreditation criterion not found",404);
 return row;
}

export async function listFrameworks(institutionId:string){
 return prisma.accreditationFramework.findMany({
  where:{institutionId},
  include:{_count:{select:{criteria:true,deadlines:true,submissions:true}}},
  orderBy:[{frameworkType:"asc"},{name:"asc"}],
 });
}
export async function createFramework(institutionId:string,actor:AuthenticatedUser,input:{
 code:string;name:string;frameworkType:"IQAC"|"NAAC"|"NBA";version?:string;cycleStart?:string;cycleEnd?:string;
},meta:Meta){
 if(input.cycleStart)assertDateRange(input.cycleStart,input.cycleEnd);
 try{
  const row=await prisma.accreditationFramework.create({
   data:{institutionId,code:input.code.toUpperCase(),name:input.name.trim(),frameworkType:input.frameworkType,version:input.version?.trim()||null,
    cycleStart:input.cycleStart?dateOnly(input.cycleStart):null,cycleEnd:input.cycleEnd?dateOnly(input.cycleEnd):null,createdById:actor.id},
  });
  await recordAuditLog({institutionId,userId:actor.id,action:"accreditation.framework.created",entityType:"AccreditationFramework",entityId:row.id,metadata:{code:row.code,type:row.frameworkType},...meta});
  return row;
 }catch(error){if(error instanceof Prisma.PrismaClientKnownRequestError&&error.code==="P2002")throw new AppError("Framework code already exists",409);throw error;}
}
export async function updateFrameworkStatus(institutionId:string,actor:AuthenticatedUser,id:string,status:"ACTIVE"|"ARCHIVED",meta:Meta){
 const existing=await frameworkOrThrow(institutionId,id);
 if(existing.status==="ARCHIVED"||existing.status===status)throw new AppError("Framework status cannot be changed from its current state",409);
 const updated=await prisma.accreditationFramework.update({where:{id},data:{status}});
 await recordAuditLog({institutionId,userId:actor.id,action:"accreditation.framework.status",entityType:"AccreditationFramework",entityId:id,metadata:{from:existing.status,to:status},...meta});
 return updated;
}
export async function listCriteria(institutionId:string,frameworkId:string){
 await frameworkOrThrow(institutionId,frameworkId);
 return prisma.accreditationCriterion.findMany({
  where:{institutionId,frameworkId},
  include:{_count:{select:{evidence:true,actionReports:true,indicators:true}}},
  orderBy:[{code:"asc"},{title:"asc"}],
 });
}
export async function createCriterion(institutionId:string,actor:AuthenticatedUser,frameworkId:string,input:{code:string;title:string;description?:string;weightPercent:number},meta:Meta){
 const framework=await frameworkOrThrow(institutionId,frameworkId);
 if(framework.status==="ARCHIVED")throw new AppError("Cannot add criteria to an archived framework",409);
 if(!Number.isFinite(input.weightPercent)||input.weightPercent<0||input.weightPercent>100)throw new AppError("Criterion weight must be between 0 and 100",422);
 try{
  const row=await prisma.accreditationCriterion.create({data:{institutionId,frameworkId,code:input.code.toUpperCase(),title:input.title.trim(),description:input.description?.trim()||null,weightPercent:new Prisma.Decimal(input.weightPercent.toFixed(2))}});
  await recordAuditLog({institutionId,userId:actor.id,action:"accreditation.criterion.created",entityType:"AccreditationCriterion",entityId:row.id,metadata:{frameworkId,code:row.code},...meta});
  return row;
 }catch(error){if(error instanceof Prisma.PrismaClientKnownRequestError&&error.code==="P2002")throw new AppError("Criterion code already exists in this framework",409);throw error;}
}
export async function listEvidence(institutionId:string,criterionId:string,pagination:PaginationParams){
 await criterionOrThrow(institutionId,criterionId);
 const where={institutionId,criterionId};
 const [items,total]=await Promise.all([
  prisma.accreditationEvidence.findMany({where,include:{fileAsset:{select:{id:true,originalName:true,mimeType:true,size:true}},collectedBy:{select:{firstName:true,lastName:true}},verifiedBy:{select:{firstName:true,lastName:true}}},orderBy:[{title:"asc"},{version:"desc"}],skip:pagination.skip,take:pagination.take}),
  prisma.accreditationEvidence.count({where}),
 ]);
 return {items,total};
}
export async function createEvidence(institutionId:string,actor:AuthenticatedUser,criterionId:string,input:{
 title:string;evidenceType:string;academicYear?:string;description?:string;fileAssetId?:string;externalReference?:string;validFrom?:string;validTo?:string;checksum?:string;
},meta:Meta){
 await criterionOrThrow(institutionId,criterionId);
 if(!input.fileAssetId&&!input.externalReference)throw new AppError("Attach a private evidence file or provide an external reference",422);
 if(input.validFrom)assertDateRange(input.validFrom,input.validTo);
 if(input.fileAssetId){
  const file=await prisma.fileAsset.findFirst({where:{id:input.fileAssetId,institutionId,module:"accreditation",referenceId:criterionId,ownerId:actor.id,visibility:"private"},select:{id:true}});
  if(!file)throw new AppError("Evidence file must be privately uploaded by you for this institution and criterion",404);
 }
 const latest=await prisma.accreditationEvidence.findFirst({where:{institutionId,criterionId,title:input.title.trim()},orderBy:{version:"desc"},select:{version:true}});
 const row=await prisma.accreditationEvidence.create({
  data:{institutionId,criterionId,title:input.title.trim(),evidenceType:input.evidenceType,academicYear:input.academicYear?.trim()||null,description:input.description?.trim()||null,fileAssetId:input.fileAssetId,externalReference:input.externalReference?.trim()||null,version:(latest?.version??0)+1,collectedById:actor.id,checksum:input.checksum?.trim()||null,validFrom:input.validFrom?dateOnly(input.validFrom):null,validTo:input.validTo?dateOnly(input.validTo):null,status:"DRAFT"},
 });
 await recordAuditLog({institutionId,userId:actor.id,action:"accreditation.evidence.created",entityType:"AccreditationEvidence",entityId:row.id,metadata:{criterionId,version:row.version,evidenceType:row.evidenceType},...meta});
 return row;
}
export async function changeEvidenceStatus(institutionId:string,actor:AuthenticatedUser,id:string,input:{status:"SUBMITTED"|"VERIFIED"|"REJECTED"|"ARCHIVED";verificationNote?:string},meta:Meta){
 const existing=await prisma.accreditationEvidence.findFirst({where:{id,institutionId},select:{id:true,status:true,criterionId:true,version:true,collectedById:true}});
 if(!existing)throw new AppError("Accreditation evidence not found",404);
 const allowed:Record<string,string[]>={DRAFT:["SUBMITTED","ARCHIVED"],SUBMITTED:["VERIFIED","REJECTED"],REJECTED:["SUBMITTED","ARCHIVED"],VERIFIED:["ARCHIVED"],ARCHIVED:[]};
 if(!allowed[existing.status]?.includes(input.status))throw new AppError("Invalid evidence status transition",409);
 if(input.status==="REJECTED"&&!input.verificationNote?.trim())throw new AppError("A rejection reason is required",422);
 if(input.status==="VERIFIED"&&existing.collectedById===actor.id)throw new AppError("Evidence must be verified by a different authorized reviewer",403);
 const updated=await prisma.accreditationEvidence.update({where:{id},data:{status:input.status,verifiedById:["VERIFIED","REJECTED"].includes(input.status)?actor.id:undefined,verifiedAt:["VERIFIED","REJECTED"].includes(input.status)?new Date():undefined,verificationNote:input.verificationNote?.trim()||null}});
 await recordAuditLog({institutionId,userId:actor.id,action:"accreditation.evidence.status",entityType:"AccreditationEvidence",entityId:id,metadata:{criterionId:existing.criterionId,version:existing.version,from:existing.status,to:input.status},...meta});
 return updated;
}
export async function listActionReports(institutionId:string,pagination:PaginationParams,filters:{status?:string;criterionId?:string}){
 const where={institutionId,...(filters.status?{status:filters.status}:{}),...(filters.criterionId?{criterionId:filters.criterionId}:{})};
 const [items,total]=await Promise.all([
  prisma.accreditationActionTakenReport.findMany({where,include:{criterion:{select:{code:true,title:true}},owner:{select:{firstName:true,lastName:true}}},orderBy:[{dueDate:"asc"},{createdAt:"desc"}],skip:pagination.skip,take:pagination.take}),
  prisma.accreditationActionTakenReport.count({where}),
 ]);
 return {items,total};
}
export async function createActionReport(institutionId:string,actor:AuthenticatedUser,criterionId:string,input:{title:string;actionRequired:string;department?:string;ownerId?:string;dueDate?:string},meta:Meta){
 await criterionOrThrow(institutionId,criterionId);
 if(input.ownerId&&!await prisma.user.findFirst({where:{id:input.ownerId,institutionId,isActive:true,deletedAt:null},select:{id:true}}))throw new AppError("Action owner must be an active user in this institution",422);
 if(input.dueDate&&!dateRegex.test(input.dueDate))throw new AppError("Due date must be a valid date",422);
 const row=await prisma.accreditationActionTakenReport.create({data:{institutionId,criterionId,title:input.title.trim(),actionRequired:input.actionRequired.trim(),department:input.department?.trim()||null,ownerId:input.ownerId,dueDate:input.dueDate?dateOnly(input.dueDate):null,createdById:actor.id}});
 await recordAuditLog({institutionId,userId:actor.id,action:"accreditation.atr.created",entityType:"AccreditationActionTakenReport",entityId:row.id,metadata:{criterionId},...meta});
 return row;
}
export async function updateActionReport(institutionId:string,actor:AuthenticatedUser,id:string,input:{status:"IN_PROGRESS"|"COMPLETED"|"OVERDUE";completionNote?:string},meta:Meta){
 const existing=await prisma.accreditationActionTakenReport.findFirst({where:{id,institutionId},select:{id:true,status:true}});
 if(!existing)throw new AppError("Action Taken Report not found",404);
 if(existing.status==="COMPLETED")throw new AppError("Completed action reports cannot be changed",409);
 if(input.status==="COMPLETED"&&!input.completionNote?.trim())throw new AppError("A completion note is required",422);
 const row=await prisma.accreditationActionTakenReport.update({where:{id},data:{status:input.status,completedAt:input.status==="COMPLETED"?new Date():null,completionNote:input.completionNote?.trim()||null}});
 await recordAuditLog({institutionId,userId:actor.id,action:"accreditation.atr.status",entityType:"AccreditationActionTakenReport",entityId:id,metadata:{from:existing.status,to:input.status},...meta});
 return row;
}
export async function listDeadlines(institutionId:string,pagination:PaginationParams){
 const where={institutionId};
 const [items,total]=await Promise.all([
  prisma.accreditationDeadline.findMany({where,include:{framework:{select:{name:true,frameworkType:true}},assignedTo:{select:{firstName:true,lastName:true}}},orderBy:[{dueDate:"asc"},{title:"asc"}],skip:pagination.skip,take:pagination.take}),
  prisma.accreditationDeadline.count({where}),
 ]);
 return {items,total};
}
export async function createDeadline(institutionId:string,actor:AuthenticatedUser,input:{frameworkId?:string;title:string;description?:string;dueDate:string;assignedToId?:string},meta:Meta){
 if(!dateRegex.test(input.dueDate))throw new AppError("Deadline must be a valid date",422);
 if(input.frameworkId)await frameworkOrThrow(institutionId,input.frameworkId);
 if(input.assignedToId&&!await prisma.user.findFirst({where:{id:input.assignedToId,institutionId,isActive:true,deletedAt:null},select:{id:true}}))throw new AppError("Deadline assignee must be an active user in this institution",422);
 const row=await prisma.accreditationDeadline.create({data:{institutionId,frameworkId:input.frameworkId,title:input.title.trim(),description:input.description?.trim()||null,dueDate:dateOnly(input.dueDate),assignedToId:input.assignedToId,createdById:actor.id}});
 await recordAuditLog({institutionId,userId:actor.id,action:"accreditation.deadline.created",entityType:"AccreditationDeadline",entityId:row.id,metadata:{frameworkId:input.frameworkId,dueDate:input.dueDate},...meta});
 return row;
}
export async function updateDeadline(institutionId:string,actor:AuthenticatedUser,id:string,status:"COMPLETED"|"CANCELLED",meta:Meta){
 const existing=await prisma.accreditationDeadline.findFirst({where:{id,institutionId},select:{id:true,status:true}});
 if(!existing)throw new AppError("Accreditation deadline not found",404);
 if(existing.status!=="OPEN")throw new AppError("Only open deadlines can be completed or cancelled",409);
 const row=await prisma.accreditationDeadline.update({where:{id},data:{status,completedAt:status==="COMPLETED"?new Date():null}});
 await recordAuditLog({institutionId,userId:actor.id,action:"accreditation.deadline.status",entityType:"AccreditationDeadline",entityId:id,metadata:{from:existing.status,to:status},...meta});
 return row;
}
export async function listIndicators(institutionId:string,pagination:PaginationParams,filters:{criterionId?:string;departmentId?:string}){
 const where={institutionId,...(filters.criterionId?{criterionId:filters.criterionId}:{}),...(filters.departmentId?{departmentId:filters.departmentId}:{})};
 const [items,total]=await Promise.all([
  prisma.institutionQualityIndicator.findMany({where,include:{criterion:{select:{code:true,title:true}},department:{select:{name:true,code:true}}},orderBy:[{periodStart:"desc"},{code:"asc"}],skip:pagination.skip,take:pagination.take}),
  prisma.institutionQualityIndicator.count({where}),
 ]);
 return {items,total};
}
export async function createIndicator(institutionId:string,actor:AuthenticatedUser,input:{criterionId?:string;departmentId?:string;code:string;label:string;periodStart:string;periodEnd:string;numericValue:number;unit:string;sourceReference?:string},meta:Meta){
 assertDateRange(input.periodStart,input.periodEnd);
 if(input.criterionId)await criterionOrThrow(institutionId,input.criterionId);
 if(input.departmentId&&!await prisma.department.findFirst({where:{id:input.departmentId,institutionId},select:{id:true}}))throw new AppError("Department not found in this institution",404);
 if(!Number.isFinite(input.numericValue))throw new AppError("Indicator value must be numeric",422);
 const row=await prisma.institutionQualityIndicator.create({data:{institutionId,criterionId:input.criterionId,departmentId:input.departmentId,code:input.code.toUpperCase(),label:input.label.trim(),periodStart:dateOnly(input.periodStart),periodEnd:dateOnly(input.periodEnd),numericValue:new Prisma.Decimal(input.numericValue),unit:input.unit.trim(),sourceReference:input.sourceReference?.trim()||null,recordedById:actor.id}});
 await recordAuditLog({institutionId,userId:actor.id,action:"accreditation.indicator.created",entityType:"InstitutionQualityIndicator",entityId:row.id,metadata:{code:row.code,criterionId:input.criterionId,departmentId:input.departmentId,value:input.numericValue},...meta});
 return row;
}
export async function verifyIndicator(institutionId:string,actor:AuthenticatedUser,id:string,status:"VERIFIED"|"REJECTED",meta:Meta){
 const existing=await prisma.institutionQualityIndicator.findFirst({where:{id,institutionId},select:{id:true,verificationStatus:true,recordedById:true}});
 if(!existing)throw new AppError("Quality indicator not found",404);
 if(existing.recordedById===actor.id)throw new AppError("Indicators must be reviewed by a different authorized user",403);
 const row=await prisma.institutionQualityIndicator.update({where:{id},data:{verificationStatus:status}});
 await recordAuditLog({institutionId,userId:actor.id,action:"accreditation.indicator.verified",entityType:"InstitutionQualityIndicator",entityId:id,metadata:{from:existing.verificationStatus,to:status},...meta});
 return row;
}
export async function listSubmissions(institutionId:string,pagination:PaginationParams){
 const where={institutionId};
 const [items,total]=await Promise.all([
  prisma.accreditationSubmission.findMany({where,include:{framework:{select:{name:true,frameworkType:true}},createdBy:{select:{firstName:true,lastName:true}}},orderBy:{createdAt:"desc"},skip:pagination.skip,take:pagination.take}),
  prisma.accreditationSubmission.count({where}),
 ]);
 return {items,total};
}
export async function createSubmission(institutionId:string,actor:AuthenticatedUser,input:{frameworkId?:string;reportType:string;reportingPeriod:string;title:string},meta:Meta){
 if(input.frameworkId)await frameworkOrThrow(institutionId,input.frameworkId);
 const row=await prisma.accreditationSubmission.create({data:{institutionId,frameworkId:input.frameworkId,reportType:input.reportType,reportingPeriod:input.reportingPeriod.trim(),title:input.title.trim(),createdById:actor.id}});
 await recordAuditLog({institutionId,userId:actor.id,action:"accreditation.submission.created",entityType:"AccreditationSubmission",entityId:row.id,metadata:{reportType:row.reportType,period:row.reportingPeriod},...meta});
 return row;
}
export async function updateSubmission(institutionId:string,actor:AuthenticatedUser,id:string,input:{status:"IN_REVIEW"|"READY"|"SUBMITTED"|"ACCEPTED"|"RETURNED";validationSummary?:string;submissionReference?:string},meta:Meta){
 const existing=await prisma.accreditationSubmission.findFirst({where:{id,institutionId},select:{id:true,status:true}});
 if(!existing)throw new AppError("Accreditation submission not found",404);
 const allowed:Record<string,string[]>={DRAFT:["IN_REVIEW"],IN_REVIEW:["READY","RETURNED"],READY:["SUBMITTED","RETURNED"],SUBMITTED:["ACCEPTED","RETURNED"],RETURNED:["IN_REVIEW"],ACCEPTED:[]};
 if(!allowed[existing.status]?.includes(input.status))throw new AppError("Invalid accreditation submission transition",409);
 if(input.status==="SUBMITTED"&&!input.submissionReference?.trim())throw new AppError("Submission reference is required when marking a report submitted",422);
 const row=await prisma.accreditationSubmission.update({where:{id},data:{status:input.status,validationSummary:input.validationSummary?.trim()||null,submissionReference:input.submissionReference?.trim()||undefined,submittedAt:input.status==="SUBMITTED"?new Date():undefined}});
 await recordAuditLog({institutionId,userId:actor.id,action:"accreditation.submission.status",entityType:"AccreditationSubmission",entityId:id,metadata:{from:existing.status,to:input.status,submissionReference:input.submissionReference},...meta});
 return row;
}
export async function buildSubmissionExport(institutionId:string,id:string){
 const submission=await prisma.accreditationSubmission.findFirst({
  where:{id,institutionId},
  include:{framework:{select:{id:true,code:true,name:true,frameworkType:true,version:true,cycleStart:true,cycleEnd:true}}},
 });
 if(!submission)throw new AppError("Accreditation submission not found",404);
 const criterionWhere={institutionId,...(submission.frameworkId?{frameworkId:submission.frameworkId}:{})};
 const [criteria,indicators,deadlines]=await Promise.all([
  prisma.accreditationCriterion.findMany({
   where:criterionWhere,
   include:{
    evidence:{select:{
     id:true,title:true,evidenceType:true,academicYear:true,description:true,version:true,status:true,
     externalReference:true,checksum:true,validFrom:true,validTo:true,createdAt:true,
     fileAsset:{select:{originalName:true,mimeType:true,size:true}},
    }},
    actionReports:{select:{id:true,title:true,actionRequired:true,department:true,status:true,dueDate:true,completedAt:true,completionNote:true}},
   },
   orderBy:[{code:"asc"},{title:"asc"}],
  }),
  prisma.institutionQualityIndicator.findMany({
   where:{institutionId,...(submission.frameworkId?{criterion:{frameworkId:submission.frameworkId}}:{})},
   select:{
    id:true,criterionId:true,departmentId:true,code:true,label:true,periodStart:true,periodEnd:true,
    numericValue:true,unit:true,sourceReference:true,verificationStatus:true,recordedAt:true,
   },
   orderBy:[{code:"asc"},{periodStart:"asc"}],
  }),
  prisma.accreditationDeadline.findMany({
   where:{institutionId,...(submission.frameworkId?{frameworkId:submission.frameworkId}:{})},
   select:{id:true,title:true,description:true,dueDate:true,status:true,completedAt:true,assignedToId:true},
   orderBy:[{dueDate:"asc"},{title:"asc"}],
  }),
 ]);
 const evidence=criteria.flatMap(item=>item.evidence);
 const actions=criteria.flatMap(item=>item.actionReports);
 return {
  generatedAt:new Date().toISOString(),
  submission:{
   id:submission.id,reportType:submission.reportType,reportingPeriod:submission.reportingPeriod,
   title:submission.title,status:submission.status,submissionReference:submission.submissionReference,
   submittedAt:submission.submittedAt,
  },
  institutionId,
  framework:submission.framework,
  summary:{
   criterionCount:criteria.length,evidenceCount:evidence.length,
   verifiedEvidenceCount:evidence.filter(item=>item.status==="VERIFIED").length,
   actionItemCount:actions.length,completedActionCount:actions.filter(item=>item.status==="COMPLETED").length,
   indicatorCount:indicators.length,verifiedIndicatorCount:indicators.filter(item=>item.verificationStatus==="VERIFIED").length,
   deadlineCount:deadlines.length,completedDeadlineCount:deadlines.filter(item=>item.status==="COMPLETED").length,
  },
  criteria,
  indicators,
  deadlines,
 };
}


export async function buildSubmissionWorkbook(institutionId: string, id: string) {
 const report = await buildSubmissionExport(institutionId, id);
 const workbook = XLSX.utils.book_new();
 const addSheet = (name: string, rows: unknown[][]) => {
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  const range = XLSX.utils.decode_range(sheet["!ref"] ?? "A1:A1");
  sheet["!cols"] = Array.from({ length: range.e.c + 1 }, (_, column) => {
   let width = 12;
   for (let row = range.s.r; row <= range.e.r; row++) {
    const value = sheet[XLSX.utils.encode_cell({ r: row, c: column })];
    if (value?.v !== undefined) width = Math.max(width, Math.min(48, String(value.v).length + 2));
   }
   return { wch: width };
  });
  XLSX.utils.book_append_sheet(workbook, sheet, name);
 };
 const cover = [
  ["ACADLYX ACCREDITATION SUBMISSION PREPARATION WORKBOOK"],
  ["Workbook generated at", report.generatedAt],
  ["Report title", report.submission.title],
  ["Report type", report.submission.reportType],
  ["Reporting period", report.submission.reportingPeriod],
  ["Workflow status", report.submission.status],
  ["Framework", report.framework?.name ?? "Not selected"],
  ["Framework code", report.framework?.code ?? ""],
  ["Framework version", report.framework?.version ?? ""],
  ["Institution record ID", institutionId],
  ["Criteria", report.summary.criterionCount],
  ["Evidence records", report.summary.evidenceCount],
  ["Verified evidence", report.summary.verifiedEvidenceCount],
  ["Action taken records", report.summary.actionItemCount],
  ["Completed actions", report.summary.completedActionCount],
  ["Quality indicators", report.summary.indicatorCount],
  ["Verified indicators", report.summary.verifiedIndicatorCount],
  ["Deadlines", report.summary.deadlineCount],
  ["Completed deadlines", report.summary.completedDeadlineCount],
 ];
 addSheet("Cover", cover);
 addSheet("Instructions", [
  ["IMPORTANT — PREPARATION WORKBOOK, NOT AN OFFICIAL PORTAL TEMPLATE"],
  ["Use this workbook to review ACADLYX-held accreditation evidence, action-taken reports, indicators and deadlines."],
  ["The receiving authority's active format and reporting rules must be checked for the exact cycle before submission."],
  ["Do not treat workbook columns as an approved NAAC/NBA/AQAR upload schema unless separately mapped and signed off."],
  ["Verify that evidence is current, private, approved and attributable to the correct criterion before external filing."],
  ["Submission reference and acknowledgment must be recorded only after the institution actually files through the official channel."],
 ]);
 const criteriaRows: unknown[][] = [["Criterion code","Criterion","Description","Weight percent","Evidence count","Verified evidence","Action report count"]];
 for (const criterion of report.criteria) criteriaRows.push([
  criterion.code, criterion.title, criterion.description ?? "", criterion.weightPercent?.toString?.() ?? criterion.weightPercent ?? "",
  criterion.evidence.length, criterion.evidence.filter((item: any) => item.status === "VERIFIED").length, criterion.actionReports.length,
 ]);
 addSheet("Criteria", criteriaRows);
 const evidenceRows: unknown[][] = [["Criterion code","Criterion","Evidence title","Evidence type","Academic year","Version","Status","Description","File name","MIME type","File size bytes","External reference","Checksum","Valid from","Valid to","Created at"]];
 for (const criterion of report.criteria) for (const item of criterion.evidence) evidenceRows.push([
  criterion.code, criterion.title, item.title, item.evidenceType, item.academicYear ?? "", item.version,
  item.status, item.description ?? "", item.fileAsset?.originalName ?? "", item.fileAsset?.mimeType ?? "",
  item.fileAsset?.size ?? "", item.externalReference ?? "", item.checksum ?? "",
  item.validFrom ?? "", item.validTo ?? "", item.createdAt ?? "",
 ]);
 addSheet("Evidence", evidenceRows);
 const actionRows: unknown[][] = [["Criterion code","Criterion","Report title","Action required","Department","Status","Due date","Completed at","Completion note"]];
 for (const criterion of report.criteria) for (const item of criterion.actionReports) actionRows.push([
  criterion.code, criterion.title, item.title, item.actionRequired, item.department ?? "", item.status,
  item.dueDate ?? "", item.completedAt ?? "", item.completionNote ?? "",
 ]);
 addSheet("Action Taken", actionRows);
 addSheet("Indicators", [
  ["Code","Indicator","Period start","Period end","Value","Unit","Verification status","Criterion ID","Department ID","Source reference"],
  ...report.indicators.map((item: any) => [
   item.code, item.label, item.periodStart, item.periodEnd, item.numericValue?.toString?.() ?? item.numericValue,
   item.unit, item.verificationStatus, item.criterionId ?? "", item.departmentId ?? "", item.sourceReference ?? "",
  ]),
 ]);
 addSheet("Deadlines", [
  ["Deadline","Description","Due date","Status","Completed at","Assignee user ID"],
  ...report.deadlines.map((item: any) => [item.title, item.description ?? "", item.dueDate, item.status, item.completedAt ?? "", item.assignedToId ?? ""]),
 ]);
 const output = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" }) as Buffer;
 return {
  filename: "accreditation-preparation-" + report.submission.reportingPeriod.replace(/[^A-Za-z0-9_-]/g, "-") + ".xlsx",
  buffer: output,
 };
}

export async function accreditationDashboard(institutionId:string){
 const frameworks=await prisma.accreditationFramework.findMany({where:{institutionId},include:{criteria:{select:{id:true,code:true,title:true,weightPercent:true}}},orderBy:{frameworkType:"asc"}});
 const data=[];
 for(const framework of frameworks){
  const criterionStats=[];
  let verifiedCriteria=0,totalEvidence=0,verifiedEvidence=0;
  for(const criterion of framework.criteria){
   const [evidenceCount,verifiedCount]=await Promise.all([
    prisma.accreditationEvidence.count({where:{institutionId,criterionId:criterion.id,status:{not:"ARCHIVED"}}}),
    prisma.accreditationEvidence.count({where:{institutionId,criterionId:criterion.id,status:"VERIFIED"}}),
   ]);
   if(verifiedCount>0)verifiedCriteria++;
   totalEvidence+=evidenceCount;verifiedEvidence+=verifiedCount;
   criterionStats.push({id:criterion.id,code:criterion.code,title:criterion.title,weightPercent:criterion.weightPercent.toString(),evidenceCount,verifiedEvidenceCount:verifiedCount,hasVerifiedEvidence:verifiedCount>0});
  }
  data.push({id:framework.id,code:framework.code,name:framework.name,frameworkType:framework.frameworkType,status:framework.status,criteriaCount:framework.criteria.length,criteriaWithVerifiedEvidence:verifiedCriteria,evidenceCount:totalEvidence,verifiedEvidenceCount:verifiedEvidence,criteria:criterionStats});
 }
 return data;
}
