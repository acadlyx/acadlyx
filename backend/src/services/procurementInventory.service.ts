import { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma";
import { AppError } from "../middleware/errorHandler";
import { AuthenticatedUser } from "../types/auth";
import { recordAuditLog } from "./audit.service";
import { postProcurementGoodsReceipt } from "./accountingIntegration.service";

type Meta = { ipAddress?: string; userAgent?: string };
type RequisitionLineInput = { description:string; itemId?:string; quantity:string; estimatedUnitCost:string; accountId:string; notes?:string };
type PurchaseLineInput = { description:string; itemId?:string; accountId:string; quantity:string; unitCost:string };
const decimal = (value:string|number) => new Prisma.Decimal(value);
const money = (value:Prisma.Decimal) => value.toDecimalPlaces(2);
const dateOnly = (value:string) => {
  const d = new Date(value+"T00:00:00.000Z");
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||Number.isNaN(d.getTime())||d.toISOString().slice(0,10)!==value) throw new AppError("Use a valid YYYY-MM-DD date",422);
  return d;
};
async function operationEvent(tx:Prisma.TransactionClient,input:{
 institutionId:string;module:string;entityType:string;entityId:string;action:string;
 fromStatus?:string|null;toStatus?:string|null;actorId?:string|null;note?:string|null;
}) {
 await tx.institutionalOperationEvent.create({data:{
  institutionId:input.institutionId,module:input.module,entityType:input.entityType,entityId:input.entityId,
  action:input.action,fromStatus:input.fromStatus??null,toStatus:input.toStatus??null,
  actorId:input.actorId??null,note:input.note??null,
 }});
}
async function assertExpenseAccount(institutionId:string,accountId:string) {
 const row=await prisma.accountingAccount.findFirst({where:{id:accountId,institutionId,isActive:true,accountType:"EXPENSE"},select:{id:true}});
 if(!row)throw new AppError("Purchase allocation must use an active expense account in this institution",422);
}
async function assertItem(institutionId:string,itemId?:string) {
 if(!itemId)return;
 const item=await prisma.inventoryItem.findFirst({where:{id:itemId,institutionId,isActive:true},select:{id:true}});
 if(!item)throw new AppError("Inventory item was not found in this institution",404);
}
async function assertActiveStore(institutionId:string,storeId:string) {
 const store=await prisma.inventoryStore.findFirst({where:{id:storeId,institutionId,isActive:true},select:{id:true}});
 if(!store)throw new AppError("Inventory store is not active in this institution",404);
}
async function assertPurchaseBudget(tx:Prisma.TransactionClient,institutionId:string,orderDate:Date,lines:PurchaseLineInput[]) {
 const budgets=await tx.institutionBudget.findMany({
  where:{institutionId,status:"ACTIVE",startDate:{lte:orderDate},endDate:{gte:orderDate}},
  include:{lines:true},
 });
 const byAccount=new Map<string,{allocated:Prisma.Decimal;reserve:Prisma.Decimal;startDate:Date;endDate:Date}>();
 for(const budget of budgets)for(const line of budget.lines){
  const curr=byAccount.get(line.accountId);
  if(curr)throw new AppError("Overlapping active budget allocations exist for the same account; resolve the budget setup before purchasing",409);
  byAccount.set(line.accountId,{allocated:line.allocatedAmount,reserve:line.reserveAmount,startDate:budget.startDate,endDate:budget.endDate});
 }
 const totals=new Map<string,Prisma.Decimal>();
 for(const line of lines) totals.set(line.accountId,(totals.get(line.accountId)??new Prisma.Decimal(0)).plus(decimal(line.quantity).mul(line.unitCost)));
 for(const [accountId,requested] of totals){
  const budget=byAccount.get(accountId);
  if(!budget)throw new AppError("No active approved budget allocation exists for one or more purchase accounts",409);
  const [actual,openOrderLines]=await Promise.all([
   tx.accountingJournalLine.aggregate({
    where:{institutionId,accountId,journalEntry:{status:"POSTED",entryDate:{gte:budget.startDate,lte:budget.endDate}}},
    _sum:{debit:true,credit:true},
   }),
   tx.purchaseOrderLine.findMany({
    where:{institutionId,accountId,purchaseOrder:{status:{in:["APPROVED","ISSUED","PARTIALLY_RECEIVED"]},orderDate:{gte:budget.startDate,lte:budget.endDate}}},
    select:{quantityOrdered:true,quantityReceived:true,unitCost:true},
   }),
  ]);
  const actualSpend=new Prisma.Decimal(actual._sum.debit??0).minus(actual._sum.credit??0);
  const committedSpend=openOrderLines.reduce((sum,line)=>sum.plus(line.quantityOrdered.minus(line.quantityReceived).mul(line.unitCost)),new Prisma.Decimal(0));
  const available=budget.allocated.minus(budget.reserve).minus(actualSpend).minus(committedSpend);
  if(requested.gt(available))throw new AppError("Purchase order exceeds available budget for account "+accountId,409);
 }
}


export async function listVendors(institutionId:string,filters:{search?:string;status?:string}={}) {
 return prisma.vendor.findMany({
  where:{institutionId,...(filters.status?{status:filters.status}:{}),...(filters.search?{OR:[{name:{contains:filters.search,mode:"insensitive"}},{vendorCode:{contains:filters.search,mode:"insensitive"}}]}:{})},
  orderBy:{name:"asc"},take:200,
 });
}
export async function createVendor(institutionId:string,actor:AuthenticatedUser,input:{
 vendorCode:string;name:string;contactName?:string;email?:string;phone?:string;taxRegistration?:string;address?:string;
},meta:Meta) {
 const vendor=await prisma.vendor.create({data:{
  institutionId,vendorCode:input.vendorCode.trim().toUpperCase(),name:input.name.trim(),
  contactName:input.contactName?.trim()||null,email:input.email?.trim().toLowerCase()||null,
  phone:input.phone?.trim()||null,taxRegistration:input.taxRegistration?.trim()||null,
  address:input.address?.trim()||null,createdById:actor.id,
 }});
 await recordAuditLog({institutionId,userId:actor.id,action:"procurement.vendor.created",entityType:"Vendor",entityId:vendor.id,metadata:{vendorCode:vendor.vendorCode},...meta});
 return vendor;
}
export async function createRequisition(institutionId:string,actor:AuthenticatedUser,input:{
 requestNumber:string;title:string;purpose:string;departmentName?:string;requiredBy?:string;lines:RequisitionLineInput[];
},meta:Meta) {
 if(!input.lines.length||input.lines.length>100)throw new AppError("A requisition needs 1 to 100 lines",422);
 const lines=[] as Array<{description:string;itemId?:string;quantity:Prisma.Decimal;estimatedUnitCost:Prisma.Decimal;accountId:string;notes?:string}>;
 let total=new Prisma.Decimal(0);
 for(const line of input.lines){
  const qty=decimal(line.quantity),cost=decimal(line.estimatedUnitCost);
  if(!qty.isFinite()||qty.lte(0)||!cost.isFinite()||cost.lt(0))throw new AppError("Requisition quantities must be positive and costs nonnegative",422);
  await assertExpenseAccount(institutionId,line.accountId);await assertItem(institutionId,line.itemId);
  total=total.plus(qty.mul(cost));
  lines.push({description:line.description.trim(),itemId:line.itemId,quantity:qty,estimatedUnitCost:cost,accountId:line.accountId,notes:line.notes});
 }
 try{
  const req=await prisma.$transaction(async tx=>{
   const row=await tx.purchaseRequisition.create({data:{
    institutionId,requestNumber:input.requestNumber.trim().toUpperCase(),title:input.title.trim(),
    purpose:input.purpose.trim(),departmentName:input.departmentName?.trim()||null,
    requiredBy:input.requiredBy?dateOnly(input.requiredBy):null,status:"DRAFT",estimatedTotal:money(total),
    requestedById:actor.id,lines:{create:lines.map(line=>({...line,institutionId}))},
   }});
   await operationEvent(tx,{institutionId,module:"procurement",entityType:"PurchaseRequisition",entityId:row.id,action:"CREATED",toStatus:"DRAFT",actorId:actor.id,note:"Purchase requisition drafted"});
   return row;
  });
  await recordAuditLog({institutionId,userId:actor.id,action:"procurement.requisition.created",entityType:"PurchaseRequisition",entityId:req.id,metadata:{requestNumber:req.requestNumber,total:total.toFixed(2)},...meta});
  return req;
 }catch(e){if(e instanceof Prisma.PrismaClientKnownRequestError&&e.code==="P2002")throw new AppError("Requisition number already exists",409);throw e;}
}
export async function listRequisitions(institutionId:string,filters:{status?:string}={}) {
 return prisma.purchaseRequisition.findMany({where:{institutionId,...(filters.status?{status:filters.status}:{})},include:{lines:true},orderBy:{createdAt:"desc"},take:200});
}
export async function submitRequisition(institutionId:string,actor:AuthenticatedUser,id:string,note:string,meta:Meta) {
 const existing=await prisma.purchaseRequisition.findFirst({where:{id,institutionId},include:{lines:true}});
 if(!existing)throw new AppError("Requisition not found",404);
 if(existing.status!=="DRAFT"&&existing.status!=="RETURNED")throw new AppError("Only a draft or returned requisition can be submitted",409);
 if(existing.requestedById!==actor.id)throw new AppError("Only the requester can submit this requisition",403);
 if(!note.trim())throw new AppError("Submission note is required",422);
 const row=await prisma.$transaction(async tx=>{
  const changed=await tx.purchaseRequisition.updateMany({where:{id,institutionId,status:existing.status,updatedAt:existing.updatedAt},data:{status:"PENDING_APPROVAL",submittedAt:new Date()}});
  if(changed.count!==1)throw new AppError("Requisition changed concurrently; refresh",409);
  await operationEvent(tx,{institutionId,module:"procurement",entityType:"PurchaseRequisition",entityId:id,action:"SUBMITTED",fromStatus:existing.status,toStatus:"PENDING_APPROVAL",actorId:actor.id,note});
  return tx.purchaseRequisition.findFirstOrThrow({where:{id,institutionId},include:{lines:true}});
 });
 await recordAuditLog({institutionId,userId:actor.id,action:"procurement.requisition.submitted",entityType:"PurchaseRequisition",entityId:id,metadata:{note},...meta});
 return row;
}
export async function reviewRequisition(institutionId:string,actor:AuthenticatedUser,id:string,input:{decision:"APPROVED"|"RETURNED"|"REJECTED";note:string},meta:Meta) {
 const existing=await prisma.purchaseRequisition.findFirst({where:{id,institutionId}});
 if(!existing)throw new AppError("Requisition not found",404);
 if(existing.status!=="PENDING_APPROVAL")throw new AppError("Only submitted requisitions can be reviewed",409);
 if(existing.requestedById===actor.id)throw new AppError("The requester cannot review their own requisition",403);
 if(!input.note.trim())throw new AppError("Review note is required",422);
 const row=await prisma.$transaction(async tx=>{
  const changed=await tx.purchaseRequisition.updateMany({where:{id,institutionId,status:"PENDING_APPROVAL",updatedAt:existing.updatedAt},data:{status:input.decision,reviewedById:actor.id,reviewedAt:new Date(),reviewNote:input.note.trim()}});
  if(changed.count!==1)throw new AppError("Requisition state changed concurrently",409);
  await operationEvent(tx,{institutionId,module:"procurement",entityType:"PurchaseRequisition",entityId:id,action:"REVIEWED",fromStatus:"PENDING_APPROVAL",toStatus:input.decision,actorId:actor.id,note:input.note});
  return tx.purchaseRequisition.findFirstOrThrow({where:{id,institutionId},include:{lines:true}});
 });
 await recordAuditLog({institutionId,userId:actor.id,action:"procurement.requisition.reviewed",entityType:"PurchaseRequisition",entityId:id,metadata:{decision:input.decision},...meta});
 return row;
}
export async function createPurchaseOrder(institutionId:string,actor:AuthenticatedUser,input:{
 poNumber:string;vendorId:string;requisitionId:string;orderDate:string;expectedDate?:string;taxAmount?:string;terms?:string;
},meta:Meta) {
 const [vendor,requisition]=await Promise.all([
  prisma.vendor.findFirst({where:{id:input.vendorId,institutionId,status:"ACTIVE"}}),
  prisma.purchaseRequisition.findFirst({where:{id:input.requisitionId,institutionId,status:"APPROVED"},include:{lines:true}}),
 ]);
 if(!vendor)throw new AppError("Vendor not found or inactive in this institution",404);
 if(!requisition)throw new AppError("An approved requisition is required before creating a purchase order",409);
 if(requisition.requestedById===actor.id)throw new AppError("Requester cannot create and approve their own procurement cycle",403);
 if(!requisition.lines.length)throw new AppError("Requisition has no purchase lines",409);
 const orderDate=dateOnly(input.orderDate);
 const lines:PurchaseLineInput[]=requisition.lines.map(line=>({
  description:line.description,itemId:line.itemId??undefined,accountId:line.accountId??"",
  quantity:line.quantity.toString(),unitCost:line.estimatedUnitCost.toFixed(2),
 }));
 if(lines.some(l=>!l.accountId))throw new AppError("Every procurement line must map to a budget expense account",422);
 const subtotal=lines.reduce((s,l)=>s.plus(decimal(l.quantity).mul(l.unitCost)),new Prisma.Decimal(0));
 const tax=decimal(input.taxAmount??"0");
 if(!tax.isFinite()||tax.lt(0))throw new AppError("Tax must be a nonnegative amount",422);
 const row=await prisma.$transaction(async tx=>{
  await assertPurchaseBudget(tx,institutionId,orderDate,lines);
  const po=await tx.purchaseOrder.create({data:{
   institutionId,poNumber:input.poNumber.trim().toUpperCase(),vendorId:vendor.id,requisitionId:requisition.id,
   orderDate,expectedDate:input.expectedDate?dateOnly(input.expectedDate):null,
   subtotal:money(subtotal),taxAmount:money(tax),totalAmount:money(subtotal.plus(tax)),
   status:"DRAFT",terms:input.terms?.trim()||null,createdById:actor.id,
   lines:{create:lines.map(line=>({institutionId,itemId:line.itemId??null,accountId:line.accountId,description:line.description,quantityOrdered:decimal(line.quantity),quantityReceived:new Prisma.Decimal(0),unitCost:decimal(line.unitCost),lineTotal:money(decimal(line.quantity).mul(line.unitCost))}))},
  }});
  await operationEvent(tx,{institutionId,module:"procurement",entityType:"PurchaseOrder",entityId:po.id,action:"CREATED",toStatus:"DRAFT",actorId:actor.id,note:"Draft purchase order created"});
  return po;
 });
 await recordAuditLog({institutionId,userId:actor.id,action:"procurement.purchase_order.created",entityType:"PurchaseOrder",entityId:row.id,metadata:{poNumber:row.poNumber,total:row.totalAmount.toString(),requisitionId:requisition.id},...meta});
 return row;
}

export async function listPurchaseOrders(institutionId:string,filters:{status?:string}={}) {
 return prisma.purchaseOrder.findMany({
  where:{institutionId,...(filters.status?{status:filters.status}:{})},
  include:{vendor:{select:{id:true,vendorCode:true,name:true}},lines:true,receipts:{select:{id:true,receiptNumber:true,receivedAt:true}}},
  orderBy:{orderDate:"desc"},take:300,
 });
}

export async function approvePurchaseOrder(institutionId:string,actor:AuthenticatedUser,id:string,note:string,meta:Meta) {
 const po=await prisma.purchaseOrder.findFirst({where:{id,institutionId},include:{lines:true}});
 if(!po)throw new AppError("Purchase order not found",404);
 if(po.status!=="DRAFT")throw new AppError("Only draft purchase orders can be approved",409);
 if(po.createdById===actor.id)throw new AppError("Purchase order creator cannot approve their own order",403);
 if(!note.trim())throw new AppError("Approval note is required",422);
 const updated=await prisma.$transaction(async tx=>{
  const budgetLines=po.lines.map(line=>({description:line.description,itemId:line.itemId??undefined,accountId:line.accountId??"",quantity:line.quantityOrdered.toString(),unitCost:line.unitCost.toString()}));
  if(budgetLines.some(line=>!line.accountId))throw new AppError("Every purchase order line must map to an expense budget account",422);
  await assertPurchaseBudget(tx,institutionId,po.orderDate,budgetLines);
  const changed=await tx.purchaseOrder.updateMany({where:{id,institutionId,status:"DRAFT",updatedAt:po.updatedAt},data:{status:"APPROVED",approvedById:actor.id,approvedAt:new Date()}});
  if(changed.count!==1)throw new AppError("Purchase order changed concurrently",409);
  await operationEvent(tx,{institutionId,module:"procurement",entityType:"PurchaseOrder",entityId:id,action:"APPROVED",fromStatus:"DRAFT",toStatus:"APPROVED",actorId:actor.id,note});
  return tx.purchaseOrder.findFirstOrThrow({where:{id,institutionId},include:{lines:true}});
 });
 await recordAuditLog({institutionId,userId:actor.id,action:"procurement.purchase_order.approved",entityType:"PurchaseOrder",entityId:id,metadata:{note},...meta});
 return updated;
}
export async function issuePurchaseOrder(institutionId:string,actor:AuthenticatedUser,id:string,note:string,meta:Meta) {
 const po=await prisma.purchaseOrder.findFirst({where:{id,institutionId},include:{lines:true}});
 if(!po)throw new AppError("Purchase order not found",404);
 if(po.status!=="APPROVED")throw new AppError("Only approved purchase orders can be issued",409);
 if(po.approvedById===actor.id)throw new AppError("Approver cannot issue the same purchase order",403);
 const updated=await prisma.$transaction(async tx=>{
  const changed=await tx.purchaseOrder.updateMany({where:{id,institutionId,status:"APPROVED",updatedAt:po.updatedAt},data:{status:"ISSUED",issuedAt:new Date()}});
  if(changed.count!==1)throw new AppError("Purchase order changed concurrently",409);
  await operationEvent(tx,{institutionId,module:"procurement",entityType:"PurchaseOrder",entityId:id,action:"ISSUED",fromStatus:"APPROVED",toStatus:"ISSUED",actorId:actor.id,note});
  return tx.purchaseOrder.findFirstOrThrow({where:{id,institutionId},include:{lines:true}});
 });
 await recordAuditLog({institutionId,userId:actor.id,action:"procurement.purchase_order.issued",entityType:"PurchaseOrder",entityId:id,metadata:{note},...meta});
 return updated;
}

export async function receiveGoods(institutionId:string,actor:AuthenticatedUser,input:{
 receiptNumber:string;purchaseOrderId:string;storeId:string;reference?:string;note?:string;
 lines:Array<{purchaseOrderLineId:string;quantityReceived:string}>;
},meta:Meta) {
 await assertActiveStore(institutionId,input.storeId);
 if(!input.lines.length||input.lines.length>200)throw new AppError("A goods receipt needs 1 to 200 lines",422);
 const created=await prisma.$transaction(async tx=>{
  const po=await tx.purchaseOrder.findFirst({where:{id:input.purchaseOrderId,institutionId},include:{lines:true}});
  if(!po||!["ISSUED","PARTIALLY_RECEIVED"].includes(po.status))throw new AppError("Goods can only be received against an issued purchase order",409);
  const byId=new Map(po.lines.map(line=>[line.id,line]));
  const receiptLines=[];
  const ledgerLines:Array<{accountId:string;amount:string;description:string}>=[];
  for(const inputLine of input.lines){
   const line=byId.get(inputLine.purchaseOrderLineId);
   if(!line)throw new AppError("Purchase order line not found",404);
   const qty=decimal(inputLine.quantityReceived);
   if(!qty.isFinite()||qty.lte(0))throw new AppError("Received quantity must be positive",422);
   if(qty.gt(line.quantityOrdered.minus(line.quantityReceived)))throw new AppError("Received quantity exceeds the outstanding purchase order quantity",409);
   if(!line.itemId)throw new AppError("Goods receipt line requires a mapped inventory item",422);
   const updated=await tx.purchaseOrderLine.updateMany({where:{id:line.id,institutionId,purchaseOrderId:po.id,quantityReceived:line.quantityReceived},data:{quantityReceived:line.quantityReceived.plus(qty)}});
   if(updated.count!==1)throw new AppError("Purchase order line changed concurrently",409);
   receiptLines.push({institutionId,purchaseOrderLineId:line.id,itemId:line.itemId,storeId:input.storeId,quantityReceived:qty,unitCost:line.unitCost});
   if(!line.accountId)throw new AppError("Purchase order line is missing its budget expense account mapping",422);
   ledgerLines.push({accountId:line.accountId,amount:qty.mul(line.unitCost).toFixed(2),description:line.description});
   await tx.inventoryStock.upsert({
    where:{institutionId_itemId_storeId:{institutionId,itemId:line.itemId,storeId:input.storeId}},
    create:{institutionId,itemId:line.itemId,storeId:input.storeId,quantityOnHand:qty},
    update:{quantityOnHand:{increment:qty}},
   });
   await tx.inventoryMovement.create({data:{
    institutionId,itemId:line.itemId,storeId:input.storeId,movementType:"RECEIPT",
    quantity:qty,unitCost:line.unitCost,referenceType:"GOODS_RECEIPT",referenceId:input.receiptNumber,
    note:input.note?.trim()||"Purchase order goods received",createdById:actor.id,
   }});
  }
  const receipt=await tx.goodsReceipt.create({data:{
   institutionId,receiptNumber:input.receiptNumber.trim().toUpperCase(),purchaseOrderId:po.id,
   receivedById:actor.id,reference:input.reference?.trim()||null,note:input.note?.trim()||null,
   lines:{create:receiptLines},
  }});
  await postProcurementGoodsReceipt(tx,{
   institutionId,actorId:actor.id,receiptId:receipt.id,receiptNumber:receipt.receiptNumber,
   eventDate:receipt.receivedAt,lines:ledgerLines,
  });
  const refreshed=await tx.purchaseOrderLine.findMany({where:{institutionId,purchaseOrderId:po.id},select:{quantityOrdered:true,quantityReceived:true}});
  const complete=refreshed.every(line=>line.quantityReceived.gte(line.quantityOrdered));
  const toStatus=complete?"RECEIVED":"PARTIALLY_RECEIVED";
  const poChanged=await tx.purchaseOrder.updateMany({where:{id:po.id,institutionId,status:po.status},data:{status:toStatus}});
  if(poChanged.count!==1)throw new AppError("Purchase order state changed concurrently; receipt was not committed",409);
  await operationEvent(tx,{institutionId,module:"procurement",entityType:"GoodsReceipt",entityId:receipt.id,action:"RECEIVED",fromStatus:po.status,toStatus,actorId:actor.id,note:input.note});
  return receipt;
 });
 await recordAuditLog({institutionId,userId:actor.id,action:"procurement.goods_received",entityType:"GoodsReceipt",entityId:created.id,metadata:{purchaseOrderId:input.purchaseOrderId,lineCount:input.lines.length},...meta});
 return created;
}

export async function listInventory(institutionId:string,filters:{storeId?:string;category?:string;search?:string}={}) {
 const items=await prisma.inventoryItem.findMany({
  where:{institutionId,isActive:true,...(filters.category?{category:filters.category}:{}),...(filters.search?{OR:[{name:{contains:filters.search,mode:"insensitive"}},{sku:{contains:filters.search,mode:"insensitive"}}]}:{})},
  include:{stocks:{where:filters.storeId?{storeId:filters.storeId}:{},include:{store:{select:{id:true,code:true,name:true}}}}},
  orderBy:{name:"asc"},take:500,
 });
 return items.map(item=>({...item,totalOnHand:item.stocks.reduce((sum,s)=>sum.plus(s.quantityOnHand),new Prisma.Decimal(0)).toString()}));
}
export async function createInventoryStore(institutionId:string,actor:AuthenticatedUser,input:{code:string;name:string;location?:string}) {
 return prisma.inventoryStore.create({data:{institutionId,code:input.code.trim().toUpperCase(),name:input.name.trim(),location:input.location?.trim()||null,createdById:actor.id}});
}
export async function createInventoryItem(institutionId:string,actor:AuthenticatedUser,input:{sku:string;name:string;category:string;unit:string;reorderLevel:string;description?:string}) {
 const reorder=decimal(input.reorderLevel);
 if(!reorder.isFinite()||reorder.lt(0))throw new AppError("Reorder level must be nonnegative",422);
 return prisma.inventoryItem.create({data:{institutionId,sku:input.sku.trim().toUpperCase(),name:input.name.trim(),category:input.category.trim(),unit:input.unit.trim().toUpperCase(),reorderLevel:reorder,description:input.description?.trim()||null,createdById:actor.id}});
}
export async function moveInventory(institutionId:string,actor:AuthenticatedUser,input:{
 itemId:string;storeId:string;movementType:"ISSUE"|"ADJUSTMENT_IN"|"ADJUSTMENT_OUT";quantity:string;unitCost?:string;referenceType?:string;referenceId?:string;note?:string;
}) {
 await assertItem(institutionId,input.itemId);await assertActiveStore(institutionId,input.storeId);
 const qty=decimal(input.quantity),cost=input.unitCost?decimal(input.unitCost):null;
 if(!qty.isFinite()||qty.lte(0)||cost&&(!cost.isFinite()||cost.lt(0)))throw new AppError("Movement quantity must be positive and unit cost nonnegative",422);
 return prisma.$transaction(async tx=>{
  const key={institutionId,itemId:input.itemId,storeId:input.storeId};
  if(input.movementType==="ADJUSTMENT_IN"){
   await tx.inventoryStock.upsert({where:{institutionId_itemId_storeId:key},create:{...key,quantityOnHand:qty},update:{quantityOnHand:{increment:qty}}});
  }else{
   const stock=await tx.inventoryStock.findFirst({where:key});
   if(!stock||stock.quantityOnHand.lt(qty))throw new AppError("Insufficient inventory stock",409);
   const changed=await tx.inventoryStock.updateMany({where:{id:stock.id,institutionId,quantityOnHand:{gte:qty}},data:{quantityOnHand:{decrement:qty}}});
   if(changed.count!==1)throw new AppError("Stock changed concurrently; refresh and retry",409);
  }
  const movement=await tx.inventoryMovement.create({data:{
   ...key,movementType:input.movementType,quantity:qty,unitCost:cost,
   referenceType:input.referenceType??null,referenceId:input.referenceId??null,
   note:input.note?.trim()||null,createdById:actor.id,
  }});
  await operationEvent(tx,{institutionId,module:"inventory",entityType:"InventoryItem",entityId:input.itemId,action:input.movementType,actorId:actor.id,note:input.note});
  return movement;
 });
}
