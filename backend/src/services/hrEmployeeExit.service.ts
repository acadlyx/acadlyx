import {Prisma} from "@prisma/client";
import {prisma} from "../lib/prisma";
import {AppError} from "../middleware/errorHandler";
import {AuthenticatedUser} from "../types/auth";
import {PaginationParams} from "../utils/pagination";
import {recordAuditLog} from "./audit.service";
import {allRequiredClearanceComplete,calculateFinalSettlement,canTransitionExit} from "./hrEmployeeExit.domain";
import {parseDateKey} from "./hrTimekeeping.domain";
type Meta={ipAddress?:string;userAgent?:string};
const dateOnly=(value:string)=>new Date(value+"T00:00:00.000Z");
const money=(value:number)=>new Prisma.Decimal(value.toFixed(2));
function makeCaseNumber(){return "EXIT-"+new Date().toISOString().slice(0,10).replace(/-/g,"")+"-"+crypto.randomUUID().slice(0,8).toUpperCase();}
async function ownEmployee(institutionId:string,userId:string){
 const employee=await prisma.employeeProfile.findFirst({where:{institutionId,userId,status:"ACTIVE"},select:{id:true,employeeCode:true}});
 if(!employee)throw new AppError("Active employee profile not found",404);
 return employee;
}
async function getCase(institutionId:string,id:string){
 const row=await prisma.employeeExitCase.findFirst({where:{institutionId,id},include:{employeeProfile:{select:{id:true,employeeCode:true,designation:true,status:true,user:{select:{firstName:true,lastName:true,email:true}},department:{select:{name:true}}}},checklist:{orderBy:[{department:"asc"},{title:"asc"}]},events:{orderBy:{createdAt:"desc"},take:20}}});
 if(!row)throw new AppError("Employee exit case not found",404);
 return row;
}
export async function createOwnExitCase(institutionId:string,actor:AuthenticatedUser,input:{separationType:"RESIGNATION"|"TERMINATION"|"RETIREMENT"|"CONTRACT_END";noticeDate:string;proposedLastWorkingDate:string;reason:string},meta:Meta){
 if(!parseDateKey(input.noticeDate)||!parseDateKey(input.proposedLastWorkingDate)||input.proposedLastWorkingDate<input.noticeDate)throw new AppError("Provide valid notice and proposed last working dates",422);
 const employee=await ownEmployee(institutionId,actor.id);
 const created=await prisma.$transaction(async tx=>{
  const row=await tx.employeeExitCase.create({data:{institutionId,employeeProfileId:employee.id,caseNumber:makeCaseNumber(),separationType:input.separationType,noticeDate:dateOnly(input.noticeDate),proposedLastWorkingDate:dateOnly(input.proposedLastWorkingDate),reason:input.reason.trim(),status:"SUBMITTED",createdById:actor.id}});
  await tx.employeeExitEvent.create({data:{institutionId,exitCaseId:row.id,fromStatus:null,toStatus:"SUBMITTED",changedById:actor.id,note:"Employee submitted exit request"}});
  return row;
 });
 await recordAuditLog({institutionId,userId:actor.id,action:"hr.exit.case.submitted",entityType:"EmployeeExitCase",entityId:created.id,metadata:{caseNumber:created.caseNumber,separationType:created.separationType},...meta});
 return getCase(institutionId,created.id);
}
export async function listOwnExitCases(institutionId:string,actor:AuthenticatedUser,pagination:PaginationParams){
 const employee=await ownEmployee(institutionId,actor.id);const where={institutionId,employeeProfileId:employee.id};
 const [items,total]=await Promise.all([prisma.employeeExitCase.findMany({where,include:{checklist:{orderBy:{title:"asc"}}},orderBy:{createdAt:"desc"},skip:pagination.skip,take:pagination.take}),prisma.employeeExitCase.count({where})]);
 return {items,total};
}
export async function listExitCases(institutionId:string,pagination:PaginationParams,filters:{status?:string;employeeProfileId?:string}){
 const where={institutionId,...(filters.status?{status:filters.status}:{}),...(filters.employeeProfileId?{employeeProfileId:filters.employeeProfileId}:{})};
 const [items,total]=await Promise.all([prisma.employeeExitCase.findMany({where,include:{employeeProfile:{select:{id:true,employeeCode:true,designation:true,user:{select:{firstName:true,lastName:true}},department:{select:{name:true}}}},_count:{select:{checklist:true}}},orderBy:{createdAt:"desc"},skip:pagination.skip,take:pagination.take}),prisma.employeeExitCase.count({where})]);
 return {items,total};
}
export async function startExitReview(institutionId:string,actor:AuthenticatedUser,id:string,meta:Meta){
 const existing=await prisma.employeeExitCase.findFirst({where:{id,institutionId},select:{id:true,status:true}});
 if(!existing)throw new AppError("Exit case not found",404);
 if(!canTransitionExit(existing.status,"IN_REVIEW"))throw new AppError("Only submitted exit cases can enter review",409);
 const changed=await prisma.employeeExitCase.updateMany({where:{id,institutionId,status:"SUBMITTED"},data:{status:"IN_REVIEW",reviewedById:actor.id,reviewedAt:new Date()}});
 if(changed.count!==1)throw new AppError("Exit case changed concurrently; refresh and retry",409);
 await prisma.employeeExitEvent.create({data:{institutionId,exitCaseId:id,fromStatus:"SUBMITTED",toStatus:"IN_REVIEW",changedById:actor.id,note:"Exit review started"}});
 await recordAuditLog({institutionId,userId:actor.id,action:"hr.exit.review.started",entityType:"EmployeeExitCase",entityId:id,metadata:{},...meta});
 return getCase(institutionId,id);
}
export async function reviewExitRequest(institutionId:string,actor:AuthenticatedUser,id:string,input:{status:"CLEARANCE_PENDING"|"REJECTED";approvedLastWorkingDate?:string;reviewNote?:string},meta:Meta){
 const existing=await prisma.employeeExitCase.findFirst({where:{id,institutionId},select:{id:true,status:true,proposedLastWorkingDate:true,employeeProfileId:true}});
 if(!existing)throw new AppError("Exit case not found",404);
 if(!canTransitionExit(existing.status,input.status))throw new AppError("Exit case is not awaiting review",409);
 if(input.status==="REJECTED"&&!input.reviewNote?.trim())throw new AppError("A reason is required when rejecting an exit request",422);
 const approved=input.approvedLastWorkingDate??existing.proposedLastWorkingDate.toISOString().slice(0,10);
 if(input.status==="CLEARANCE_PENDING"&&(!parseDateKey(approved)||approved<new Date().toISOString().slice(0,10)))throw new AppError("Approved last working date must be a valid current or future date",422);
 const changed=await prisma.employeeExitCase.updateMany({where:{id,institutionId,status:"IN_REVIEW"},data:{status:input.status,approvedLastWorkingDate:input.status==="CLEARANCE_PENDING"?dateOnly(approved):null,reviewedById:actor.id,reviewedAt:new Date(),reviewNote:input.reviewNote?.trim()||null}});
 if(changed.count!==1)throw new AppError("Exit case changed concurrently; refresh and retry",409);
 await prisma.employeeExitEvent.create({data:{institutionId,exitCaseId:id,fromStatus:"IN_REVIEW",toStatus:input.status,changedById:actor.id,note:input.reviewNote?.trim()||null}});
 await recordAuditLog({institutionId,userId:actor.id,action:"hr.exit.request.reviewed",entityType:"EmployeeExitCase",entityId:id,metadata:{from:"IN_REVIEW",to:input.status,approvedLastWorkingDate:input.status==="CLEARANCE_PENDING"?approved:null},...meta});
 return getCase(institutionId,id);
}
export async function createClearanceItem(institutionId:string,actor:AuthenticatedUser,id:string,input:{title:string;department?:string;isRequired:boolean;assignedToId?:string;note?:string},meta:Meta){
 const exitCase=await prisma.employeeExitCase.findFirst({where:{id,institutionId,status:"CLEARANCE_PENDING"},select:{id:true}});
 if(!exitCase)throw new AppError("Clearance items can only be added to cases in clearance stage",409);
 if(input.assignedToId){
  const user=await prisma.user.findFirst({where:{id:input.assignedToId,institutionId,isActive:true,deletedAt:null},select:{id:true}});
  if(!user)throw new AppError("Clearance assignee must be an active user in this institution",422);
 }
 try{
  const item=await prisma.employeeExitChecklistItem.create({data:{institutionId,exitCaseId:id,title:input.title.trim(),department:input.department?.trim()||null,isRequired:input.isRequired,assignedToId:input.assignedToId,note:input.note?.trim()||null}});
  await recordAuditLog({institutionId,userId:actor.id,action:"hr.exit.clearance.created",entityType:"EmployeeExitChecklistItem",entityId:item.id,metadata:{exitCaseId:id,title:item.title},...meta});
  return item;
 }catch(error){if(error instanceof Prisma.PrismaClientKnownRequestError&&error.code==="P2002")throw new AppError("A clearance item with this title already exists",409);throw error;}
}
export async function updateClearanceItem(institutionId:string,actor:AuthenticatedUser,itemId:string,input:{status:"CLEARED"|"WAIVED"|"PENDING";note?:string},meta:Meta){
 const existing=await prisma.employeeExitChecklistItem.findFirst({where:{id:itemId,institutionId},select:{id:true,status:true,isRequired:true,exitCaseId:true}});
 if(!existing)throw new AppError("Exit clearance item not found",404);
 if(input.status==="WAIVED"&&existing.isRequired&&!input.note?.trim())throw new AppError("A waiver reason is required for required clearance items",422);
 const changed=await prisma.employeeExitChecklistItem.updateMany({where:{id:itemId,institutionId,status:existing.status},data:{status:input.status,clearedById:input.status==="PENDING"?null:actor.id,clearedAt:input.status==="PENDING"?null:new Date(),note:input.note?.trim()||null}});
 if(changed.count!==1)throw new AppError("Clearance item changed concurrently; refresh and retry",409);
 await recordAuditLog({institutionId,userId:actor.id,action:"hr.exit.clearance.updated",entityType:"EmployeeExitChecklistItem",entityId:itemId,metadata:{exitCaseId:existing.exitCaseId,from:existing.status,to:input.status},...meta});
 return prisma.employeeExitChecklistItem.findFirstOrThrow({where:{id:itemId,institutionId}});
}
export async function prepareFinalSettlement(institutionId:string,actor:AuthenticatedUser,id:string,input:{unpaidSalary:number;leaveEncashment:number;gratuityAmount:number;bonusAmount:number;otherSettlement:number;deductions:number;recoveries:number;currency:string;settlementNote?:string},meta:Meta){
 const existing=await prisma.employeeExitCase.findFirst({where:{id,institutionId},include:{checklist:true}});
 if(!existing)throw new AppError("Exit case not found",404);
 if(existing.status!=="CLEARANCE_PENDING")throw new AppError("Case must be in clearance stage before settlement",409);
 if(!existing.checklist.some(item=>item.isRequired)||!allRequiredClearanceComplete(existing.checklist))throw new AppError("At least one required clearance item must exist, and every required clearance must be completed or waived before settlement",409);
 if(!/^[A-Z]{3}$/.test(input.currency))throw new AppError("Settlement currency must be a three-letter code",422);
 let totals:{grossSettlement:number;netSettlement:number};
 try{totals=calculateFinalSettlement(input);}catch(error){throw new AppError(error instanceof Error?error.message:"Invalid settlement components",422);}
 const changed=await prisma.employeeExitCase.updateMany({where:{id,institutionId,status:"CLEARANCE_PENDING",updatedAt:existing.updatedAt},data:{status:"SETTLEMENT_PENDING",grossSettlement:money(totals.grossSettlement),unpaidSalary:money(input.unpaidSalary),leaveEncashment:money(input.leaveEncashment),gratuityAmount:money(input.gratuityAmount),bonusAmount:money(input.bonusAmount),otherSettlement:money(input.otherSettlement),deductions:money(input.deductions),recoveries:money(input.recoveries),netSettlement:money(totals.netSettlement),settlementCurrency:input.currency,settlementNote:input.settlementNote?.trim()||null}});
 if(changed.count!==1)throw new AppError("Exit case changed concurrently; refresh and retry",409);
 await prisma.employeeExitEvent.create({data:{institutionId,exitCaseId:id,fromStatus:"CLEARANCE_PENDING",toStatus:"SETTLEMENT_PENDING",changedById:actor.id,note:input.settlementNote?.trim()||"Final settlement prepared",amount:money(totals.netSettlement)}});
 await recordAuditLog({institutionId,userId:actor.id,action:"hr.exit.settlement.prepared",entityType:"EmployeeExitCase",entityId:id,metadata:{grossSettlement:totals.grossSettlement,netSettlement:totals.netSettlement,currency:input.currency},...meta});
 return getCase(institutionId,id);
}
export async function recordFinalSettlementPaid(institutionId:string,actor:AuthenticatedUser,id:string,input:{paymentReference:string;relievingCertificateReference:string;experienceCertificateReference:string},meta:Meta){
 const existing=await prisma.employeeExitCase.findFirst({where:{id,institutionId},select:{id:true,status:true,separationType:true,netSettlement:true,employeeProfileId:true}});
 if(!existing)throw new AppError("Exit case not found",404);
 if(!canTransitionExit(existing.status,"COMPLETED"))throw new AppError("Only cases with a prepared final settlement can be completed",409);
 if(!input.paymentReference.trim()||!input.relievingCertificateReference.trim()||!input.experienceCertificateReference.trim())throw new AppError("Payment reference and both certificate references are required",422);
 const employeeStatus=existing.separationType==="TERMINATION"?"TERMINATED":existing.separationType==="RETIREMENT"?"RETIRED":"RESIGNED";
 const result=await prisma.$transaction(async tx=>{
  const changed=await tx.employeeExitCase.updateMany({where:{id,institutionId,status:"SETTLEMENT_PENDING"},data:{status:"COMPLETED",settlementPaidById:actor.id,settlementPaidAt:new Date(),settlementPaymentReference:input.paymentReference.trim(),relievingCertificateReference:input.relievingCertificateReference.trim(),experienceCertificateReference:input.experienceCertificateReference.trim()}});
  if(changed.count!==1)throw new AppError("Exit case changed concurrently; refresh and retry",409);
  const employeeChanged=await tx.employeeProfile.updateMany({where:{id:existing.employeeProfileId,institutionId,status:"ACTIVE"},data:{status:employeeStatus}});
  if(employeeChanged.count!==1)throw new AppError("Employee profile is no longer active; reconcile the employee record before completing exit",409);
  await tx.employeeExitEvent.create({data:{institutionId,exitCaseId:id,fromStatus:"SETTLEMENT_PENDING",toStatus:"COMPLETED",changedById:actor.id,note:input.paymentReference,amount:existing.netSettlement}});
  return tx.employeeExitCase.findFirstOrThrow({where:{id,institutionId}});
 });
 await recordAuditLog({institutionId,userId:actor.id,action:"hr.exit.settlement.paid",entityType:"EmployeeExitCase",entityId:id,metadata:{employeeStatus,netSettlement:existing.netSettlement.toString(),paymentReference:input.paymentReference},...meta});
 return result;
}
export async function listExitEvents(institutionId:string,id:string,pagination:PaginationParams){
 const exitCase=await prisma.employeeExitCase.findFirst({where:{id,institutionId},select:{id:true}});
 if(!exitCase)throw new AppError("Exit case not found",404);
 const where={institutionId,exitCaseId:id};
 const [items,total]=await Promise.all([prisma.employeeExitEvent.findMany({where,include:{changedBy:{select:{firstName:true,lastName:true}}},orderBy:{createdAt:"desc"},skip:pagination.skip,take:pagination.take}),prisma.employeeExitEvent.count({where})]);
 return {items,total};
}
