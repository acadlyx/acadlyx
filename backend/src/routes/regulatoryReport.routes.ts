import {Router} from "express";
import {authenticate} from "../middleware/authenticate";
import {authorize} from "../middleware/authorize";
import {requireFeature} from "../middleware/requireFeature";
import {validateBody,validateParams,validateQuery} from "../middleware/validate";
import {asyncHandler} from "../utils/asyncHandler";
import {auditMeta,sendOk,sendPage} from "../utils/http";
import {parsePagination} from "../utils/pagination";
import {requireAuthenticatedUser,requireInstitution} from "../utils/requireInstitution";
import {idParams} from "../validators/common";
import * as service from "../services/regulatoryReport.service";
import {regulatoryAttachmentSchema,regulatoryCreateSchema,regulatoryListQuery,regulatoryRevisionSchema,regulatorySubmissionSchema,regulatoryTemplateSchema} from "../validators/regulatoryReport.validators";
const router=Router();
router.use(authenticate,requireFeature("obe"));
router.get("/",authorize("regulatory.read"),validateQuery(regulatoryListQuery),asyncHandler(async(req,res)=>{
 const p=parsePagination(req);
 const r=await service.listRegulatoryReports(requireInstitution(req),p,{reportType:typeof req.query.reportType==="string"?req.query.reportType:undefined,reportingPeriod:typeof req.query.reportingPeriod==="string"?req.query.reportingPeriod:undefined,status:typeof req.query.status==="string"?req.query.status:undefined});
 sendPage(res,r.items,r.total,p);
}));
router.post("/",authorize("regulatory.manage"),validateBody(regulatoryCreateSchema),asyncHandler(async(req,res)=>sendOk(res,await service.createRegulatoryReport(requireInstitution(req),requireAuthenticatedUser(req),req.body,auditMeta(req)),201)));
router.get("/:id/attachments",authorize("regulatory.read"),validateParams(idParams),asyncHandler(async(req,res)=>
 sendOk(res,await service.listRegulatoryAttachments(requireInstitution(req),req.params.id))
));
router.post("/:id/attachments",authorize("regulatory.manage"),validateParams(idParams),validateBody(regulatoryAttachmentSchema),asyncHandler(async(req,res)=>
 sendOk(res,await service.attachRegulatoryFile(requireInstitution(req),requireAuthenticatedUser(req),req.params.id,req.body,auditMeta(req)),201)
));
router.post("/:id/revise",authorize("regulatory.manage"),validateParams(idParams),validateBody(regulatoryRevisionSchema),asyncHandler(async(req,res)=>sendOk(res,await service.reviseRegulatoryReport(requireInstitution(req),requireAuthenticatedUser(req),req.params.id,req.body,auditMeta(req)),201)));
router.post("/:id/confirm-template",authorize("regulatory.validate"),validateParams(idParams),validateBody(regulatoryTemplateSchema),asyncHandler(async(req,res)=>sendOk(res,await service.confirmRegulatoryTemplate(requireInstitution(req),requireAuthenticatedUser(req),req.params.id,req.body,auditMeta(req)))));
router.post("/:id/validate",authorize("regulatory.validate"),validateParams(idParams),asyncHandler(async(req,res)=>sendOk(res,await service.validateRegulatoryReport(requireInstitution(req),requireAuthenticatedUser(req),req.params.id,auditMeta(req)))));
router.patch("/:id/submission",authorize("regulatory.submit"),validateParams(idParams),validateBody(regulatorySubmissionSchema),asyncHandler(async(req,res)=>sendOk(res,await service.updateRegulatorySubmission(requireInstitution(req),requireAuthenticatedUser(req),req.params.id,req.body,auditMeta(req)))));
router.get("/:id/export.xlsx",authorize("regulatory.read"),validateParams(idParams),asyncHandler(async(req,res)=>{
 const report=await service.buildRegulatoryReportWorkbook(requireInstitution(req),req.params.id);
 res.setHeader("Content-Type","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
 res.setHeader("Content-Disposition", 'attachment; filename="'+report.filename+'"');
 res.status(200).send(report.buffer);
}));
router.get("/:id/events",authorize("regulatory.read"),validateParams(idParams),validateQuery(regulatoryListQuery),asyncHandler(async(req,res)=>{const p=parsePagination(req);const r=await service.listRegulatoryEvents(requireInstitution(req),req.params.id,p);sendPage(res,r.items,r.total,p);}));
export default router;
