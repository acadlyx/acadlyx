import { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma";
import { AppError } from "../middleware/errorHandler";
import { AuthenticatedUser } from "../types/auth";
import { PaginationParams } from "../utils/pagination";
import { recordAuditLog } from "./audit.service";
import { parseDateKey } from "./hrTimekeeping.domain";
import {
  canTransitionBudget, isIndependentBudgetActivator, isIndependentBudgetApprover,
  validateBudgetAllocations,
} from "./budget.domain";

type Meta = { ipAddress?: string; userAgent?: string };
type BudgetLineInput = { accountId: string; allocatedAmount: string; reserveAmount?: string; notes?: string; costCenterId?:string; departmentId?:string; programId?:string };
type BudgetInput = {
  fiscalYear: string; title: string; currency?: string; startDate: string; endDate: string;
  notes?: string; lines: BudgetLineInput[];
};

function dateOnly(value: string) {
  if (!parseDateKey(value)) throw new AppError("Budget dates must use valid YYYY-MM-DD values",422);
  return new Date(value+"T00:00:00.000Z");
}
function validateBudgetInput(input: BudgetInput) {
  if (!/^FY\d{4}-\d{2}$/.test(input.fiscalYear)) throw new AppError("Fiscal year must use the format FY2026-27",422);
  const start=dateOnly(input.startDate);
  const end=dateOnly(input.endDate);
  if (start>end) throw new AppError("Budget start date must be on or before its end date",422);
  if (input.currency && !/^[A-Z]{3}$/.test(input.currency)) throw new AppError("Currency must be a three-letter ISO code",422);
  try { return validateBudgetAllocations(input.lines); }
  catch(error) { throw new AppError(error instanceof Error?error.message:"Budget allocation is invalid",422); }
}
async function assertExpenseAccounts(institutionId: string, lines: BudgetLineInput[]) {
  const ids=[...new Set(lines.map(line=>line.accountId))];
  const accounts=await prisma.accountingAccount.findMany({
    where:{institutionId,id:{in:ids},isActive:true,accountType:"EXPENSE"},
    select:{id:true},
  });
  if(accounts.length!==ids.length) throw new AppError("Every budget allocation must reference a distinct active expense account in this institution",422);
}
async function assertBudgetDimensions(institutionId:string,lines:BudgetLineInput[]) {
 const costCenterIds=[...new Set(lines.map(line=>line.costCenterId).filter((id):id is string=>Boolean(id)))];
 const departmentIds=[...new Set(lines.map(line=>line.departmentId).filter((id):id is string=>Boolean(id)))];
 const programIds=[...new Set(lines.map(line=>line.programId).filter((id):id is string=>Boolean(id)))];
 const [costCenters,departments,programs]=await Promise.all([
  costCenterIds.length?prisma.costCenter.findMany({where:{institutionId,id:{in:costCenterIds}},select:{id:true,departmentId:true}}):Promise.resolve([]),
  departmentIds.length?prisma.department.findMany({where:{institutionId,id:{in:departmentIds}},select:{id:true}}):Promise.resolve([]),
  programIds.length?prisma.program.findMany({where:{institutionId,id:{in:programIds}},select:{id:true,departmentId:true}}):Promise.resolve([]),
 ]);
 if(costCenters.length!==costCenterIds.length||departments.length!==departmentIds.length||programs.length!==programIds.length) {
  throw new AppError("Budget dimensions must reference records in this institution",422);
 }
 const costById=new Map(costCenters.map(item=>[item.id,item.departmentId]));
 const programById=new Map(programs.map(item=>[item.id,item.departmentId]));
 for(const line of lines) {
  const departmentId=line.departmentId??(line.programId?programById.get(line.programId)??undefined:undefined);
  if(line.programId&&line.departmentId&&programById.get(line.programId)!==line.departmentId) {
   throw new AppError("Selected programme does not belong to the selected department",422);
  }
  if(line.costCenterId&&line.departmentId&&costById.get(line.costCenterId)&&costById.get(line.costCenterId)!==line.departmentId) {
   throw new AppError("Selected cost centre does not belong to the selected department",422);
  }
  if(line.costCenterId&&!line.departmentId&&line.programId&&costById.get(line.costCenterId)&&costById.get(line.costCenterId)!==departmentId) {
   throw new AppError("Selected cost centre does not match the programme department",422);
  }
 }
}

async function findBudget(institutionId:string,id:string) {
  const budget=await prisma.institutionBudget.findFirst({
    where:{institutionId,id},
    include:{
      lines:{include:{account:{select:{id:true,code:true,name:true,accountType:true,normalBalance:true}}},orderBy:{account:{code:"asc"}}},
      createdBy:{select:{id:true,firstName:true,lastName:true}},
      submittedBy:{select:{id:true,firstName:true,lastName:true}},
      approvedBy:{select:{id:true,firstName:true,lastName:true}},
      activatedBy:{select:{id:true,firstName:true,lastName:true}},
    },
  });
  if(!budget)throw new AppError("Budget not found",404);
  return budget;
}
async function appendEvent(
  tx:Prisma.TransactionClient,
  input:{institutionId:string;budgetId:string;fromStatus:string|null;toStatus:string;changedById:string;note?:string|null},
) {
  await tx.institutionBudgetEvent.create({
    data:{
      institutionId:input.institutionId,budgetId:input.budgetId,
      fromStatus:input.fromStatus,toStatus:input.toStatus,
      changedById:input.changedById,note:input.note??null,
    },
  });
}
async function calculateActuals(institutionId:string,budget:Awaited<ReturnType<typeof findBudget>>) {
  const accountIds=budget.lines.map(line=>line.accountId);
  if(!accountIds.length)return [];
  const grouped=await prisma.accountingJournalLine.groupBy({
    by:["accountId","costCenterId","departmentId","programId"],
    where:{
      institutionId,accountId:{in:accountIds},
      journalEntry:{
        institutionId,status:"POSTED",
        entryDate:{gte:budget.startDate,lte:budget.endDate},
      },
    },
    _sum:{debit:true,credit:true},
  });
  const dimensionKey=(row:{accountId:string;costCenterId:string|null;departmentId:string|null;programId:string|null})=>
    [row.accountId,row.costCenterId??"",row.departmentId??"",row.programId??""].join("|");
  const actuals=new Map(grouped.map(row=>[
    dimensionKey(row),
    (row._sum.debit??new Prisma.Decimal(0)).minus(row._sum.credit??new Prisma.Decimal(0)),
  ]));
  return budget.lines.map(line=>{
    const actual=actuals.get(dimensionKey({accountId:line.accountId,costCenterId:line.costCenterId,departmentId:line.departmentId,programId:line.programId}))??new Prisma.Decimal(0);
    const available=line.allocatedAmount.minus(actual);
    const afterReserve=available.minus(line.reserveAmount);
    return {
      ...line,
      allocatedAmount:line.allocatedAmount.toFixed(2),
      reserveAmount:line.reserveAmount.toFixed(2),
      actualAmount:actual.toFixed(2),
      availableAmount:available.toFixed(2),
      availableAfterReserve:afterReserve.toFixed(2),
      utilizationPercent:line.allocatedAmount.isZero()?"0.00":actual.dividedBy(line.allocatedAmount).mul(100).toFixed(2),
    };
  });
}

export async function listBudgets(
  institutionId:string,pagination:PaginationParams,
  filters:{status?:string;fiscalYear?:string},
) {
  const where:Prisma.InstitutionBudgetWhereInput={
    institutionId,
    ...(filters.status?{status:filters.status}:{}),
    ...(filters.fiscalYear?{fiscalYear:filters.fiscalYear}:{}),
  };
  const [items,total]=await Promise.all([
    prisma.institutionBudget.findMany({
      where,include:{
        createdBy:{select:{id:true,firstName:true,lastName:true}},
        approvedBy:{select:{id:true,firstName:true,lastName:true}},
        _count:{select:{lines:true,events:true}},
        lines:{select:{allocatedAmount:true,reserveAmount:true}},
      },
      orderBy:[{startDate:"desc"},{createdAt:"desc"}],
      skip:pagination.skip,take:pagination.take,
    }),
    prisma.institutionBudget.count({where}),
  ]);
  return {
    items:items.map(item=>({
      ...item,
      totalAllocated:item.lines.reduce((sum,line)=>sum.plus(line.allocatedAmount),new Prisma.Decimal(0)).toFixed(2),
      totalReserve:item.lines.reduce((sum,line)=>sum.plus(line.reserveAmount),new Prisma.Decimal(0)).toFixed(2),
      lines:undefined,
    })),
    total,
  };
}

export async function getBudgetDetails(institutionId:string,id:string) {
  const budget=await findBudget(institutionId,id);
  const lines=await calculateActuals(institutionId,budget);
  const total=(key:"allocatedAmount"|"reserveAmount"|"actualAmount"|"availableAmount")=>
    lines.reduce((sum,line)=>sum.plus(line[key]),new Prisma.Decimal(0)).toFixed(2);
  return {
    ...budget,
    lines,
    totals:{
      allocated:total("allocatedAmount"),
      reserve:total("reserveAmount"),
      actual:total("actualAmount"),
      available:total("availableAmount"),
    },
  };
}

export async function budgetDashboard(institutionId:string) {
  const [total,statuses,active] = await Promise.all([
    prisma.institutionBudget.count({where:{institutionId}}),
    prisma.institutionBudget.groupBy({by:["status"],where:{institutionId},_count:{_all:true}}),
    prisma.institutionBudget.findMany({
      where:{institutionId,status:"ACTIVE"},
      include:{lines:{select:{allocatedAmount:true,reserveAmount:true}}},
    }),
  ]);
  const allocation=active.reduce((sum,budget)=>sum.plus(
    budget.lines.reduce((lineSum,line)=>lineSum.plus(line.allocatedAmount),new Prisma.Decimal(0)),
  ),new Prisma.Decimal(0));
  const reserve=active.reduce((sum,budget)=>sum.plus(
    budget.lines.reduce((lineSum,line)=>lineSum.plus(line.reserveAmount),new Prisma.Decimal(0)),
  ),new Prisma.Decimal(0));
  return {
    total,activeCount:active.length,
    activeAllocation:allocation.toFixed(2),activeReserve:reserve.toFixed(2),
    byStatus:Object.fromEntries(statuses.map(row=>[row.status,row._count._all])),
  };
}

export async function createBudget(
  institutionId:string,actor:AuthenticatedUser,input:BudgetInput,meta:Meta,
) {
  const totals=validateBudgetInput(input);
  await assertExpenseAccounts(institutionId,input.lines);
  await assertBudgetDimensions(institutionId,input.lines);
  try {
    const budget=await prisma.$transaction(async tx=>{
      const created=await tx.institutionBudget.create({
        data:{
          institutionId,fiscalYear:input.fiscalYear,title:input.title.trim(),
          currency:input.currency??"INR",startDate:dateOnly(input.startDate),endDate:dateOnly(input.endDate),
          notes:input.notes?.trim()||null,status:"DRAFT",createdById:actor.id,
          lines:{create:input.lines.map(line=>({
            institutionId,accountId:line.accountId,
            allocatedAmount:new Prisma.Decimal(line.allocatedAmount),
            reserveAmount:new Prisma.Decimal(line.reserveAmount??"0"),
            notes:line.notes?.trim()||null,
            costCenterId:line.costCenterId??null,departmentId:line.departmentId??null,programId:line.programId??null,
          }))},
        },
      });
      await appendEvent(tx,{institutionId,budgetId:created.id,fromStatus:null,toStatus:"DRAFT",changedById:actor.id,note:"Budget plan created"});
      return created;
    });
    await recordAuditLog({
      institutionId,userId:actor.id,action:"budgets.created",entityType:"InstitutionBudget",entityId:budget.id,
      metadata:{fiscalYear:budget.fiscalYear,...totals,lineCount:input.lines.length},...meta,
    });
    return getBudgetDetails(institutionId,budget.id);
  } catch(error) {
    if(error instanceof Prisma.PrismaClientKnownRequestError&&error.code==="P2002")throw new AppError("A budget already exists for this institution and fiscal year",409);
    throw error;
  }
}

export async function updateBudget(
  institutionId:string,actor:AuthenticatedUser,id:string,input:BudgetInput,meta:Meta,
) {
  const existing=await findBudget(institutionId,id);
  if(!["DRAFT","RETURNED"].includes(existing.status))throw new AppError("Only draft or returned budgets can be edited",409);
  const totals=validateBudgetInput(input);
  await assertExpenseAccounts(institutionId,input.lines);
  await assertBudgetDimensions(institutionId,input.lines);
  const result=await prisma.$transaction(async tx=>{
    const changed=await tx.institutionBudget.updateMany({
      where:{id,institutionId,status:existing.status,updatedAt:existing.updatedAt},
      data:{
        fiscalYear:input.fiscalYear,title:input.title.trim(),currency:input.currency??"INR",
        startDate:dateOnly(input.startDate),endDate:dateOnly(input.endDate),notes:input.notes?.trim()||null,
      },
    });
    if(changed.count!==1)throw new AppError("Budget changed concurrently; refresh and retry",409);
    await tx.institutionBudgetLine.deleteMany({where:{institutionId,budgetId:id}});
    await tx.institutionBudgetLine.createMany({
      data:input.lines.map(line=>({
        institutionId,budgetId:id,accountId:line.accountId,
        allocatedAmount:new Prisma.Decimal(line.allocatedAmount),
        reserveAmount:new Prisma.Decimal(line.reserveAmount??"0"),
        notes:line.notes?.trim()||null,
        costCenterId:line.costCenterId??null,departmentId:line.departmentId??null,programId:line.programId??null,
        updatedAt:new Date(),
      })),
    });
    return tx.institutionBudget.findFirstOrThrow({where:{id,institutionId}});
  });
  await recordAuditLog({
    institutionId,userId:actor.id,action:"budgets.updated",entityType:"InstitutionBudget",entityId:id,
    metadata:{changedFields:["fiscalYear","title","period","lines"],...totals},...meta,
  });
  return getBudgetDetails(institutionId,result.id);
}

export async function submitBudget(institutionId:string,actor:AuthenticatedUser,id:string,note:string,meta:Meta) {
  const existing=await findBudget(institutionId,id);
  if(!canTransitionBudget(existing.status,"PENDING_APPROVAL"))throw new AppError("Only draft or returned budgets can be submitted",409);
  if(existing.createdById!==actor.id)throw new AppError("Only the budget creator can submit this plan",403);
  if(!existing.lines.length)throw new AppError("A budget must contain at least one allocation",422);
  if(!note.trim())throw new AppError("A submission note is required",422);
  const updated=await prisma.$transaction(async tx=>{
    const changed=await tx.institutionBudget.updateMany({
      where:{id,institutionId,status:existing.status,updatedAt:existing.updatedAt},
      data:{status:"PENDING_APPROVAL",submittedById:actor.id,submittedAt:new Date()},
    });
    if(changed.count!==1)throw new AppError("Budget changed concurrently; refresh and retry",409);
    await appendEvent(tx,{institutionId,budgetId:id,fromStatus:existing.status,toStatus:"PENDING_APPROVAL",changedById:actor.id,note});
    return tx.institutionBudget.findFirstOrThrow({where:{id,institutionId}});
  });
  await recordAuditLog({institutionId,userId:actor.id,action:"budgets.submitted",entityType:"InstitutionBudget",entityId:id,metadata:{note},...meta});
  return updated;
}

export async function reviewBudget(
  institutionId:string,actor:AuthenticatedUser,id:string,input:{decision:"APPROVED"|"RETURNED";note:string},meta:Meta,
) {
  const existing=await findBudget(institutionId,id);
  if(!canTransitionBudget(existing.status,input.decision))throw new AppError("Only submitted budgets can be approved or returned",409);
  if(!isIndependentBudgetApprover(existing.createdById,existing.submittedById,actor.id))throw new AppError("The budget creator and submitter cannot approve their own budget",403);
  if(!input.note.trim())throw new AppError("A review note is required",422);
  const updated=await prisma.$transaction(async tx=>{
    const changed=await tx.institutionBudget.updateMany({
      where:{id,institutionId,status:"PENDING_APPROVAL",updatedAt:existing.updatedAt},
      data:{
        status:input.decision,approvedById:input.decision==="APPROVED"?actor.id:null,
        approvedAt:input.decision==="APPROVED"?new Date():null,
      },
    });
    if(changed.count!==1)throw new AppError("Budget changed concurrently; refresh and retry",409);
    await appendEvent(tx,{institutionId,budgetId:id,fromStatus:"PENDING_APPROVAL",toStatus:input.decision,changedById:actor.id,note:input.note});
    return tx.institutionBudget.findFirstOrThrow({where:{id,institutionId}});
  });
  await recordAuditLog({institutionId,userId:actor.id,action:"budgets.reviewed",entityType:"InstitutionBudget",entityId:id,metadata:{decision:input.decision,note:input.note},...meta});
  return updated;
}

export async function activateBudget(institutionId:string,actor:AuthenticatedUser,id:string,note:string,meta:Meta) {
  const existing=await findBudget(institutionId,id);
  if(!canTransitionBudget(existing.status,"ACTIVE"))throw new AppError("Only approved budgets can be activated",409);
  if(!isIndependentBudgetActivator(existing.createdById,existing.approvedById,actor.id))throw new AppError("The budget creator and approver cannot activate their own approved budget",403);
  if(!note.trim())throw new AppError("An activation note is required",422);
  const updated=await prisma.$transaction(async tx=>{
    const changed=await tx.institutionBudget.updateMany({
      where:{id,institutionId,status:"APPROVED",updatedAt:existing.updatedAt},
      data:{status:"ACTIVE",activatedById:actor.id,activatedAt:new Date()},
    });
    if(changed.count!==1)throw new AppError("Budget changed concurrently; refresh and retry",409);
    await appendEvent(tx,{institutionId,budgetId:id,fromStatus:"APPROVED",toStatus:"ACTIVE",changedById:actor.id,note});
    return tx.institutionBudget.findFirstOrThrow({where:{id,institutionId}});
  });
  await recordAuditLog({institutionId,userId:actor.id,action:"budgets.activated",entityType:"InstitutionBudget",entityId:id,metadata:{note},...meta});
  return updated;
}

export async function closeBudget(institutionId:string,actor:AuthenticatedUser,id:string,note:string,meta:Meta) {
  const existing=await findBudget(institutionId,id);
  if(!canTransitionBudget(existing.status,"CLOSED"))throw new AppError("Only active budgets can be closed",409);
  const today=new Date(new Date().toISOString().slice(0,10)+"T00:00:00.000Z");
  if(existing.endDate>=today)throw new AppError("A budget cannot be closed before its reporting period ends",409);
  if(!note.trim())throw new AppError("A closure note is required",422);
  const updated=await prisma.$transaction(async tx=>{
    const changed=await tx.institutionBudget.updateMany({
      where:{id,institutionId,status:"ACTIVE",updatedAt:existing.updatedAt},
      data:{status:"CLOSED"},
    });
    if(changed.count!==1)throw new AppError("Budget changed concurrently; refresh and retry",409);
    await appendEvent(tx,{institutionId,budgetId:id,fromStatus:"ACTIVE",toStatus:"CLOSED",changedById:actor.id,note});
    return tx.institutionBudget.findFirstOrThrow({where:{id,institutionId}});
  });
  await recordAuditLog({institutionId,userId:actor.id,action:"budgets.closed",entityType:"InstitutionBudget",entityId:id,metadata:{note},...meta});
  return updated;
}

export async function listBudgetEvents(institutionId:string,id:string,pagination:PaginationParams) {
  await findBudget(institutionId,id);
  const where={institutionId,budgetId:id};
  const [items,total]=await Promise.all([
    prisma.institutionBudgetEvent.findMany({
      where,include:{changedBy:{select:{id:true,firstName:true,lastName:true}}},
      orderBy:{createdAt:"desc"},skip:pagination.skip,take:pagination.take,
    }),
    prisma.institutionBudgetEvent.count({where}),
  ]);
  return {items,total};
}
