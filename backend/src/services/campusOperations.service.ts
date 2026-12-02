import { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma";
import { AppError } from "../middleware/errorHandler";
import { AuthenticatedUser } from "../types/auth";
import { recordAuditLog } from "./audit.service";

type Meta={ipAddress?:string;userAgent?:string};
const dateOnly=(v:string)=>{const d=new Date(v+"T00:00:00.000Z");if(!/^\d{4}-\d{2}-\d{2}$/.test(v)||Number.isNaN(d.getTime())||d.toISOString().slice(0,10)!==v)throw new AppError("Use a valid YYYY-MM-DD date",422);return d;};
async function event(tx:Prisma.TransactionClient, input:{institutionId:string;module:string;entityType:string;entityId:string;action:string;fromStatus?:string|null;toStatus?:string|null;actorId:string;note?:string}) {
 await tx.institutionalOperationEvent.create({data:{institutionId:input.institutionId,module:input.module,entityType:input.entityType,entityId:input.entityId,action:input.action,fromStatus:input.fromStatus??null,toStatus:input.toStatus??null,actorId:input.actorId,note:input.note??null}});
}
async function assertStudent(institutionId:string,studentId:string) {
 const row=await prisma.studentProfile.findFirst({where:{institutionId,userId:studentId},select:{userId:true,gender:true}});
 if(!row)throw new AppError("Student profile not found in this institution",404);
 return row;
}

export async function listHostelBuildings(institutionId:string) {
 return prisma.hostelBuilding.findMany({where:{institutionId,isActive:true},include:{rooms:true},orderBy:{name:"asc"}});
}
export async function createHostelBuilding(institutionId:string,actor:AuthenticatedUser,input:{code:string;name:string;genderPolicy?:string;address?:string},meta:Meta) {
 const row=await prisma.hostelBuilding.create({data:{institutionId,code:input.code.trim().toUpperCase(),name:input.name.trim(),genderPolicy:input.genderPolicy??"ANY",address:input.address?.trim()||null,createdById:actor.id}});
 await recordAuditLog({institutionId,userId:actor.id,action:"hostel.building.created",entityType:"HostelBuilding",entityId:row.id,metadata:{code:row.code},...meta});
 return row;
}
export async function createHostelRoom(institutionId:string,actor:AuthenticatedUser,input:{buildingId:string;roomNumber:string;capacity:number;roomType?:string;feePerTerm?:string}) {
 const building=await prisma.hostelBuilding.findFirst({where:{id:input.buildingId,institutionId,isActive:true}});
 if(!building)throw new AppError("Hostel building not found",404);
 if(!Number.isInteger(input.capacity)||input.capacity<1||input.capacity>100)throw new AppError("Room capacity must be from 1 to 100",422);
 const fee=input.feePerTerm?new Prisma.Decimal(input.feePerTerm):null;
 if(fee&&(!fee.isFinite()||fee.lt(0)))throw new AppError("Hostel fee must be nonnegative",422);
 const row=await prisma.hostelRoom.create({data:{institutionId,buildingId:building.id,roomNumber:input.roomNumber.trim().toUpperCase(),capacity:input.capacity,roomType:input.roomType??"STANDARD",feePerTerm:fee}});
 await recordAuditLog({institutionId,userId:actor.id,action:"hostel.room.created",entityType:"HostelRoom",entityId:row.id,metadata:{roomNumber:row.roomNumber,buildingId:building.id,capacity:row.capacity}});
 return row;
}
export async function allocateHostelBed(institutionId:string,actor:AuthenticatedUser,input:{roomId:string;studentId:string;bedNumber?:string;startDate:string;endDate?:string},meta:Meta) {
 const student=await assertStudent(institutionId,input.studentId);
 const start=dateOnly(input.startDate),end=input.endDate?dateOnly(input.endDate):null;
 if(end&&end<start)throw new AppError("Allocation end date must not precede its start date",422);
 const buildingRoom=await prisma.hostelRoom.findFirst({where:{id:input.roomId,institutionId},include:{building:true}});
 if(!buildingRoom||!buildingRoom.building.isActive)throw new AppError("Available hostel room not found",404);
 if(buildingRoom.building.genderPolicy!=="ANY"&&student.gender&&buildingRoom.building.genderPolicy!==student.gender)throw new AppError("Student does not match the hostel building's gender allocation policy",403);
 const result=await prisma.$transaction(async tx=>{
  const active=await tx.hostelAllocation.findFirst({where:{institutionId,studentId:input.studentId,status:"ACTIVE"}});
  if(active)throw new AppError("Student already has an active hostel allocation",409);
  const updated=await tx.hostelRoom.updateMany({where:{id:input.roomId,institutionId,occupiedBeds:{lt:buildingRoom.capacity},status:{in:["AVAILABLE","PARTIAL"]}},data:{occupiedBeds:{increment:1}}});
  if(updated.count!==1)throw new AppError("Room is full or no longer available",409);
  const roomNow=await tx.hostelRoom.findFirstOrThrow({where:{id:input.roomId,institutionId}});
  await tx.hostelRoom.update({where:{id:input.roomId},data:{status:roomNow.occupiedBeds>=roomNow.capacity?"FULL":"PARTIAL"}});
  const allocation=await tx.hostelAllocation.create({data:{institutionId,roomId:input.roomId,studentId:input.studentId,bedNumber:input.bedNumber?.trim()||null,startDate:start,endDate:end,status:"ACTIVE",allocatedById:actor.id}});
  await event(tx,{institutionId,module:"hostel",entityType:"HostelAllocation",entityId:allocation.id,action:"ALLOCATED",toStatus:"ACTIVE",actorId:actor.id,note:"Hostel bed allocated"});
  return allocation;
 });
 await recordAuditLog({institutionId,userId:actor.id,action:"hostel.allocation.created",entityType:"HostelAllocation",entityId:result.id,metadata:{studentId:input.studentId,roomId:input.roomId},...meta});
 return result;
}
export async function releaseHostelBed(institutionId:string,actor:AuthenticatedUser,id:string,note:string,meta:Meta) {
 const existing=await prisma.hostelAllocation.findFirst({where:{id,institutionId,status:"ACTIVE"}});
 if(!existing)throw new AppError("Active hostel allocation not found",404);
 const result=await prisma.$transaction(async tx=>{
  const changed=await tx.hostelAllocation.updateMany({where:{id,institutionId,status:"ACTIVE",updatedAt:existing.updatedAt},data:{status:"RELEASED",endDate:new Date(new Date().toISOString().slice(0,10)+"T00:00:00.000Z")}});
  if(changed.count!==1)throw new AppError("Allocation changed concurrently",409);
  const roomChanged=await tx.hostelRoom.updateMany({where:{id:existing.roomId,institutionId,occupiedBeds:{gt:0}},data:{occupiedBeds:{decrement:1}}});
  if(roomChanged.count!==1)throw new AppError("Room occupancy was already cleared or is inconsistent",409);
  const room=await tx.hostelRoom.findFirstOrThrow({where:{id:existing.roomId,institutionId}});
  await tx.hostelRoom.update({where:{id:room.id},data:{status:room.occupiedBeds===0?"AVAILABLE":"PARTIAL"}});
  await event(tx,{institutionId,module:"hostel",entityType:"HostelAllocation",entityId:id,action:"RELEASED",fromStatus:"ACTIVE",toStatus:"RELEASED",actorId:actor.id,note});
  return tx.hostelAllocation.findFirstOrThrow({where:{id,institutionId}});
 });
 await recordAuditLog({institutionId,userId:actor.id,action:"hostel.allocation.released",entityType:"HostelAllocation",entityId:id,metadata:{note},...meta});
 return result;
}
export async function listTransport(institutionId:string) {
 const [vehicles,routes,assignments]=await Promise.all([
  prisma.transportVehicle.findMany({where:{institutionId},orderBy:{registrationNumber:"asc"}}),
  prisma.transportRoute.findMany({where:{institutionId,isActive:true},orderBy:{routeCode:"asc"}}),
  prisma.studentTransportAssignment.findMany({where:{institutionId,status:"ACTIVE"},orderBy:{createdAt:"desc"},take:500}),
 ]);
 return {vehicles,routes,assignments};
}
export async function createVehicle(institutionId:string,actor:AuthenticatedUser,input:{registrationNumber:string;vehicleType:string;seatingCapacity:number;permitExpiry?:string;insuranceExpiry?:string;fitnessExpiry?:string},meta:Meta) {
 if(!Number.isInteger(input.seatingCapacity)||input.seatingCapacity<1||input.seatingCapacity>300)throw new AppError("Vehicle seating capacity must be from 1 to 300",422);
 const row=await prisma.transportVehicle.create({data:{
  institutionId,registrationNumber:input.registrationNumber.trim().toUpperCase(),vehicleType:input.vehicleType.trim(),
  seatingCapacity:input.seatingCapacity,permitExpiry:input.permitExpiry?dateOnly(input.permitExpiry):null,
  insuranceExpiry:input.insuranceExpiry?dateOnly(input.insuranceExpiry):null,
  fitnessExpiry:input.fitnessExpiry?dateOnly(input.fitnessExpiry):null,createdById:actor.id,
 }});
 await recordAuditLog({institutionId,userId:actor.id,action:"transport.vehicle.created",entityType:"TransportVehicle",entityId:row.id,metadata:{registrationNumber:row.registrationNumber},...meta});
 return row;
}
export async function createTransportRoute(institutionId:string,actor:AuthenticatedUser,input:{routeCode:string;name:string;startPoint:string;endPoint:string;feePerTerm?:string}) {
 const fee=input.feePerTerm?new Prisma.Decimal(input.feePerTerm):null;
 if(fee&&(!fee.isFinite()||fee.lt(0)))throw new AppError("Route fee must be nonnegative",422);
 const row=await prisma.transportRoute.create({data:{institutionId,routeCode:input.routeCode.trim().toUpperCase(),name:input.name.trim(),startPoint:input.startPoint.trim(),endPoint:input.endPoint.trim(),feePerTerm:fee,createdById:actor.id}});
 await recordAuditLog({institutionId,userId:actor.id,action:"transport.route.created",entityType:"TransportRoute",entityId:row.id,metadata:{routeCode:row.routeCode}});
 return row;
}
export async function assignTransport(institutionId:string,actor:AuthenticatedUser,input:{studentId:string;routeId:string;vehicleId?:string;pickupPoint:string;dropPoint:string;startDate:string;endDate?:string},meta:Meta) {
 await assertStudent(institutionId,input.studentId);
 const start=dateOnly(input.startDate),end=input.endDate?dateOnly(input.endDate):null;
 if(end&&end<start)throw new AppError("Transport assignment end date must follow start date",422);
 const route=await prisma.transportRoute.findFirst({where:{id:input.routeId,institutionId,isActive:true}});
 if(!route)throw new AppError("Active transport route not found",404);
 if(input.vehicleId){
  const vehicle=await prisma.transportVehicle.findFirst({where:{id:input.vehicleId,institutionId,status:"ACTIVE"}});
  if(!vehicle)throw new AppError("Active transport vehicle not found",404);
  const assigned=await prisma.studentTransportAssignment.count({where:{institutionId,vehicleId:vehicle.id,status:"ACTIVE"}});
  if(assigned>=vehicle.seatingCapacity)throw new AppError("Vehicle has reached its seating capacity",409);
 }
 const row=await prisma.$transaction(async tx=>{
  const existing=await tx.studentTransportAssignment.findFirst({where:{institutionId,studentId:input.studentId,status:"ACTIVE"}});
  if(existing)throw new AppError("Student already has an active transport assignment",409);
  if(input.vehicleId){
   const vehicle=await tx.transportVehicle.findFirst({where:{id:input.vehicleId,institutionId,status:"ACTIVE"}});
   if(!vehicle)throw new AppError("Active transport vehicle not found",404);
   const assigned=await tx.studentTransportAssignment.count({where:{institutionId,vehicleId:vehicle.id,status:"ACTIVE"}});
   if(assigned>=vehicle.seatingCapacity)throw new AppError("Vehicle has reached its seating capacity",409);
  }
  return tx.studentTransportAssignment.create({data:{institutionId,studentId:input.studentId,routeId:route.id,vehicleId:input.vehicleId??null,pickupPoint:input.pickupPoint.trim(),dropPoint:input.dropPoint.trim(),startDate:start,endDate:end,status:"ACTIVE",assignedById:actor.id}});
 },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
 await recordAuditLog({institutionId,userId:actor.id,action:"transport.student.assigned",entityType:"StudentTransportAssignment",entityId:row.id,metadata:{studentId:input.studentId,routeId:route.id,vehicleId:input.vehicleId},...meta});
 return row;
}
export async function issueVisitorPass(institutionId:string,actor:AuthenticatedUser,input:{passNumber:string;visitorName:string;organization?:string;phone:string;email?:string;purpose:string;hostUserId?:string;expectedAt?:string;identityLast4?:string},meta:Meta) {
 if(input.hostUserId){const host=await prisma.user.findFirst({where:{id:input.hostUserId,institutionId,isActive:true,deletedAt:null},select:{id:true}});if(!host)throw new AppError("Host user not found in this institution",404);}
 if(input.identityLast4&&!/^\d{4}$/.test(input.identityLast4))throw new AppError("Store only the last four identity digits",422);
 const row=await prisma.visitorPass.create({data:{
  institutionId,passNumber:input.passNumber.trim().toUpperCase(),visitorName:input.visitorName.trim(),
  organization:input.organization?.trim()||null,phone:input.phone.trim(),email:input.email?.trim()||null,
  purpose:input.purpose.trim(),hostUserId:input.hostUserId??null,expectedAt:input.expectedAt?new Date(input.expectedAt):null,
  identityLast4:input.identityLast4??null,issuedById:actor.id,status:"EXPECTED",
 }});
 await recordAuditLog({institutionId,userId:actor.id,action:"security.visitor.pass.issued",entityType:"VisitorPass",entityId:row.id,metadata:{passNumber:row.passNumber,hostUserId:row.hostUserId},...meta});
 return row;
}
export async function updateVisitorPass(institutionId:string,actor:AuthenticatedUser,id:string,action:"CHECK_IN"|"CHECK_OUT"|"CANCEL",note?:string,meta:Meta={}){
 const row=await prisma.visitorPass.findFirst({where:{id,institutionId}});
 if(!row)throw new AppError("Visitor pass not found",404);
 const transition={CHECK_IN:{from:"EXPECTED",to:"CHECKED_IN"},CHECK_OUT:{from:"CHECKED_IN",to:"CHECKED_OUT"},CANCEL:{from:"EXPECTED",to:"CANCELLED"}}[action];
 if(row.status!==transition.from)throw new AppError("Invalid visitor pass state transition",409);
 const data=action==="CHECK_IN"?{status:transition.to,checkInAt:new Date()}:action==="CHECK_OUT"?{status:transition.to,checkOutAt:new Date()}:{status:transition.to};
 const changed=await prisma.visitorPass.updateMany({where:{id,institutionId,status:transition.from,updatedAt:row.updatedAt},data});
 if(changed.count!==1)throw new AppError("Visitor pass changed concurrently",409);
 await recordAuditLog({institutionId,userId:actor.id,action:"security.visitor."+action.toLowerCase(),entityType:"VisitorPass",entityId:id,metadata:{note},...meta});
 return prisma.visitorPass.findFirstOrThrow({where:{id,institutionId}});
}
export async function createFacilityAsset(institutionId:string,actor:AuthenticatedUser,input:{assetTag:string;name:string;category:string;location?:string;purchaseDate?:string;warrantyUntil?:string},meta:Meta) {
 const row=await prisma.facilityAsset.create({data:{institutionId,assetTag:input.assetTag.trim().toUpperCase(),name:input.name.trim(),category:input.category.trim(),location:input.location?.trim()||null,purchaseDate:input.purchaseDate?dateOnly(input.purchaseDate):null,warrantyUntil:input.warrantyUntil?dateOnly(input.warrantyUntil):null,createdById:actor.id}});
 await recordAuditLog({institutionId,userId:actor.id,action:"facilities.asset.created",entityType:"FacilityAsset",entityId:row.id,metadata:{assetTag:row.assetTag},...meta});
 return row;
}
export async function createWorkOrder(institutionId:string,actor:AuthenticatedUser,input:{ticketNumber:string;assetId?:string;title:string;description:string;priority?:"LOW"|"NORMAL"|"HIGH"|"URGENT";dueAt?:string},meta:Meta) {
 if(input.assetId){const asset=await prisma.facilityAsset.findFirst({where:{id:input.assetId,institutionId,status:"ACTIVE"}});if(!asset)throw new AppError("Facility asset not found or inactive",404);}
 const row=await prisma.facilityWorkOrder.create({data:{institutionId,ticketNumber:input.ticketNumber.trim().toUpperCase(),assetId:input.assetId??null,title:input.title.trim(),description:input.description.trim(),priority:input.priority??"NORMAL",status:"OPEN",requestedById:actor.id,dueAt:input.dueAt?new Date(input.dueAt):null}});
 await recordAuditLog({institutionId,userId:actor.id,action:"facilities.work_order.created",entityType:"FacilityWorkOrder",entityId:row.id,metadata:{ticketNumber:row.ticketNumber,priority:row.priority},...meta});
 return row;
}
export async function updateWorkOrder(institutionId:string,actor:AuthenticatedUser,id:string,input:{status:"IN_PROGRESS"|"RESOLVED"|"CLOSED";assignedToId?:string;resolutionNote?:string},meta:Meta){
 const row=await prisma.facilityWorkOrder.findFirst({where:{id,institutionId}});
 if(!row)throw new AppError("Facility work order not found",404);
 const allowed:Record<string,string[]>={OPEN:["IN_PROGRESS","CLOSED"],IN_PROGRESS:["RESOLVED","CLOSED"],RESOLVED:["CLOSED"]};
 if(!allowed[row.status]?.includes(input.status))throw new AppError("Invalid work-order status transition",409);
 if(input.assignedToId){const u=await prisma.user.findFirst({where:{id:input.assignedToId,institutionId,isActive:true,deletedAt:null},select:{id:true}});if(!u)throw new AppError("Assigned user must be active in this institution",422);}
 if(input.status==="RESOLVED"&&!input.resolutionNote?.trim())throw new AppError("Resolution note is required",422);
 const changed=await prisma.facilityWorkOrder.updateMany({where:{id,institutionId,status:row.status,updatedAt:row.updatedAt},data:{
  status:input.status,assignedToId:input.assignedToId, resolutionNote:input.resolutionNote?.trim(),
  closedAt:["RESOLVED","CLOSED"].includes(input.status)?new Date():null,
 }});
 if(changed.count!==1)throw new AppError("Work order changed concurrently",409);
 await recordAuditLog({institutionId,userId:actor.id,action:"facilities.work_order.updated",entityType:"FacilityWorkOrder",entityId:id,metadata:{from:row.status,to:input.status},...meta});
 return prisma.facilityWorkOrder.findFirstOrThrow({where:{id,institutionId}});
}
