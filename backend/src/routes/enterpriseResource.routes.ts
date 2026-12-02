import { Router } from "express";
import { authenticate } from "../middleware/authenticate";
import { asyncHandler } from "../utils/asyncHandler";
import { auditMeta, sendOk, sendPage } from "../utils/http";
import { parsePagination } from "../utils/pagination";
import { requireAuthenticatedUser, requireInstitution } from "../utils/requireInstitution";
import { AppError } from "../middleware/errorHandler";
import * as service from "../services/ecosystemResource.service";

const router=Router();
router.use(authenticate);

function bodyOf(req: { body?: unknown }): Record<string,unknown> {
  if(!req.body || typeof req.body!=="object" || Array.isArray(req.body)) throw new AppError("A JSON object body is required",422);
  return req.body as Record<string,unknown>;
}


 // Domain-specific operations stay ahead of the generic resource routes.
 router.post("/bank-accounts/:id/import-statement",asyncHandler(async(req,res)=>{
  const body=bodyOf(req);
  if(!Array.isArray(body.lines)) throw new AppError("lines must be an array",422);
  const result=await service.importBankStatementLines(requireInstitution(req),requireAuthenticatedUser(req),req.params.id,body.lines as Record<string,unknown>[],auditMeta(req));
  sendOk(res,result,201);
 }));
 router.post("/bank-reconciliations/:id/reconcile",asyncHandler(async(req,res)=>{
  const result=await service.reconcileBankAccount(requireInstitution(req),requireAuthenticatedUser(req),req.params.id,auditMeta(req));
  sendOk(res,result);
 }));
 router.get("/rfqs/:id/quotations/compare",asyncHandler(async(req,res)=>{
  const result=await service.compareVendorQuotations(requireInstitution(req),requireAuthenticatedUser(req),req.params.id);
  sendOk(res,result);
 }));
 router.get("/vehicle-tracking/live",asyncHandler(async(req,res)=>{
  const result=await service.getLiveVehicleLocations(requireInstitution(req),requireAuthenticatedUser(req));
  sendOk(res,result);
 }));
 router.get("/inventory/expiring",asyncHandler(async(req,res)=>{
  const days=req.query.days===undefined?90:Number(req.query.days);
  const result=await service.listExpiringInventoryBatches(requireInstitution(req),requireAuthenticatedUser(req),days);
  sendOk(res,result);
 }));
 router.get("/scholarship-disbursements/utilization",asyncHandler(async(req,res)=>{
  const result=await service.scholarshipDisbursementUtilization(requireInstitution(req),requireAuthenticatedUser(req));
  sendOk(res,result);
 }));

router.get("/:resource",asyncHandler(async(req,res)=>{
 const result=await service.listEnterpriseResource(
   requireInstitution(req),requireAuthenticatedUser(req),req.params.resource,parsePagination(req),
   req.query as Record<string,unknown>
 );
 sendPage(res,result.items,result.total,parsePagination(req));
}));

router.post("/:resource",asyncHandler(async(req,res)=>{
 const result=await service.createEnterpriseResource(
   requireInstitution(req),requireAuthenticatedUser(req),req.params.resource,bodyOf(req),auditMeta(req)
 );
 sendOk(res,result,201);
}));

router.patch("/:resource/:id",asyncHandler(async(req,res)=>{
 const result=await service.updateEnterpriseResource(
   requireInstitution(req),requireAuthenticatedUser(req),req.params.resource,req.params.id,bodyOf(req),auditMeta(req)
 );
 sendOk(res,result);
}));

router.post("/:resource/:id/transition",asyncHandler(async(req,res)=>{
 const body=bodyOf(req);
 if(typeof body.status!=="string"||!body.status.trim()) throw new AppError("status is required",422);
 const result=await service.transitionEnterpriseResource(
   requireInstitution(req),requireAuthenticatedUser(req),req.params.resource,req.params.id,body.status,
   typeof body.note==="string"?body.note:undefined,auditMeta(req)
 );
 sendOk(res,result);
}));

export default router;
