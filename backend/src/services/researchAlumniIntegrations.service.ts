import { createHash, randomBytes } from "crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma";
import { AppError } from "../middleware/errorHandler";
import { AuthenticatedUser } from "../types/auth";
import { recordAuditLog } from "./audit.service";

type Meta={ipAddress?:string;userAgent?:string};
const dateOnly=(v:string)=>{const d=new Date(v+"T00:00:00.000Z");if(!/^\d{4}-\d{2}-\d{2}$/.test(v)||Number.isNaN(d.getTime())||d.toISOString().slice(0,10)!==v)throw new AppError("Use a valid YYYY-MM-DD date",422);return d;};

export async function createResearchProject(institutionId:string,actor:AuthenticatedUser,input:{
 projectCode:string;title:string;description?:string;principalInvestigatorId:string;fundingAgency?:string;grantReference?:string;
 approvedBudget:string;startDate?:string;endDate?:string;
},meta:Meta){
 const investigator=await prisma.employeeProfile.findFirst({where:{institutionId,userId:input.principalInvestigatorId,status:"ACTIVE"},select:{id:true}});
 if(!investigator)throw new AppError("Principal investigator must be an active employee of this institution",422);
 const budget=new Prisma.Decimal(input.approvedBudget);
 if(!budget.isFinite()||budget.lt(0))throw new AppError("Research project budget must be nonnegative",422);
 const start=input.startDate?dateOnly(input.startDate):null,end=input.endDate?dateOnly(input.endDate):null;
 if(start&&end&&end<start)throw new AppError("Project end date must follow start date",422);
 const row=await prisma.researchProject.create({data:{
  institutionId,projectCode:input.projectCode.trim().toUpperCase(),title:input.title.trim(),description:input.description?.trim()||null,
  principalInvestigatorId:input.principalInvestigatorId,fundingAgency:input.fundingAgency?.trim()||null,
  grantReference:input.grantReference?.trim()||null,approvedBudget:budget,startDate:start,endDate:end,status:"PROPOSED",createdById:actor.id,
 }});
 await recordAuditLog({institutionId,userId:actor.id,action:"research.project.created",entityType:"ResearchProject",entityId:row.id,metadata:{projectCode:row.projectCode,budget:budget.toString()},...meta});
 return row;
}
export async function listResearchProjects(institutionId:string){
 return prisma.researchProject.findMany({where:{institutionId},include:{outputs:true},orderBy:{createdAt:"desc"},take:500});
}
export async function updateResearchProjectStatus(institutionId:string,actor:AuthenticatedUser,id:string,status:"APPROVED"|"ACTIVE"|"COMPLETED"|"CLOSED",note:string,meta:Meta){
 const row=await prisma.researchProject.findFirst({where:{id,institutionId}});
 if(!row)throw new AppError("Research project not found",404);
 const allowed:Record<string,string[]>={PROPOSED:["APPROVED","CLOSED"],APPROVED:["ACTIVE","CLOSED"],ACTIVE:["COMPLETED","CLOSED"],COMPLETED:[],CLOSED:[]};
 if(!allowed[row.status]?.includes(status))throw new AppError("Invalid research project transition",409);
 if(!note.trim())throw new AppError("A transition note is required",422);
 const changed=await prisma.researchProject.updateMany({where:{id,institutionId,status:row.status,updatedAt:row.updatedAt},data:{status}});
 if(changed.count!==1)throw new AppError("Research project changed concurrently",409);
 await prisma.institutionalOperationEvent.create({data:{institutionId,module:"research",entityType:"ResearchProject",entityId:id,action:"STATUS_CHANGED",fromStatus:row.status,toStatus:status,actorId:actor.id,note}});
 await recordAuditLog({institutionId,userId:actor.id,action:"research.project.status_changed",entityType:"ResearchProject",entityId:id,metadata:{from:row.status,to:status,note},...meta});
 return prisma.researchProject.findFirstOrThrow({where:{id,institutionId}});
}
export async function createResearchOutput(institutionId:string,actor:AuthenticatedUser,input:{
 projectId?:string;outputType:"PUBLICATION"|"PATENT"|"BOOK"|"CONFERENCE"|"SPONSORED_PROJECT"|"OTHER";
 title:string;doi?:string;patentNumber?:string;publisher?:string;publishedAt?:string;evidenceUrl?:string;
},meta:Meta){
 if(input.projectId){const p=await prisma.researchProject.findFirst({where:{id:input.projectId,institutionId},select:{id:true}});if(!p)throw new AppError("Research project not found",404);}
 if(input.evidenceUrl){let u:URL;try{u=new URL(input.evidenceUrl)}catch{throw new AppError("Evidence URL must be a valid URL",422)}if(u.protocol!=="https:")throw new AppError("Research evidence URLs must use HTTPS",422);}
 const row=await prisma.researchOutput.create({data:{
  institutionId,projectId:input.projectId??null,outputType:input.outputType,title:input.title.trim(),
  doi:input.doi?.trim()||null,patentNumber:input.patentNumber?.trim()||null,publisher:input.publisher?.trim()||null,
  publishedAt:input.publishedAt?dateOnly(input.publishedAt):null,evidenceUrl:input.evidenceUrl??null,createdById:actor.id,status:"SUBMITTED",
 }});
 await recordAuditLog({institutionId,userId:actor.id,action:"research.output.created",entityType:"ResearchOutput",entityId:row.id,metadata:{outputType:row.outputType,projectId:row.projectId},...meta});
 return row;
}
export async function listResearchOutputs(institutionId:string,filters:{projectId?:string;outputType?:string}={}){
 return prisma.researchOutput.findMany({where:{institutionId,...(filters.projectId?{projectId:filters.projectId}:{}),...(filters.outputType?{outputType:filters.outputType}:{})},orderBy:{createdAt:"desc"},take:500});
}
export async function reviewResearchOutput(institutionId:string,actor:AuthenticatedUser,id:string,decision:"VERIFIED"|"RETURNED",note:string,meta:Meta){
 const row=await prisma.researchOutput.findFirst({where:{id,institutionId}});
 if(!row)throw new AppError("Research output not found",404);
 if(!["SUBMITTED","RETURNED"].includes(row.status))throw new AppError("Research output cannot be reviewed in this state",409);
 if(!note.trim())throw new AppError("Review note is required",422);
 const changed=await prisma.researchOutput.updateMany({where:{id,institutionId,status:row.status,updatedAt:row.updatedAt},data:{status:decision}});
 if(changed.count!==1)throw new AppError("Research output changed concurrently",409);
 await prisma.institutionalOperationEvent.create({data:{institutionId,module:"research",entityType:"ResearchOutput",entityId:id,action:"REVIEWED",fromStatus:row.status,toStatus:decision,actorId:actor.id,note}});
 await recordAuditLog({institutionId,userId:actor.id,action:"research.output.reviewed",entityType:"ResearchOutput",entityId:id,metadata:{decision,note},...meta});
 return prisma.researchOutput.findFirstOrThrow({where:{id,institutionId}});
}

export async function createInternshipOpportunity(institutionId:string,actor:AuthenticatedUser,input:{
 opportunityCode:string;companyName:string;title:string;description?:string;location?:string;workMode?:"ONSITE"|"REMOTE"|"HYBRID";
 stipend?:string;slots:number;startDate?:string;endDate?:string;
},meta:Meta){
 if(!Number.isInteger(input.slots)||input.slots<1||input.slots>10000)throw new AppError("Internship slots must be from 1 to 10,000",422);
 const stipend=input.stipend?new Prisma.Decimal(input.stipend):null;
 if(stipend&&(!stipend.isFinite()||stipend.lt(0)))throw new AppError("Stipend must be nonnegative",422);
 const start=input.startDate?dateOnly(input.startDate):null,end=input.endDate?dateOnly(input.endDate):null;
 if(start&&end&&end<start)throw new AppError("Internship end date must follow start date",422);
 const row=await prisma.internshipOpportunity.create({data:{
  institutionId,opportunityCode:input.opportunityCode.trim().toUpperCase(),companyName:input.companyName.trim(),
  title:input.title.trim(),description:input.description?.trim()||null,location:input.location?.trim()||null,
  workMode:input.workMode??"ONSITE",stipend,slots:input.slots,startDate:start,endDate:end,status:"DRAFT",createdById:actor.id,
 }});
 await recordAuditLog({institutionId,userId:actor.id,action:"internships.opportunity.created",entityType:"InternshipOpportunity",entityId:row.id,metadata:{code:row.opportunityCode,slots:row.slots},...meta});
 return row;
}
export async function listInternshipOpportunities(institutionId:string,includeDrafts=false){
 return prisma.internshipOpportunity.findMany({where:{institutionId,...(includeDrafts?{}:{status:"PUBLISHED"})},include:{_count:{select:{applications:true}}},orderBy:{createdAt:"desc"},take:300});
}
export async function publishInternshipOpportunity(institutionId:string,actor:AuthenticatedUser,id:string,meta:Meta){
 const row=await prisma.internshipOpportunity.findFirst({where:{id,institutionId}});
 if(!row)throw new AppError("Internship opportunity not found",404);
 if(row.status!=="DRAFT")throw new AppError("Only draft opportunities can be published",409);
 if(row.startDate&&row.endDate&&row.endDate<row.startDate)throw new AppError("Internship dates are invalid",422);
 const changed=await prisma.internshipOpportunity.updateMany({where:{id,institutionId,status:"DRAFT",updatedAt:row.updatedAt},data:{status:"PUBLISHED"}});
 if(changed.count!==1)throw new AppError("Opportunity changed concurrently",409);
 await recordAuditLog({institutionId,userId:actor.id,action:"internships.opportunity.published",entityType:"InternshipOpportunity",entityId:id,metadata:{},...meta});
 return prisma.internshipOpportunity.findFirstOrThrow({where:{id,institutionId}});
}
export async function applyForInternship(institutionId:string,actor:AuthenticatedUser,input:{opportunityId:string;applicationNumber:string;coverNote?:string},meta:Meta){
 const [student,opportunity]=await Promise.all([
  prisma.studentProfile.findFirst({where:{institutionId,userId:actor.id},select:{userId:true}}),
  prisma.internshipOpportunity.findFirst({where:{id:input.opportunityId,institutionId,status:"PUBLISHED"}}),
 ]);
 if(!student)throw new AppError("Only students of this institution can apply",403);
 if(!opportunity)throw new AppError("Published internship opportunity not found",404);
 let row;
 try{
  row=await prisma.$transaction(async tx=>{
   const current=await tx.internshipOpportunity.findFirst({where:{id:input.opportunityId,institutionId,status:"PUBLISHED"}});
   if(!current)throw new AppError("Internship opportunity is no longer published",409);
   const count=await tx.internshipApplication.count({where:{institutionId,opportunityId:current.id}});
   if(count>=current.slots)throw new AppError("Internship opportunity has reached its application slot limit",409);
   return tx.internshipApplication.create({data:{institutionId,opportunityId:current.id,studentId:actor.id,applicationNumber:input.applicationNumber.trim().toUpperCase(),coverNote:input.coverNote?.trim()||null,status:"SUBMITTED"}});
  },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
 }catch(error){
  if(error instanceof Prisma.PrismaClientKnownRequestError&&error.code==="P2002")throw new AppError("You have already applied to this internship or the application number is already used",409);
  if(error instanceof Prisma.PrismaClientKnownRequestError&&error.code==="P2034")throw new AppError("Application capacity changed while submitting; refresh and retry",409);
  throw error;
 }
 await recordAuditLog({institutionId,userId:actor.id,action:"internships.application.submitted",entityType:"InternshipApplication",entityId:row.id,metadata:{opportunityId:opportunity.id},...meta});
 return row;
}
export async function listInternshipApplications(institutionId:string,actor:AuthenticatedUser,filters:{opportunityId?:string;status?:string}={}){
 return prisma.internshipApplication.findMany({where:{institutionId,...(actor.roles.includes("STUDENT")?{studentId:actor.id}:{}),...(filters.opportunityId?{opportunityId:filters.opportunityId}:{}),...(filters.status?{status:filters.status}:{})},include:{opportunity:{select:{companyName:true,title:true}},placement:true},orderBy:{createdAt:"desc"},take:500});
}
export async function reviewInternshipApplication(institutionId:string,actor:AuthenticatedUser,id:string,decision:"ACCEPTED"|"REJECTED"|"WAITLISTED",note:string,meta:Meta){
 const row=await prisma.internshipApplication.findFirst({where:{id,institutionId}});
 if(!row)throw new AppError("Internship application not found",404);
 if(row.status!=="SUBMITTED")throw new AppError("Only submitted internship applications can be reviewed",409);
 if(!note.trim())throw new AppError("Review note is required",422);
 if(row.studentId===actor.id)throw new AppError("Student cannot review their own internship application",403);
 const changed=await prisma.internshipApplication.updateMany({where:{id,institutionId,status:"SUBMITTED",updatedAt:row.updatedAt},data:{status:decision,reviewedById:actor.id,reviewedAt:new Date(),reviewNote:note.trim()}});
 if(changed.count!==1)throw new AppError("Internship application changed concurrently",409);
 await recordAuditLog({institutionId,userId:actor.id,action:"internships.application.reviewed",entityType:"InternshipApplication",entityId:id,metadata:{decision,note},...meta});
 return prisma.internshipApplication.findFirstOrThrow({where:{id,institutionId}});
}
export async function placeIntern(institutionId:string,actor:AuthenticatedUser,id:string,input:{supervisorId?:string;startDate:string;endDate:string},meta:Meta){
 const app=await prisma.internshipApplication.findFirst({where:{id,institutionId,status:"ACCEPTED"}});
 if(!app)throw new AppError("An accepted internship application is required",409);
 const start=dateOnly(input.startDate),end=dateOnly(input.endDate);
 if(end<start)throw new AppError("Internship end date must follow start date",422);
 if(input.supervisorId){const emp=await prisma.employeeProfile.findFirst({where:{institutionId,userId:input.supervisorId,status:"ACTIVE"}});if(!emp)throw new AppError("Supervisor must be an active employee",422);}
 const row=await prisma.$transaction(async tx=>{
  const changed=await tx.internshipApplication.updateMany({where:{id:app.id,institutionId,status:"ACCEPTED",updatedAt:app.updatedAt},data:{status:"PLACED"}});
  if(changed.count!==1)throw new AppError("Internship application changed concurrently",409);
  return tx.internshipPlacement.create({data:{institutionId,applicationId:app.id,supervisorId:input.supervisorId??null,startDate:start,endDate:end,status:"ACTIVE"}});
 });
 await recordAuditLog({institutionId,userId:actor.id,action:"internships.placement.created",entityType:"InternshipPlacement",entityId:row.id,metadata:{applicationId:app.id},...meta});
 return row;
}
export async function completeInternship(institutionId:string,actor:AuthenticatedUser,id:string,input:{finalRating:number;completionNote:string;certificateReference?:string},meta:Meta){
 const row=await prisma.internshipPlacement.findFirst({where:{id,institutionId,status:"ACTIVE"}});
 if(!row)throw new AppError("Active internship placement not found",404);
 if(!Number.isFinite(input.finalRating)||input.finalRating<0||input.finalRating>5)throw new AppError("Final rating must be from 0 to 5",422);
 if(!input.completionNote.trim())throw new AppError("Completion note is required",422);
 await prisma.$transaction(async tx=>{
  const updated=await tx.internshipPlacement.updateMany({where:{id,institutionId,status:"ACTIVE",updatedAt:row.updatedAt},data:{status:"COMPLETED",finalRating:input.finalRating,completionNote:input.completionNote.trim(),certificateReference:input.certificateReference?.trim()||null}});
  if(updated.count!==1)throw new AppError("Internship placement changed concurrently",409);
  await tx.internshipApplication.updateMany({where:{id:row.applicationId,institutionId,status:"PLACED"},data:{status:"COMPLETED"}});
 });
 await recordAuditLog({institutionId,userId:actor.id,action:"internships.placement.completed",entityType:"InternshipPlacement",entityId:id,metadata:{finalRating:input.finalRating},...meta});
 return prisma.internshipPlacement.findFirstOrThrow({where:{id,institutionId}});
}

export async function createAlumniProfile(institutionId:string,actor:AuthenticatedUser,input:{
 studentId:string;graduationYear:number;programName:string;currentEmployer?:string;currentRole?:string;city?:string;contactConsent:boolean;
},meta:Meta){
 if(!Number.isInteger(input.graduationYear)||input.graduationYear<1950||input.graduationYear>new Date().getFullYear())throw new AppError("Graduation year is invalid",422);
 const student=await prisma.studentProfile.findFirst({where:{institutionId,userId:input.studentId},select:{userId:true,status:true}});
 if(!student||student.status!=="GRADUATED")throw new AppError("Only a student record marked GRADUATED can be enrolled as an alumnus",404);
 if(input.contactConsent!==true)throw new AppError("Explicit alumni contact consent is required before creating a contactable alumni profile",403);
 const row=await prisma.alumniProfile.create({data:{
  institutionId,studentId:input.studentId,graduationYear:input.graduationYear,programName:input.programName.trim(),
  currentEmployer:input.currentEmployer?.trim()||null,currentRole:input.currentRole?.trim()||null,city:input.city?.trim()||null,contactConsent:true,
 }});
 await recordAuditLog({institutionId,userId:actor.id,action:"alumni.profile.created",entityType:"AlumniProfile",entityId:row.id,metadata:{graduationYear:row.graduationYear,programName:row.programName,contactConsent:true},...meta});
 return row;
}
export async function listAlumniProfiles(institutionId:string,filters:{graduationYear?:number;programName?:string}={}){
 return prisma.alumniProfile.findMany({where:{institutionId,contactConsent:true,...(filters.graduationYear?{graduationYear:filters.graduationYear}:{}),...(filters.programName?{programName:{contains:filters.programName,mode:"insensitive"}}:{})},include:{engagements:{orderBy:{occurredAt:"desc"},take:10}},orderBy:{graduationYear:"desc"},take:500});
}
export async function addAlumniEngagement(institutionId:string,actor:AuthenticatedUser,input:{alumniProfileId:string;engagementType:string;title:string;notes?:string;followUpAt?:string},meta:Meta){
 const profile=await prisma.alumniProfile.findFirst({where:{id:input.alumniProfileId,institutionId,contactConsent:true}});
 if(!profile)throw new AppError("A consented alumni profile is required",404);
 const row=await prisma.alumniEngagement.create({data:{institutionId,alumniProfileId:profile.id,engagementType:input.engagementType.trim(),title:input.title.trim(),notes:input.notes?.trim()||null,followUpAt:input.followUpAt?new Date(input.followUpAt):null,createdById:actor.id}});
 await recordAuditLog({institutionId,userId:actor.id,action:"alumni.engagement.created",entityType:"AlumniEngagement",entityId:row.id,metadata:{alumniProfileId:profile.id,engagementType:row.engagementType},...meta});
 return row;
}

export async function createIntegrationConnection(institutionId:string,actor:AuthenticatedUser,input:{code:string;provider:string;integrationType:string;baseUrl?:string;configuration?:Prisma.InputJsonValue},meta:Meta){
 if(input.baseUrl){let url:URL;try{url=new URL(input.baseUrl)}catch{throw new AppError("Integration base URL is invalid",422)}if(url.protocol!=="https:")throw new AppError("Integration endpoints must use HTTPS",422);}
 if(input.configuration){
  const secretKeys=new Set(["secret","password","token","apikey","authorization","clientsecret","privatekey","accesskey"]);
  const inspect=(value:unknown):boolean=>{
   if(!value||typeof value!=="object")return false;
   if(Array.isArray(value))return value.some(inspect);
   return Object.entries(value as Record<string,unknown>).some(([key,child])=>secretKeys.has(key.toLowerCase().replace(/[-_]/g,""))||inspect(child));
  };
  if(inspect(input.configuration))throw new AppError("Do not store credentials in integration configuration JSON; use an approved secret manager",422);
 }
 const row=await prisma.integrationConnection.create({data:{institutionId,code:input.code.trim().toUpperCase(),provider:input.provider.trim(),integrationType:input.integrationType.trim(),baseUrl:input.baseUrl??null,configuration:input.configuration,status:"DRAFT",createdById:actor.id}});
 await recordAuditLog({institutionId,userId:actor.id,action:"integrations.connection.created",entityType:"IntegrationConnection",entityId:row.id,metadata:{code:row.code,provider:row.provider,type:row.integrationType},...meta});
 return row;
}
export async function listIntegrationConnections(institutionId:string){
 return prisma.integrationConnection.findMany({where:{institutionId},include:{_count:{select:{events:true}}},orderBy:{createdAt:"desc"},take:300});
}
export async function setIntegrationConnectionStatus(institutionId:string,actor:AuthenticatedUser,id:string,status:"ACTIVE"|"SUSPENDED"|"DISABLED",note:string,meta:Meta){
 const row=await prisma.integrationConnection.findFirst({where:{id,institutionId}});
 if(!row)throw new AppError("Integration connection not found",404);
 if(!note.trim())throw new AppError("Status change reason is required",422);
 const allowed:Record<string,string[]>={DRAFT:["ACTIVE","DISABLED"],ACTIVE:["SUSPENDED","DISABLED"],SUSPENDED:["ACTIVE","DISABLED"],DISABLED:[]};
 if(!allowed[row.status]?.includes(status))throw new AppError("Invalid integration connection transition",409);
 const updated=await prisma.integrationConnection.updateMany({where:{id,institutionId,status:row.status,updatedAt:row.updatedAt},data:{status}});
 if(updated.count!==1)throw new AppError("Integration connection changed concurrently",409);
 await recordAuditLog({institutionId,userId:actor.id,action:"integrations.connection.status_changed",entityType:"IntegrationConnection",entityId:id,metadata:{from:row.status,to:status,note},...meta});
 return prisma.integrationConnection.findFirstOrThrow({where:{id,institutionId}});
}
export async function enqueueIntegrationEvent(institutionId:string,actor:AuthenticatedUser,input:{
 connectionId?:string;direction:"INBOUND"|"OUTBOUND";eventType:string;idempotencyKey:string;payload:Prisma.InputJsonValue;
},meta:Meta){
 if(input.connectionId){
  const c=await prisma.integrationConnection.findFirst({where:{id:input.connectionId,institutionId,status:"ACTIVE"}});
  if(!c)throw new AppError("Active integration connection not found",404);
 }
 try{
  const row=await prisma.integrationEvent.create({data:{
   institutionId,connectionId:input.connectionId??null,direction:input.direction,eventType:input.eventType.trim(),
   idempotencyKey:input.idempotencyKey.trim(),payload:input.payload,status:"PENDING",
  }});
  await recordAuditLog({institutionId,userId:actor.id,action:"integrations.event.queued",entityType:"IntegrationEvent",entityId:row.id,metadata:{connectionId:row.connectionId,eventType:row.eventType,idempotencyKey:row.idempotencyKey},...meta});
  return row;
 }catch(error){if(error instanceof Prisma.PrismaClientKnownRequestError&&error.code==="P2002"){return prisma.integrationEvent.findFirstOrThrow({where:{institutionId,idempotencyKey:input.idempotencyKey}});}throw error;}
}
export async function listIntegrationEvents(institutionId:string,status?:string){
 return prisma.integrationEvent.findMany({where:{institutionId,...(status?{status}:{})},select:{id:true,connectionId:true,direction:true,eventType:true,idempotencyKey:true,status:true,attempts:true,nextAttemptAt:true,lastError:true,processedAt:true,createdAt:true},orderBy:{createdAt:"desc"},take:500});
}
export async function retryIntegrationEvent(institutionId:string,actor:AuthenticatedUser,id:string,note:string,meta:Meta){
 const row=await prisma.integrationEvent.findFirst({where:{id,institutionId}});
 if(!row)throw new AppError("Integration event not found",404);
 if(!["FAILED","PENDING"].includes(row.status))throw new AppError("Only failed or pending events can be retried",409);
 if(!note.trim())throw new AppError("Retry reason is required",422);
 const changed=await prisma.integrationEvent.updateMany({where:{id,institutionId,status:row.status,updatedAt:row.updatedAt},data:{status:"PENDING",nextAttemptAt:new Date(),lastError:null}});
 if(changed.count!==1)throw new AppError("Integration event changed concurrently",409);
 await recordAuditLog({institutionId,userId:actor.id,action:"integrations.event.retry_requested",entityType:"IntegrationEvent",entityId:id,metadata:{note},...meta});
 return prisma.integrationEvent.findFirstOrThrow({where:{id,institutionId}});
}
export async function issueApiClientKey(institutionId:string,actor:AuthenticatedUser,input:{clientName:string;scopes:string[];expiresAt?:string},meta:Meta){
 const allowedScopes=new Set(["students.read","attendance.read","fees.read","accounting.read","inventory.read","research.read","placements.read","reports.read"]);
 if(!input.scopes.length||input.scopes.length>30||input.scopes.some(scope=>!allowedScopes.has(scope)))throw new AppError("API key scopes must be selected from the approved read-only scope catalogue",422);
 const raw="acx_"+randomBytes(32).toString("base64url");
 const prefix=raw.slice(0,12),hash=createHash("sha256").update(raw).digest("hex");
 const expiresAt=input.expiresAt?new Date(input.expiresAt):null;
 if(expiresAt&&(!Number.isFinite(expiresAt.getTime())||expiresAt<=new Date()))throw new AppError("API key expiry must be in the future",422);
 const row=await prisma.apiClientKey.create({data:{institutionId,clientName:input.clientName.trim(),keyPrefix:prefix,keyHash:hash,scopes:input.scopes,expiresAt,createdById:actor.id}});
 await recordAuditLog({institutionId,userId:actor.id,action:"integrations.api_key.issued",entityType:"ApiClientKey",entityId:row.id,metadata:{clientName:row.clientName,keyPrefix:row.keyPrefix,scopes:row.scopes,expiresAt:row.expiresAt},...meta});
 return {id:row.id,clientName:row.clientName,keyPrefix:row.keyPrefix,scopes:row.scopes,expiresAt:row.expiresAt,secret:raw,warning:"Copy this secret now. It is stored only as a SHA-256 hash and cannot be shown again."};
}
export async function revokeApiClientKey(institutionId:string,actor:AuthenticatedUser,id:string,meta:Meta){
 const changed=await prisma.apiClientKey.updateMany({where:{id,institutionId,revokedAt:null},data:{revokedAt:new Date()}});
 if(changed.count!==1)throw new AppError("Active API client key not found",404);
 await recordAuditLog({institutionId,userId:actor.id,action:"integrations.api_key.revoked",entityType:"ApiClientKey",entityId:id,metadata:{},...meta});
 return {id,revoked:true};
}
