import {Prisma} from "@prisma/client";
import * as XLSX from "xlsx";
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

export async function attachRegulatoryFile(
 institutionId: string, actor: AuthenticatedUser, reportId: string,
 input: { fileAssetId: string; title: string }, meta: Meta,
) {
 const report = await prisma.regulatoryReport.findFirst({
  where: { id: reportId, institutionId },
  select: { id: true, status: true },
 });
 if (!report) throw new AppError("Regulatory report not found",404);
 if (!["DRAFT","VALIDATION_PENDING","RETURNED"].includes(report.status)) {
  throw new AppError("Supporting documents can only be changed before readiness or external submission",409);
 }
 const file = await prisma.fileAsset.findFirst({
  where: {
   id: input.fileAssetId, institutionId, ownerId: actor.id,
   module: "regulatory", referenceId: reportId, visibility: "private",
  },
  select: { id: true },
 });
 if (!file) throw new AppError("Upload a private regulatory file for this report before attaching it",404);
 const row = await prisma.regulatoryReportAttachment.create({
  data: { institutionId, reportId, fileAssetId: input.fileAssetId, title: input.title.trim(), uploadedById: actor.id },
  include: {
   fileAsset: { select: { id: true, originalName: true, mimeType: true, size: true, createdAt: true } },
   uploadedBy: { select: { firstName: true, lastName: true } },
  },
 });
 await recordAuditLog({
  institutionId, userId: actor.id, action: "regulatory.report.attachment.added",
  entityType: "RegulatoryReportAttachment", entityId: row.id,
  metadata: { reportId, fileAssetId: input.fileAssetId, title: input.title }, ...meta,
 });
 return row;
}

export async function listRegulatoryAttachments(institutionId: string, reportId: string) {
 const report = await prisma.regulatoryReport.findFirst({ where: { id: reportId, institutionId }, select: { id: true } });
 if (!report) throw new AppError("Regulatory report not found",404);
 return prisma.regulatoryReportAttachment.findMany({
  where: { institutionId, reportId },
  include: {
   fileAsset: { select: { id: true, originalName: true, mimeType: true, size: true, createdAt: true } },
   uploadedBy: { select: { firstName: true, lastName: true } },
  },
  orderBy: { createdAt: "desc" },
 });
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
   sourceSnapshot: existing.sourceSnapshot === null ? Prisma.JsonNull : (existing.sourceSnapshot as Prisma.InputJsonValue),createdById:actor.id,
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

export async function buildRegulatoryReportWorkbook(institutionId: string, id: string) {
 const report = await prisma.regulatoryReport.findFirst({
  where: { id, institutionId },
  select: {
   id: true, reportType: true, reportingPeriod: true, title: true, version: true, status: true,
   templateReference: true, mappingConfirmed: true, payload: true, sourceSnapshot: true,
   validationIssues: true, createdAt: true, validatedAt: true, submittedAt: true, submissionReference: true,
  },
 });
 if (!report) throw new AppError("Regulatory report not found", 404);
 const [institution, students, enrollments, employees, departments, programs, courses, offers] = await Promise.all([
  prisma.institution.findFirst({ where: { id: institutionId }, select: { name: true, slug: true, adminOfficeEmail: true } }),
  prisma.studentProfile.findMany({ where: { institutionId }, select: { status: true, gender: true, nationality: true } }),
  prisma.studentEnrollment.findMany({
   where: { institutionId },
   select: { status: true, program: { select: { code: true, name: true, level: true } }, academicYear: { select: { name: true } } },
  }),
  prisma.employeeProfile.findMany({
   where: { institutionId },
   select: { designation: true, employmentType: true, status: true, qualification: true, department: { select: { name: true, code: true } } },
  }),
  prisma.department.findMany({ where: { institutionId }, select: { code: true, name: true, isActive: true }, orderBy: { name: "asc" } }),
  prisma.program.findMany({
   where: { institutionId }, select: { code: true, name: true, level: true, durationYears: true, isActive: true, department: { select: { code: true, name: true } } },
   orderBy: { name: "asc" },
  }),
  prisma.course.findMany({
   where: { institutionId }, select: { code: true, name: true, credits: true, isActive: true, department: { select: { code: true, name: true } } },
   orderBy: { name: "asc" },
  }),
  prisma.placementOffer.findMany({
   where: { institutionId }, select: { status: true, joiningStatus: true, currency: true, totalCtc: true, fixedCtc: true, offerDate: true },
  }),
 ]);
 const countBy = (values: string[]) => {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value || "Not recorded", (counts.get(value || "Not recorded") ?? 0) + 1);
  return Array.from(counts.entries()).sort((a,b) => a[0].localeCompare(b[0]));
 };
 const studentGender = countBy(students.map(item => item.gender ?? "Not recorded"));
 const studentStatus = countBy(students.map(item => item.status));
 const studentNationality = countBy(students.map(item => item.nationality ?? "Not recorded"));
 const employeeStatus = countBy(employees.map(item => item.status));
 const employeeType = countBy(employees.map(item => item.employmentType));
 const employeeDesignation = countBy(employees.map(item => item.designation));
 const employeeDepartment = countBy(employees.map(item => item.department?.name ?? "Not recorded"));
 const enrolmentRows = new Map<string, { count: number; active: number }>();
 for (const item of enrollments) {
  const key = [item.academicYear.name, item.program.code, item.program.name, item.program.level, item.status].join(" | ");
  const row = enrolmentRows.get(key) ?? { count: 0, active: 0 };
  row.count += 1;
  if (item.status === "ACTIVE") row.active += 1;
  enrolmentRows.set(key, row);
 }
 const offerStatus = countBy(offers.map(item => item.status));
 const joiningStatus = countBy(offers.map(item => item.joiningStatus));
 const missingAishe = [
  ["Institution AISHE code", "Not stored in the institution profile; required from the AISHE nodal officer"],
  ["Establishment / recognition details and affiliation", "Not stored as structured, verified reporting fields"],
  ["Official state, district, address, management and college category", "Not represented in the current institution model"],
  ["Student category / social group / disability breakdown", "Not captured in the current student profile"],
  ["Programme-wise detailed enrolment and examination outcomes", "Only programme/year/status enrolments are available; examination-result breakdown remains incomplete"],
  ["Teaching and non-teaching staff sanctioned / filled posts, designation, qualification and gender", "Current employee records provide designation, employment type, status and qualification; sanctioned strength and full statutory staff breakdown are absent"],
  ["Income, expenditure, grants, endowment and audited financial statements", "Not mapped from an audited ledger into the current AISHE DCF fields"],
  ["Building, classrooms, laboratories, library, ICT, hostels and accessibility infrastructure", "No verified DCF infrastructure inventory is mapped"],
  ["Scholarships, fellowships, loans and beneficiary category breakdown", "No AISHE-ready scholarship schedule is mapped"],
  ["Accreditation grade / validity and recognition details", "Accreditation records exist but require framework-specific data verification and mapping"],
 ];
 const missingNirf = [
  ["TLR — Faculty strength, faculty PhD/experience, financial resources/utilisation, online education and multiple-entry/exit", "Partially mapped", "Current employee and student records can support baseline counts; qualified faculty and audited finance inputs need additional verified fields"],
  ["RP — Publications, publication quality, citations, patents/IPR and sponsored projects", "Missing", "No complete verified research-output register is mapped to these NIRF metrics"],
  ["GO — University examination outcomes and PhD graduates", "Partially mapped", "Placement offers and joining statuses exist; examination outcomes and PhD graduation data are not fully mapped"],
  ["OI — Regional diversity, women, economically/socially challenged students and disability facilities", "Partially mapped", "Gender and nationality are available for some student records; social categories and accessibility facilities are missing"],
  ["Perception — Academic peers and employers", "Missing", "No verified institutional perception score is stored"],
 ];
 const workbook = XLSX.utils.book_new();
 const addSheet = (name: string, rows: unknown[][]) => {
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  const range = XLSX.utils.decode_range(sheet["!ref"] ?? "A1:A1");
  sheet["!cols"] = Array.from({ length: range.e.c + 1 }, (_, column) => {
   let width = 12;
   for (let row = range.s.r; row <= range.e.r; row++) {
    const cell = sheet[XLSX.utils.encode_cell({ r: row, c: column })];
    if (cell?.v !== undefined) width = Math.max(width, Math.min(54, String(cell.v).length + 2));
   }
   return { wch: width };
  });
  XLSX.utils.book_append_sheet(workbook, sheet, name);
 };
 const payload = asObject(report.payload as Prisma.JsonValue);
 const metrics = asObject((payload.metrics ?? {}) as Prisma.JsonValue);
 addSheet("Cover", [
  ["REGULATORY REPORT DATA PREPARATION WORKBOOK — NOT AN OFFICIAL PORTAL TEMPLATE"],
  ["Institution", institution?.name ?? ""],
  ["Institution slug", institution?.slug ?? ""],
  ["Report type", report.reportType],
  ["Reporting period", report.reportingPeriod],
  ["Report title", report.title],
  ["Version", report.version],
  ["Workflow status", report.status],
  ["Institution-confirmed template reference", report.templateReference ?? "Not confirmed"],
  ["Template mapping confirmed", report.mappingConfirmed ? "Yes" : "No"],
  ["Created at", report.createdAt],
  ["Validated at", report.validatedAt ?? ""],
  ["External submission reference", report.submissionReference ?? ""],
  ["Submitted at", report.submittedAt ?? ""],
  ["Current source snapshot metrics", JSON.stringify(metrics)],
 ]);
 addSheet("Instructions", [
  ["IMPORTANT — THIS IS AN INTERNAL DATA PREPARATION WORKBOOK"],
  ["This workbook does not reproduce the official AISHE DCF or NIRF Data Capture System (DCS) upload format."],
  ["Map and reconcile each field against the official template and live portal for the selected reporting cycle."],
  ["The template reference above is an institution-entered acknowledgement and is not an endorsement by AISHE, NIRF or the Ministry of Education."],
  ["Missing data is intentionally marked; do not estimate or populate statutory values from incomplete sources."],
  ["Only a nodal officer with portal access can complete and submit the official government return."],
  ["Institution contact email", institution?.adminOfficeEmail ?? "Not recorded"],
 ]);
 addSheet("AISHE DCF II Mapping", [
  ["Field / schedule", "ACADLYX source status", "Available value / note"],
  ["Institution name", "Available", institution?.name ?? ""],
  ["Institution code / AISHE code", "Missing", "Requires verified AISHE code"],
  ["Total student profiles", "Available", students.length],
  ["Student gender breakdown", "Partial", JSON.stringify(studentGender)],
  ["Student nationality breakdown", "Partial", JSON.stringify(studentNationality)],
  ["Student status breakdown", "Available", JSON.stringify(studentStatus)],
  ["Programme/year/status enrolment", "Partial", enrollments.length + " enrolment rows"],
  ["Total employee records", "Available", employees.length],
  ["Employee type breakdown", "Partial", JSON.stringify(employeeType)],
  ["Employee designation breakdown", "Partial", JSON.stringify(employeeDesignation)],
  ["Employee department breakdown", "Partial", JSON.stringify(employeeDepartment)],
  ["Department / programme / course lists", "Available", departments.length + " departments; " + programs.length + " programmes; " + courses.length + " courses"],
  ["Placement offer statuses", "Partial", JSON.stringify(offerStatus)],
  ["Joining verification statuses", "Partial", JSON.stringify(joiningStatus)],
  ["Finance / infrastructure / scholarship / social group schedules", "Missing", "See Missing AISHE Inputs sheet"],
 ]);
 addSheet("Student Demographics", [
  ["Breakdown", "Category", "Count"],
  ...studentGender.map(([category,count]) => ["Gender",category,count]),
  ...studentNationality.map(([category,count]) => ["Nationality",category,count]),
  ...studentStatus.map(([category,count]) => ["Profile status",category,count]),
 ]);
 addSheet("Enrolment", [
  ["Academic year","Programme code","Programme","Level","Enrollment status","Total records","Active records"],
  ...Array.from(enrolmentRows.entries()).map(([key,value]) => [...key.split(" | "),value.count,value.active]),
 ]);
 addSheet("Employees", [
  ["Breakdown","Category","Count"],
  ...employeeType.map(([category,count])=>["Employment type",category,count]),
  ...employeeStatus.map(([category,count])=>["Employee status",category,count]),
  ...employeeDesignation.map(([category,count])=>["Designation",category,count]),
  ...employeeDepartment.map(([category,count])=>["Department",category,count]),
 ]);
 addSheet("Departments", [["Code","Department","Active"], ...departments.map(item=>[item.code,item.name,item.isActive ? "Yes" : "No"])]);
 addSheet("Programmes", [["Code","Programme","Level","Duration years","Department code","Department","Active"], ...programs.map(item=>[item.code,item.name,item.level,item.durationYears,item.department.code,item.department.name,item.isActive ? "Yes" : "No"])]);
 addSheet("Courses", [["Code","Course","Credits","Department code","Department","Active"], ...courses.map(item=>[item.code,item.name,item.credits,item.department.code,item.department.name,item.isActive ? "Yes" : "No"])]);
 addSheet("Placement Outcomes", [
  ["Breakdown","Category","Count"],
  ...offerStatus.map(([category,count])=>["Offer status",category,count]),
  ...joiningStatus.map(([category,count])=>["Joining status",category,count]),
  ["Offer rows","All recorded offers",offers.length],
  ["CTC currency","Distinct values",Array.from(new Set(offers.map(item=>item.currency))).join(", ")],
 ]);
 addSheet("NIRF Metric Map", [
  ["NIRF parameter","Coverage","Data readiness note"],
  ...missingNirf,
 ]);
 addSheet("Missing AISHE Inputs", [["Required DCF field / schedule","Current gap"], ...missingAishe]);
 addSheet("Official References", [
  ["Authority","Official source","Use"],
  ["AISHE","https://aishe.gov.in/web-dcf/","Blank DCF-I/II/III forms and instruction manuals; select the institution-type and reporting-year form"],
  ["NIRF","https://www.nirfindia.org/Home/Parameter","Current published overall parameters; discipline-specific parameters may differ"],
 ]);
 addSheet("Validation Issues", [
  ["Validation item"],
  ...((Array.isArray(report.validationIssues) ? report.validationIssues : []).map((item) => [String(item)])),
  ...(!report.mappingConfirmed ? [["Institution template mapping is not confirmed"]] : []),
 ]);
 const buffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" }) as Buffer;
 const safePeriod = report.reportingPeriod.replace(/[^A-Za-z0-9_-]/g, "-");
 return { filename: report.reportType.toLowerCase() + "-preparation-" + safePeriod + "-v" + report.version + ".xlsx", buffer };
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
