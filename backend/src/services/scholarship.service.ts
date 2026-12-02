import { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma";
import { AppError } from "../middleware/errorHandler";
import { AuthenticatedUser } from "../types/auth";
import { recordAuditLog } from "./audit.service";

type Meta={ipAddress?:string;userAgent?:string};
const decimal=(v:string|number)=>new Prisma.Decimal(v);
const dateOnly=(v:string)=>{const d=new Date(v+"T00:00:00.000Z");if(!/^\d{4}-\d{2}-\d{2}$/.test(v)||Number.isNaN(d.getTime())||d.toISOString().slice(0,10)!==v)throw new AppError("Use valid YYYY-MM-DD dates",422);return d;};

export async function listSchemes(institutionId:string,includeDrafts=false){
 return prisma.scholarshipScheme.findMany({where:{institutionId,...(includeDrafts?{}:{status:"PUBLISHED"})},orderBy:{createdAt:"desc"},take:200});
}
export async function createScheme(institutionId:string,actor:AuthenticatedUser,input:{
 code:string;name:string;category:string;description?:string;eligibility?:string;academicYearId?:string;
 fundingSource?:string;awardCap:string;totalBudget:string;applicationOpen?:string;applicationClose?:string;
},meta:Meta){
 const cap=decimal(input.awardCap),budget=decimal(input.totalBudget);
 if(!cap.isFinite()||!budget.isFinite()||cap.lte(0)||budget.lte(0)||cap.gt(budget))throw new AppError("Award cap must be positive and cannot exceed the total scholarship budget",422);
 const open=input.applicationOpen?dateOnly(input.applicationOpen):null;
 const close=input.applicationClose?dateOnly(input.applicationClose):null;
 if(open&&close&&open>close)throw new AppError("Application closing date must follow opening date",422);
 const row=await prisma.scholarshipScheme.create({data:{
  institutionId,code:input.code.trim().toUpperCase(),name:input.name.trim(),category:input.category.trim(),
  description:input.description?.trim()||null,eligibility:input.eligibility?.trim()||null,
  academicYearId:input.academicYearId??null,fundingSource:input.fundingSource?.trim()||null,
  awardCap:cap,totalBudget:budget,applicationOpen:open,applicationClose:close,status:"DRAFT",createdById:actor.id,
 }});
 await recordAuditLog({institutionId,userId:actor.id,action:"scholarship.scheme.created",entityType:"ScholarshipScheme",entityId:row.id,metadata:{code:row.code,awardCap:cap.toString(),totalBudget:budget.toString()},...meta});
 return row;
}
export async function publishScheme(institutionId:string,actor:AuthenticatedUser,id:string,meta:Meta){
 const row=await prisma.scholarshipScheme.findFirst({where:{id,institutionId}});
 if(!row)throw new AppError("Scholarship scheme not found",404);
 if(row.status!=="DRAFT")throw new AppError("Only draft scholarship schemes can be published",409);
 if(!row.applicationOpen||!row.applicationClose)throw new AppError("Set an application window before publishing",422);
 const changed=await prisma.scholarshipScheme.updateMany({where:{id,institutionId,status:"DRAFT",updatedAt:row.updatedAt},data:{status:"PUBLISHED"}});
 if(changed.count!==1)throw new AppError("Scholarship scheme changed concurrently",409);
 await recordAuditLog({institutionId,userId:actor.id,action:"scholarship.scheme.published",entityType:"ScholarshipScheme",entityId:id,metadata:{applicationOpen:row.applicationOpen,applicationClose:row.applicationClose},...meta});
 return prisma.scholarshipScheme.findFirstOrThrow({where:{id,institutionId}});
}
export async function applyForScholarship(institutionId:string,actor:AuthenticatedUser,input:{
 schemeId:string;applicationNumber:string;requestedAmount:string;annualFamilyIncome?:string;statement?:string;
},meta:Meta){
 const [scheme,student]=await Promise.all([
  prisma.scholarshipScheme.findFirst({where:{id:input.schemeId,institutionId,status:"PUBLISHED"}}),
  prisma.studentProfile.findFirst({where:{institutionId,userId:actor.id},select:{userId:true}}),
 ]);
 if(!student)throw new AppError("Only a student profile in this institution can apply",403);
 if(!scheme)throw new AppError("Published scholarship scheme not found",404);
 const now=new Date();
 if(!scheme.applicationOpen||!scheme.applicationClose||now<scheme.applicationOpen||now>scheme.applicationClose)throw new AppError("Scholarship application window is closed",409);
 const amount=decimal(input.requestedAmount);
 if(!amount.isFinite()||amount.lte(0)||amount.gt(scheme.awardCap))throw new AppError("Requested amount must be positive and within the scheme award cap",422);
 const income=input.annualFamilyIncome?decimal(input.annualFamilyIncome):null;
 if(income&&(!income.isFinite()||income.lt(0)))throw new AppError("Family income must be nonnegative",422);
 const row=await prisma.scholarshipApplication.create({data:{
  institutionId,applicationNumber:input.applicationNumber.trim().toUpperCase(),schemeId:scheme.id,studentId:actor.id,
  requestedAmount:amount,annualFamilyIncome:income,statement:input.statement?.trim()||null,status:"SUBMITTED",
 }});
 await recordAuditLog({institutionId,userId:actor.id,action:"scholarship.application.submitted",entityType:"ScholarshipApplication",entityId:row.id,metadata:{schemeId:scheme.id,requestedAmount:amount.toString()},...meta});
 return row;
}
export async function listApplications(institutionId:string,actor:AuthenticatedUser,filters:{schemeId?:string;status?:string;studentId?:string}={}){
 const ownStudent=actor.roles.includes("STUDENT");
 if(ownStudent&&filters.studentId&&filters.studentId!==actor.id)throw new AppError("Students can only view their own scholarship applications",403);
 return prisma.scholarshipApplication.findMany({
  where:{institutionId,...(ownStudent?{studentId:actor.id}:filters.studentId?{studentId:filters.studentId}:{}),
   ...(filters.schemeId?{schemeId:filters.schemeId}:{}),...(filters.status?{status:filters.status}:{})},
  include:{scheme:{select:{id:true,code:true,name:true,category:true,awardCap:true}},award:true},
  orderBy:{submittedAt:"desc"},take:300,
 });
}
export async function reviewApplication(institutionId:string,actor:AuthenticatedUser,id:string,input:{
 decision:"RECOMMENDED"|"RETURNED"|"REJECTED";note:string;
},meta:Meta){
 const row=await prisma.scholarshipApplication.findFirst({where:{id,institutionId}});
 if(!row)throw new AppError("Scholarship application not found",404);
 if(row.status!=="SUBMITTED")throw new AppError("Only submitted scholarship applications can be reviewed",409);
 if(row.studentId===actor.id)throw new AppError("Applicant cannot review their own application",403);
 if(!input.note.trim())throw new AppError("Review note is required",422);
 const changed=await prisma.scholarshipApplication.updateMany({where:{id,institutionId,status:"SUBMITTED",updatedAt:row.updatedAt},data:{status:input.decision,reviewedById:actor.id,reviewedAt:new Date(),reviewNote:input.note.trim()}});
 if(changed.count!==1)throw new AppError("Scholarship application changed concurrently",409);
 await recordAuditLog({institutionId,userId:actor.id,action:"scholarship.application.reviewed",entityType:"ScholarshipApplication",entityId:id,metadata:{decision:input.decision,note:input.note},...meta});
 return prisma.scholarshipApplication.findFirstOrThrow({where:{id,institutionId},include:{scheme:true,award:true}});
}
export async function awardScholarship(institutionId:string,actor:AuthenticatedUser,id:string,input:{amount:string;note:string},meta:Meta){
 const amount=decimal(input.amount);
 if(!amount.isFinite()||amount.lte(0))throw new AppError("Award amount must be positive",422);
 if(!input.note.trim())throw new AppError("Award rationale is required",422);
 const app=await prisma.scholarshipApplication.findFirst({where:{id,institutionId,status:"RECOMMENDED"},include:{scheme:true}});
 if(!app)throw new AppError("Only a recommended application can be awarded",409);
 if(app.studentId===actor.id||app.reviewedById===actor.id)throw new AppError("Applicant/reviewer cannot approve the scholarship award",403);
 if(amount.gt(app.scheme.awardCap)||amount.gt(app.requestedAmount))throw new AppError("Award exceeds the scheme cap or requested amount",422);
 const award=await prisma.$transaction(async tx=>{
  const scheme=await tx.scholarshipScheme.findFirst({where:{id:app.schemeId,institutionId,status:"PUBLISHED"}});
  if(!scheme)throw new AppError("Scholarship scheme is no longer open",409);
  const newTotal=scheme.awardedAmount.plus(amount);
  if(newTotal.gt(scheme.totalBudget))throw new AppError("Award exceeds the remaining scheme budget",409);
  const concession=await tx.feeConcession.create({data:{
   institutionId,studentId:app.studentId,name:"Scholarship award · "+scheme.name,
   concessionType:"SCHOLARSHIP",type:"FIXED",amount,percentage:null,
   reason:input.note.trim(),status:"APPROVED",createdById:actor.id,
   requestedById:app.studentId,approvedById:actor.id,approvedAt:new Date(),
  }});
  const row=await tx.scholarshipAward.create({data:{
   institutionId,applicationId:app.id,studentId:app.studentId,amount,status:"APPROVED",
   approvedById:actor.id,feeConcessionId:concession.id,
  }});
  const changed=await tx.scholarshipScheme.updateMany({where:{id:scheme.id,institutionId,awardedAmount:scheme.awardedAmount},data:{awardedAmount:newTotal}});
  if(changed.count!==1)throw new AppError("Scholarship scheme budget changed concurrently",409);
  await tx.institutionalOperationEvent.create({data:{
   institutionId,module:"scholarships",entityType:"ScholarshipAward",entityId:row.id,
   action:"AWARDED",fromStatus:null,toStatus:"APPROVED",actorId:actor.id,note:input.note.trim(),
  }});
  return row;
 });
 await recordAuditLog({institutionId,userId:actor.id,action:"scholarship.award.approved",entityType:"ScholarshipAward",entityId:award.id,metadata:{applicationId:app.id,amount:amount.toString(),feeConcessionId:award.feeConcessionId},...meta});
 return award;
}
