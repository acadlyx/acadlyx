import { prisma } from "../lib/prisma";
import { AppError } from "../middleware/errorHandler";
import { AuthenticatedUser } from "../types/auth";
import { recordAuditLog } from "./audit.service";
import { postPayrollJournal } from "./accountingIntegration.service";

type Meta={ipAddress?:string;userAgent?:string};

export async function postApprovedPayrollRunToLedger(institutionId:string,actor:AuthenticatedUser,payrollRunId:string,meta:Meta) {
 const result=await prisma.$transaction(async tx=>{
  const run=await tx.payrollRun.findFirst({where:{id:payrollRunId,institutionId},select:{id:true,status:true,createdById:true}});
  if(!run) throw new AppError("Payroll run not found",404);
  if(run.createdById===actor.id) throw new AppError("Payroll creator cannot post their own run to the general ledger",403);
  if(!["APPROVED","PAID"].includes(run.status)) throw new AppError("Approve the payroll run before ledger posting",409);
  return postPayrollJournal(tx,{institutionId,actorId:actor.id,payrollRunId});
 });
 await recordAuditLog({
  institutionId,userId:actor.id,action:"hr.payroll.accounting.posted",
  entityType:"AccountingJournalEntry",entityId:result.id,
  metadata:{payrollRunId,entryNumber:result.entryNumber},...meta,
 });
 return result;
}
