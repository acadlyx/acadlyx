import { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma";
import { AppError } from "../middleware/errorHandler";
import { AuthenticatedUser } from "../types/auth";
import { PaginationParams } from "../utils/pagination";
import { recordAuditLog } from "./audit.service";
import {
  calculateWeightedAppraisalScore,canTransitionAppraisal,canTransitionAppraisalCycle,
  canTransitionBenefit,canTransitionEnrollment,canTransitionTraining,canTransitionWorkload,
} from "./hrPeopleDevelopment.domain";
import { parseDateKey } from "./hrTimekeeping.domain";

type Meta={ipAddress?:string;userAgent?:string};
const dateOnly=(value:string)=>new Date(value+"T00:00:00.000Z");
const money=(value:number)=>new Prisma.Decimal(value.toFixed(2));
function dateRange(start:string,end:string){
  if(!parseDateKey(start)||!parseDateKey(end)||end<start)throw new AppError("Provide a valid date range",422);
}
async function getEmployee(institutionId:string,employeeProfileId:string){
  const employee=await prisma.employeeProfile.findFirst({where:{institutionId,id:employeeProfileId,status:"ACTIVE"},select:{id:true}});
  if(!employee)throw new AppError("Active employee record not found in this institution",404);
  return employee;
}
async function getOwnEmployee(institutionId:string,actorId:string){
  const employee=await prisma.employeeProfile.findFirst({where:{institutionId,userId:actorId,status:"ACTIVE"},select:{id:true}});
  if(!employee)throw new AppError("An active employee profile is required",404);
  return employee;
}

// Training / FDP / certification
export async function listTrainingPrograms(institutionId:string){
  return prisma.employeeTrainingProgram.findMany({
    where:{institutionId},
    include:{_count:{select:{enrollments:true}}},
    orderBy:[{startDate:"desc"},{title:"asc"}],
  });
}
export async function listAvailableTrainingPrograms(institutionId:string){
  const today=dateOnly(new Date().toISOString().slice(0,10));
  return prisma.employeeTrainingProgram.findMany({
    where:{institutionId,status:"PUBLISHED",startDate:{gte:today}},
    include:{_count:{select:{enrollments:true}}},
    orderBy:[{startDate:"asc"},{title:"asc"}],
  });
}
export async function createTrainingProgram(
  institutionId:string,actor:AuthenticatedUser,
  input:{code:string;title:string;programType:string;provider?:string;description?:string;deliveryMode:string;venue?:string;startDate:string;endDate:string;durationHours:number;capacity?:number},
  meta:Meta,
){
  dateRange(input.startDate,input.endDate);
  if(!input.title.trim()||input.title.length>180)throw new AppError("Training title must be 1 to 180 characters",422);
  if(!/^[A-Z0-9_-]{2,24}$/.test(input.code))throw new AppError("Program code must use 2 to 24 uppercase letters, numbers, hyphens or underscores",422);
  if(!Number.isFinite(input.durationHours)||input.durationHours<=0||input.durationHours>10000)throw new AppError("Training duration must be greater than zero",422);
  if(input.capacity!==undefined&&(!Number.isInteger(input.capacity)||input.capacity<=0))throw new AppError("Capacity must be a positive whole number",422);
  const program=await prisma.employeeTrainingProgram.create({
    data:{
      institutionId,code:input.code,title:input.title.trim(),programType:input.programType,
      provider:input.provider?.trim()||null,description:input.description?.trim()||null,
      deliveryMode:input.deliveryMode,venue:input.venue?.trim()||null,
      startDate:dateOnly(input.startDate),endDate:dateOnly(input.endDate),
      durationHours:money(input.durationHours),capacity:input.capacity,status:"DRAFT",createdById:actor.id,
    },
  }).catch(error=>{
    if(error instanceof Prisma.PrismaClientKnownRequestError&&error.code==="P2002")throw new AppError("A training program with this code already exists",409);
    throw error;
  });
  await recordAuditLog({institutionId,userId:actor.id,action:"hr.training.program.created",entityType:"EmployeeTrainingProgram",entityId:program.id,metadata:{code:program.code,programType:program.programType},...meta});
  return program;
}
export async function changeTrainingProgramStatus(institutionId:string,actor:AuthenticatedUser,id:string,status:"PUBLISHED"|"CLOSED"|"CANCELLED",meta:Meta){
  const existing=await prisma.employeeTrainingProgram.findFirst({where:{id,institutionId},select:{id:true,status:true,updatedAt:true}});
  if(!existing)throw new AppError("Training program not found",404);
  if(!canTransitionTraining(existing.status,status))throw new AppError("Invalid training program status transition",409);
  const changed=await prisma.employeeTrainingProgram.updateMany({where:{id,institutionId,status:existing.status,updatedAt:existing.updatedAt},data:{status}});
  if(changed.count!==1)throw new AppError("Training program changed concurrently; refresh and retry",409);
  const program=await prisma.employeeTrainingProgram.findFirstOrThrow({where:{id,institutionId},include:{_count:{select:{enrollments:true}}}});
  await recordAuditLog({institutionId,userId:actor.id,action:"hr.training.program.status",entityType:"EmployeeTrainingProgram",entityId:id,metadata:{from:existing.status,to:status},...meta});
  return program;
}
export async function enrollOwnInTraining(institutionId:string,actor:AuthenticatedUser,programId:string,meta:Meta){
  const employee=await getOwnEmployee(institutionId,actor.id);
  try{
    const enrollment=await prisma.$transaction(async tx=>{
      const program=await tx.employeeTrainingProgram.findFirst({where:{id:programId,institutionId,status:"PUBLISHED"},select:{id:true,capacity:true,startDate:true}});
      if(!program)throw new AppError("Published training program not found",404);
      if(program.startDate.getTime()<Date.now()-86400000)throw new AppError("Training enrollment is closed because the program has started",409);
      if(program.capacity!==null){
        const count=await tx.employeeTrainingEnrollment.count({where:{institutionId,programId,status:{not:"CANCELLED"}}});
        if(count>=program.capacity)throw new AppError("Training program has reached its enrollment capacity",409);
      }
      return tx.employeeTrainingEnrollment.create({data:{institutionId,programId,employeeProfileId:employee.id,status:"REGISTERED"}});
    },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
    await recordAuditLog({institutionId,userId:actor.id,action:"hr.training.enrollment.created",entityType:"EmployeeTrainingEnrollment",entityId:enrollment.id,metadata:{programId},...meta});
    return enrollment;
  }catch(error){
    if(error instanceof Prisma.PrismaClientKnownRequestError&&error.code==="P2002")throw new AppError("You are already enrolled in this training program",409);
    if(error instanceof Prisma.PrismaClientKnownRequestError&&error.code==="P2034")throw new AppError("Training capacity changed concurrently; refresh and retry",409);
    throw error;
  }
}
export async function listOwnTrainingEnrollments(institutionId:string,actor:AuthenticatedUser,pagination:PaginationParams){
  const employee=await getOwnEmployee(institutionId,actor.id);
  const where={institutionId,employeeProfileId:employee.id};
  const [items,total]=await Promise.all([
    prisma.employeeTrainingEnrollment.findMany({where,include:{program:true},orderBy:{createdAt:"desc"},skip:pagination.skip,take:pagination.take}),
    prisma.employeeTrainingEnrollment.count({where}),
  ]);
  return {items,total};
}
export async function listTrainingEnrollments(institutionId:string,programId:string,pagination:PaginationParams){
  const program=await prisma.employeeTrainingProgram.findFirst({where:{id:programId,institutionId},select:{id:true}});
  if(!program)throw new AppError("Training program not found",404);
  const where={institutionId,programId};
  const [items,total]=await Promise.all([
    prisma.employeeTrainingEnrollment.findMany({
      where,include:{employeeProfile:{select:{id:true,employeeCode:true,designation:true,user:{select:{firstName:true,lastName:true}},department:{select:{name:true}}}}},
      orderBy:{createdAt:"asc"},skip:pagination.skip,take:pagination.take,
    }),
    prisma.employeeTrainingEnrollment.count({where}),
  ]);
  return {items,total};
}
export async function updateTrainingEnrollment(
  institutionId:string,actor:AuthenticatedUser,id:string,
  input:{status:"ATTENDED"|"COMPLETED"|"NOT_COMPLETED"|"CANCELLED";attendancePercent:number;certificateReference?:string;completionNote?:string},meta:Meta,
){
  if(!Number.isFinite(input.attendancePercent)||input.attendancePercent<0||input.attendancePercent>100)throw new AppError("Attendance must be between 0 and 100 percent",422);
  const existing=await prisma.employeeTrainingEnrollment.findFirst({
    where:{id,institutionId},include:{program:{select:{programType:true,endDate:true}}},
  });
  if(!existing)throw new AppError("Training enrollment not found",404);
  if(!canTransitionEnrollment(existing.status,input.status))throw new AppError("Invalid training enrollment status transition",409);
  if(input.status==="COMPLETED"&&existing.program.endDate.getTime()>Date.now())throw new AppError("Training cannot be marked complete before its scheduled end date",409);
  if(input.status==="COMPLETED"&&existing.program.programType==="CERTIFICATION"&&!input.certificateReference?.trim())throw new AppError("A certificate reference is required to complete a certification program",422);
  const changed=await prisma.employeeTrainingEnrollment.updateMany({
    where:{id,institutionId,status:existing.status},
    data:{
      status:input.status,attendancePercent:money(input.attendancePercent),
      completionDate:input.status==="COMPLETED"?new Date():null,
      certificateReference:input.certificateReference?.trim()||null,
      certificateIssuedAt:input.certificateReference?.trim()?new Date():null,
      completionNote:input.completionNote?.trim()||null,verifiedById:actor.id,
    },
  });
  if(changed.count!==1)throw new AppError("Training enrollment changed concurrently; refresh and retry",409);
  const row=await prisma.employeeTrainingEnrollment.findFirstOrThrow({where:{id,institutionId},include:{program:true}});
  await recordAuditLog({institutionId,userId:actor.id,action:"hr.training.enrollment.updated",entityType:"EmployeeTrainingEnrollment",entityId:id,metadata:{from:existing.status,to:input.status,attendancePercent:input.attendancePercent},...meta});
  return row;
}

// Appraisal cycles and reviews
export async function createAppraisalCycle(
  institutionId:string,actor:AuthenticatedUser,input:{name:string;periodStart:string;periodEnd:string;dueDate?:string},meta:Meta,
){
  dateRange(input.periodStart,input.periodEnd);
  if(input.dueDate&&(!parseDateKey(input.dueDate)||input.dueDate<input.periodStart))throw new AppError("Appraisal due date must be valid and not before the review period",422);
  if(!input.name.trim()||input.name.length>160)throw new AppError("Appraisal cycle name must be 1 to 160 characters",422);
  try{
    const cycle=await prisma.employeeAppraisalCycle.create({
      data:{institutionId,name:input.name.trim(),periodStart:dateOnly(input.periodStart),periodEnd:dateOnly(input.periodEnd),dueDate:input.dueDate?dateOnly(input.dueDate):null,createdById:actor.id,status:"DRAFT"},
    });
    await recordAuditLog({institutionId,userId:actor.id,action:"hr.appraisal.cycle.created",entityType:"EmployeeAppraisalCycle",entityId:cycle.id,metadata:{name:cycle.name,periodStart:input.periodStart,periodEnd:input.periodEnd},...meta});
    return cycle;
  }catch(error){
    if(error instanceof Prisma.PrismaClientKnownRequestError&&error.code==="P2002")throw new AppError("An appraisal cycle with this name and start date already exists",409);
    throw error;
  }
}
export async function listAppraisalCycles(institutionId:string){
  return prisma.employeeAppraisalCycle.findMany({where:{institutionId},include:{_count:{select:{appraisals:true}}},orderBy:[{periodStart:"desc"},{name:"asc"}]});
}
export async function changeAppraisalCycleStatus(institutionId:string,actor:AuthenticatedUser,id:string,status:"OPEN"|"CLOSED",meta:Meta){
  const existing=await prisma.employeeAppraisalCycle.findFirst({where:{id,institutionId},select:{id:true,status:true,updatedAt:true}});
  if(!existing)throw new AppError("Appraisal cycle not found",404);
  if(!canTransitionAppraisalCycle(existing.status,status))throw new AppError("Invalid appraisal cycle status transition",409);
  const changed=await prisma.employeeAppraisalCycle.updateMany({where:{id,institutionId,status:existing.status,updatedAt:existing.updatedAt},data:{status}});
  if(changed.count!==1)throw new AppError("Appraisal cycle changed concurrently; refresh and retry",409);
  const cycle=await prisma.employeeAppraisalCycle.findFirstOrThrow({where:{id,institutionId},include:{_count:{select:{appraisals:true}}}});
  await recordAuditLog({institutionId,userId:actor.id,action:"hr.appraisal.cycle.status",entityType:"EmployeeAppraisalCycle",entityId:id,metadata:{from:existing.status,to:status},...meta});
  return cycle;
}
export async function createAppraisal(
  institutionId:string,actor:AuthenticatedUser,
  input:{cycleId:string;employeeProfileId:string;reviewerId:string;kpis:Array<{code:string;title:string;description?:string;weightPercent:number}>},
  meta:Meta,
){
  const [cycle,employee,reviewer]=await Promise.all([
    prisma.employeeAppraisalCycle.findFirst({where:{id:input.cycleId,institutionId,status:"OPEN"},select:{id:true}}),
    getEmployee(institutionId,input.employeeProfileId),
    prisma.user.findFirst({where:{id:input.reviewerId,institutionId,isActive:true,deletedAt:null},select:{id:true}}),
  ]);
  if(!cycle)throw new AppError("Open appraisal cycle not found",404);
  if(!employee)throw new AppError("Active employee record not found",404);
  if(!reviewer)throw new AppError("Appraisal reviewer must be an active user in this institution",422);
  if(!input.kpis.length||input.kpis.length>50)throw new AppError("Provide between 1 and 50 appraisal KPI items",422);
  if(new Set(input.kpis.map(kpi=>kpi.code)).size!==input.kpis.length)throw new AppError("Appraisal KPI codes must be unique",422);
  if(input.kpis.some(kpi=>!Number.isFinite(kpi.weightPercent)||kpi.weightPercent<=0||kpi.weightPercent>100))throw new AppError("Each appraisal KPI needs a positive weight up to 100",422);
  if(Math.abs(input.kpis.reduce((total,kpi)=>total+kpi.weightPercent,0)-100)>0.01)throw new AppError("Appraisal KPI weights must total 100 percent",422);
  const appraisal=await prisma.$transaction(async tx=>{
    const created=await tx.employeeAppraisal.create({
      data:{
        institutionId,cycleId:input.cycleId,employeeProfileId:input.employeeProfileId,reviewerId:input.reviewerId,status:"DRAFT",
        kpis:{create:input.kpis.map(kpi=>({institutionId,code:kpi.code.trim().toUpperCase(),title:kpi.title.trim(),description:kpi.description?.trim()||null,weightPercent:money(kpi.weightPercent)}))},
      },
      include:{kpis:true,employeeProfile:{select:{employeeCode:true,user:{select:{firstName:true,lastName:true}}}}},
    });
    return created;
  });
  await recordAuditLog({institutionId,userId:actor.id,action:"hr.appraisal.created",entityType:"EmployeeAppraisal",entityId:appraisal.id,metadata:{cycleId:input.cycleId,employeeProfileId:input.employeeProfileId,reviewerId:input.reviewerId,kpiCount:input.kpis.length},...meta});
  return appraisal;
}
export async function listOwnAppraisals(institutionId:string,actor:AuthenticatedUser,pagination:PaginationParams){
  const employee=await getOwnEmployee(institutionId,actor.id);
  const where={institutionId,employeeProfileId:employee.id};
  const [items,total]=await Promise.all([
    prisma.employeeAppraisal.findMany({where,include:{cycle:{select:{name:true,periodStart:true,periodEnd:true,dueDate:true}},kpis:true},orderBy:{createdAt:"desc"},skip:pagination.skip,take:pagination.take}),
    prisma.employeeAppraisal.count({where}),
  ]);
  return {items,total};
}
export async function listAppraisals(institutionId:string,pagination:PaginationParams,filters:{status?:string;reviewerId?:string;employeeProfileId?:string}){
  const where={
    institutionId,
    ...(filters.status?{status:filters.status}:{}),
    ...(filters.reviewerId?{reviewerId:filters.reviewerId}:{}),
    ...(filters.employeeProfileId?{employeeProfileId:filters.employeeProfileId}:{}),
  };
  const [items,total]=await Promise.all([
    prisma.employeeAppraisal.findMany({
      where,include:{
        cycle:{select:{name:true,periodStart:true,periodEnd:true,dueDate:true}},
        employeeProfile:{select:{id:true,employeeCode:true,designation:true,user:{select:{firstName:true,lastName:true}},department:{select:{name:true}}}},
        reviewer:{select:{id:true,firstName:true,lastName:true}},kpis:true,
      },
      orderBy:[{status:"asc"},{createdAt:"desc"}],skip:pagination.skip,take:pagination.take,
    }),
    prisma.employeeAppraisal.count({where}),
  ]);
  return {items,total};
}
export async function submitSelfAssessment(
  institutionId:string,actor:AuthenticatedUser,id:string,
  input:{selfSummary:string;kpis:Array<{kpiId:string;selfRating:number}>},meta:Meta,
){
  if(!input.selfSummary.trim())throw new AppError("Self-assessment summary is required",422);
  if(!input.kpis.length)throw new AppError("Provide a self-rating for each appraisal KPI",422);
  if(input.kpis.some(kpi=>!Number.isInteger(kpi.selfRating)||kpi.selfRating<1||kpi.selfRating>5))throw new AppError("Self-ratings must be whole numbers from 1 to 5",422);
  const employee=await getOwnEmployee(institutionId,actor.id);
  const appraisal=await prisma.$transaction(async tx=>{
    const existing=await tx.employeeAppraisal.findFirst({where:{id,institutionId,employeeProfileId:employee.id},include:{kpis:true}});
    if(!existing)throw new AppError("Appraisal not found",404);
    if(!canTransitionAppraisal(existing.status,"SELF_SUBMITTED"))throw new AppError("Appraisal is not open for self-assessment",409);
    if(input.kpis.length!==existing.kpis.length||input.kpis.some(item=>!existing.kpis.some(kpi=>kpi.id===item.kpiId)))throw new AppError("Self-rating list must include every KPI exactly once",422);
    const changed=await tx.employeeAppraisal.updateMany({where:{id,institutionId,employeeProfileId:employee.id,status:"DRAFT"},data:{selfSummary:input.selfSummary.trim(),status:"SELF_SUBMITTED",submittedAt:new Date()}});
    if(changed.count!==1)throw new AppError("Appraisal changed concurrently; refresh and retry",409);
    for(const item of input.kpis)await tx.employeeAppraisalKpi.updateMany({where:{id:item.kpiId,institutionId,appraisalId:id},data:{selfRating:item.selfRating}});
    return tx.employeeAppraisal.findFirstOrThrow({where:{id,institutionId},include:{kpis:true}});
  });
  await recordAuditLog({institutionId,userId:actor.id,action:"hr.appraisal.self_submitted",entityType:"EmployeeAppraisal",entityId:id,metadata:{kpiCount:input.kpis.length},...meta});
  return appraisal;
}
export async function reviewAppraisal(
  institutionId:string,actor:AuthenticatedUser,id:string,
  input:{managerSummary:string;kpis:Array<{kpiId:string;reviewerRating:number;reviewerComment?:string}>},meta:Meta,
){
  if(!input.managerSummary.trim())throw new AppError("Manager review summary is required",422);
  if(!input.kpis.length||input.kpis.some(kpi=>!Number.isInteger(kpi.reviewerRating)||kpi.reviewerRating<1||kpi.reviewerRating>5))throw new AppError("Provide reviewer ratings from 1 to 5 for each KPI",422);
  const appraisal=await prisma.$transaction(async tx=>{
    const existing=await tx.employeeAppraisal.findFirst({where:{id,institutionId},include:{kpis:true}});
    if(!existing)throw new AppError("Appraisal not found",404);
    if(existing.reviewerId!==actor.id)throw new AppError("Only the assigned reviewer can submit this appraisal review",403);
    if(!canTransitionAppraisal(existing.status,"REVIEWED"))throw new AppError("Only submitted appraisals can be reviewed",409);
    if(input.kpis.length!==existing.kpis.length||input.kpis.some(item=>!existing.kpis.some(kpi=>kpi.id===item.kpiId)))throw new AppError("Reviewer ratings must include every KPI exactly once",422);
    const score=calculateWeightedAppraisalScore(input.kpis.map(item=>{
      const kpi=existing.kpis.find(row=>row.id===item.kpiId)!;
      return {weightPercent:kpi.weightPercent.toNumber(),reviewerRating:item.reviewerRating};
    }));
    const changed=await tx.employeeAppraisal.updateMany({
      where:{id,institutionId,reviewerId:actor.id,status:"SELF_SUBMITTED"},
      data:{status:"REVIEWED",managerSummary:input.managerSummary.trim(),overallScore:money(score),reviewedById:actor.id,reviewedAt:new Date()},
    });
    if(changed.count!==1)throw new AppError("Appraisal changed concurrently; refresh and retry",409);
    for(const item of input.kpis)await tx.employeeAppraisalKpi.updateMany({
      where:{id:item.kpiId,institutionId,appraisalId:id},
      data:{reviewerRating:item.reviewerRating,reviewerComment:item.reviewerComment?.trim()||null},
    });
    return tx.employeeAppraisal.findFirstOrThrow({where:{id,institutionId},include:{kpis:true}});
  });
  await recordAuditLog({institutionId,userId:actor.id,action:"hr.appraisal.reviewed",entityType:"EmployeeAppraisal",entityId:id,metadata:{overallScore:appraisal.overallScore?.toString()},...meta});
  return appraisal;
}
export async function acknowledgeAppraisal(institutionId:string,actor:AuthenticatedUser,id:string,note:string|undefined,meta:Meta){
  const employee=await getOwnEmployee(institutionId,actor.id);
  const changed=await prisma.employeeAppraisal.updateMany({
    where:{id,institutionId,employeeProfileId:employee.id,status:"REVIEWED"},
    data:{status:"ACKNOWLEDGED",acknowledgedAt:new Date(),employeeAckNote:note?.trim()||null},
  });
  if(changed.count!==1)throw new AppError("Reviewed appraisal not found or already acknowledged",409);
  const appraisal=await prisma.employeeAppraisal.findFirstOrThrow({where:{id,institutionId},include:{kpis:true}});
  await recordAuditLog({institutionId,userId:actor.id,action:"hr.appraisal.acknowledged",entityType:"EmployeeAppraisal",entityId:id,metadata:{status:appraisal.status},...meta});
  return appraisal;
}

// Faculty workload planning
export async function createWorkloadPlan(
  institutionId:string,actor:AuthenticatedUser,
  input:{employeeProfileId:string;periodStart:string;periodEnd:string;teachingHours:number;labHours:number;researchHours:number;mentoringHours:number;administrativeHours:number;notes?:string},meta:Meta,
){
  dateRange(input.periodStart,input.periodEnd);
  await getEmployee(institutionId,input.employeeProfileId);
  const values=[input.teachingHours,input.labHours,input.researchHours,input.mentoringHours,input.administrativeHours];
  if(values.some(value=>!Number.isFinite(value)||value<0||value>168))throw new AppError("Each weekly workload component must be between 0 and 168 hours",422);
  if(values.reduce((sum,value)=>sum+value,0)>168)throw new AppError("Combined weekly workload cannot exceed 168 hours",422);
  const overlap=await prisma.employeeWorkloadPlan.findFirst({
    where:{institutionId,employeeProfileId:input.employeeProfileId,status:"APPROVED",periodStart:{lte:dateOnly(input.periodEnd)},periodEnd:{gte:dateOnly(input.periodStart)}},
    select:{id:true},
  });
  if(overlap)throw new AppError("An approved workload plan already overlaps this employee and period",409);
  const plan=await prisma.employeeWorkloadPlan.create({
    data:{
      institutionId,employeeProfileId:input.employeeProfileId,
      periodStart:dateOnly(input.periodStart),periodEnd:dateOnly(input.periodEnd),
      teachingHours:money(input.teachingHours),labHours:money(input.labHours),researchHours:money(input.researchHours),
      mentoringHours:money(input.mentoringHours),administrativeHours:money(input.administrativeHours),
      notes:input.notes?.trim()||null,status:"DRAFT",createdById:actor.id,
    },
  });
  await recordAuditLog({institutionId,userId:actor.id,action:"hr.workload.plan.created",entityType:"EmployeeWorkloadPlan",entityId:plan.id,metadata:{employeeProfileId:input.employeeProfileId,periodStart:input.periodStart,periodEnd:input.periodEnd},...meta});
  return plan;
}
export async function listWorkloadPlans(institutionId:string,pagination:PaginationParams,employeeProfileId?:string){
  const where={institutionId,...(employeeProfileId?{employeeProfileId}:{})};
  const [items,total]=await Promise.all([
    prisma.employeeWorkloadPlan.findMany({
      where,include:{employeeProfile:{select:{id:true,employeeCode:true,designation:true,user:{select:{firstName:true,lastName:true}},department:{select:{name:true}}}}},
      orderBy:[{periodStart:"desc"},{createdAt:"desc"}],skip:pagination.skip,take:pagination.take,
    }),
    prisma.employeeWorkloadPlan.count({where}),
  ]);
  return {items,total};
}
export async function listOwnWorkloadPlans(institutionId:string,actor:AuthenticatedUser,pagination:PaginationParams){
  const employee=await getOwnEmployee(institutionId,actor.id);
  return listWorkloadPlans(institutionId,pagination,employee.id);
}
export async function approveWorkloadPlan(institutionId:string,actor:AuthenticatedUser,id:string,meta:Meta){
  const existing=await prisma.employeeWorkloadPlan.findFirst({where:{id,institutionId},select:{id:true,status:true,updatedAt:true}});
  if(!existing)throw new AppError("Workload plan not found",404);
  if(!canTransitionWorkload(existing.status,"APPROVED"))throw new AppError("Only draft workload plans can be approved",409);
  const changed=await prisma.employeeWorkloadPlan.updateMany({where:{id,institutionId,status:"DRAFT",updatedAt:existing.updatedAt},data:{status:"APPROVED",approvedById:actor.id,approvedAt:new Date()}});
  if(changed.count!==1)throw new AppError("Workload plan changed concurrently; refresh and retry",409);
  const plan=await prisma.employeeWorkloadPlan.findFirstOrThrow({where:{id,institutionId}});
  await recordAuditLog({institutionId,userId:actor.id,action:"hr.workload.plan.approved",entityType:"EmployeeWorkloadPlan",entityId:id,metadata:{status:plan.status},...meta});
  return plan;
}

// Benefits and insurance records. Policy numbers are masked before storage.
export async function createBenefitEnrollment(
  institutionId:string,actor:AuthenticatedUser,
  input:{employeeProfileId:string;benefitType:string;provider:string;planName:string;maskedPolicyReference?:string;coverageAmount?:number;annualPremium?:number;currency:string;effectiveFrom:string;effectiveTo?:string;notes?:string},
  meta:Meta,
){
  dateRange(input.effectiveFrom,input.effectiveTo??input.effectiveFrom);
  await getEmployee(institutionId,input.employeeProfileId);
  if(!input.provider.trim()||!input.planName.trim())throw new AppError("Provider and plan name are required",422);
  if(input.maskedPolicyReference&&/[0-9]{6,}/.test(input.maskedPolicyReference.replace(/\*/g,"")))throw new AppError("Enter only a masked policy reference, not a full policy number",422);
  if(input.coverageAmount!==undefined&&(!Number.isFinite(input.coverageAmount)||input.coverageAmount<0))throw new AppError("Coverage amount cannot be negative",422);
  if(input.annualPremium!==undefined&&(!Number.isFinite(input.annualPremium)||input.annualPremium<0))throw new AppError("Annual premium cannot be negative",422);
  const enrollment=await prisma.employeeBenefitEnrollment.create({
    data:{
      institutionId,employeeProfileId:input.employeeProfileId,benefitType:input.benefitType,
      provider:input.provider.trim(),planName:input.planName.trim(),maskedPolicyReference:input.maskedPolicyReference?.trim()||null,
      coverageAmount:input.coverageAmount===undefined?null:money(input.coverageAmount),
      annualPremium:input.annualPremium===undefined?null:money(input.annualPremium),currency:input.currency,
      effectiveFrom:dateOnly(input.effectiveFrom),effectiveTo:input.effectiveTo?dateOnly(input.effectiveTo):null,
      status:"ACTIVE",notes:input.notes?.trim()||null,createdById:actor.id,
    },
  });
  await recordAuditLog({institutionId,userId:actor.id,action:"hr.benefit.enrollment.created",entityType:"EmployeeBenefitEnrollment",entityId:enrollment.id,metadata:{employeeProfileId:input.employeeProfileId,benefitType:enrollment.benefitType,provider:enrollment.provider},...meta});
  return enrollment;
}
export async function listBenefits(institutionId:string,pagination:PaginationParams,employeeProfileId?:string){
  const where={institutionId,...(employeeProfileId?{employeeProfileId}:{})};
  const [items,total]=await Promise.all([
    prisma.employeeBenefitEnrollment.findMany({
      where,include:{employeeProfile:{select:{id:true,employeeCode:true,designation:true,user:{select:{firstName:true,lastName:true}},department:{select:{name:true}}}}},
      orderBy:[{effectiveFrom:"desc"},{createdAt:"desc"}],skip:pagination.skip,take:pagination.take,
    }),
    prisma.employeeBenefitEnrollment.count({where}),
  ]);
  return {items,total};
}
export async function listOwnBenefits(institutionId:string,actor:AuthenticatedUser,pagination:PaginationParams){
  const employee=await getOwnEmployee(institutionId,actor.id);
  return listBenefits(institutionId,pagination,employee.id);
}
export async function updateBenefitStatus(institutionId:string,actor:AuthenticatedUser,id:string,status:"EXPIRED"|"TERMINATED",meta:Meta){
  const existing=await prisma.employeeBenefitEnrollment.findFirst({where:{id,institutionId},select:{id:true,status:true,employeeProfileId:true}});
  if(!existing)throw new AppError("Employee benefit enrollment not found",404);
  if(!canTransitionBenefit(existing.status,status))throw new AppError("Invalid benefit enrollment status transition",409);
  const changed=await prisma.employeeBenefitEnrollment.updateMany({where:{id,institutionId,status:existing.status},data:{status,effectiveTo:new Date()}});
  if(changed.count!==1)throw new AppError("Benefit enrollment changed concurrently; refresh and retry",409);
  const enrollment=await prisma.employeeBenefitEnrollment.findFirstOrThrow({where:{id,institutionId}});
  await recordAuditLog({institutionId,userId:actor.id,action:"hr.benefit.enrollment.status",entityType:"EmployeeBenefitEnrollment",entityId:id,metadata:{employeeProfileId:existing.employeeProfileId,from:existing.status,to:status},...meta});
  return enrollment;
}
