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
import * as service from "../services/accreditation.service";
import {
 actionCreateSchema,actionUpdateSchema,accreditationListQuery,criterionCreateSchema,deadlineCreateSchema,
 deadlineStatusSchema,evidenceCreateSchema,evidenceStatusSchema,frameworkCreateSchema,frameworkStatusSchema,
 indicatorCreateSchema,indicatorStatusSchema,submissionCreateSchema,submissionUpdateSchema,
} from "../validators/accreditation.validators";
const router=Router();
router.use(authenticate,requireFeature("obe"));
router.get("/dashboard",authorize("accreditation.read"),asyncHandler(async(req,res)=>sendOk(res,await service.accreditationDashboard(requireInstitution(req)))));
router.get("/frameworks",authorize("accreditation.read"),asyncHandler(async(req,res)=>sendOk(res,await service.listFrameworks(requireInstitution(req)))));
router.post("/frameworks",authorize("accreditation.manage"),validateBody(frameworkCreateSchema),asyncHandler(async(req,res)=>sendOk(res,await service.createFramework(requireInstitution(req),requireAuthenticatedUser(req),req.body,auditMeta(req)),201)));
router.patch("/frameworks/:id/status",authorize("accreditation.manage"),validateParams(idParams),validateBody(frameworkStatusSchema),asyncHandler(async(req,res)=>sendOk(res,await service.updateFrameworkStatus(requireInstitution(req),requireAuthenticatedUser(req),req.params.id,req.body.status,auditMeta(req)))));
router.get("/frameworks/:id/criteria",authorize("accreditation.read"),validateParams(idParams),asyncHandler(async(req,res)=>sendOk(res,await service.listCriteria(requireInstitution(req),req.params.id))));
router.post("/frameworks/:id/criteria",authorize("accreditation.manage"),validateParams(idParams),validateBody(criterionCreateSchema),asyncHandler(async(req,res)=>sendOk(res,await service.createCriterion(requireInstitution(req),requireAuthenticatedUser(req),req.params.id,req.body,auditMeta(req)),201)));
router.get("/criteria/:id/evidence",authorize("accreditation.evidence.read"),validateParams(idParams),validateQuery(accreditationListQuery),asyncHandler(async(req,res)=>{const p=parsePagination(req);const r=await service.listEvidence(requireInstitution(req),req.params.id,p);sendPage(res,r.items,r.total,p);}));
router.post("/criteria/:id/evidence",authorize("accreditation.evidence.manage"),validateParams(idParams),validateBody(evidenceCreateSchema),asyncHandler(async(req,res)=>sendOk(res,await service.createEvidence(requireInstitution(req),requireAuthenticatedUser(req),req.params.id,req.body,auditMeta(req)),201)));
router.patch("/evidence/:id/status",authorize("accreditation.review"),validateParams(idParams),validateBody(evidenceStatusSchema),asyncHandler(async(req,res)=>sendOk(res,await service.changeEvidenceStatus(requireInstitution(req),requireAuthenticatedUser(req),req.params.id,req.body,auditMeta(req)))));
router.get("/action-reports",authorize("accreditation.read"),validateQuery(accreditationListQuery),asyncHandler(async(req,res)=>{const p=parsePagination(req);const r=await service.listActionReports(requireInstitution(req),p,{status:typeof req.query.status==="string"?req.query.status:undefined,criterionId:typeof req.query.criterionId==="string"?req.query.criterionId:undefined});sendPage(res,r.items,r.total,p);}));
router.post("/criteria/:id/action-reports",authorize("accreditation.atr.manage"),validateParams(idParams),validateBody(actionCreateSchema),asyncHandler(async(req,res)=>sendOk(res,await service.createActionReport(requireInstitution(req),requireAuthenticatedUser(req),req.params.id,req.body,auditMeta(req)),201)));
router.patch("/action-reports/:id",authorize("accreditation.atr.manage"),validateParams(idParams),validateBody(actionUpdateSchema),asyncHandler(async(req,res)=>sendOk(res,await service.updateActionReport(requireInstitution(req),requireAuthenticatedUser(req),req.params.id,req.body,auditMeta(req)))));
router.get("/deadlines",authorize("accreditation.read"),validateQuery(accreditationListQuery),asyncHandler(async(req,res)=>{const p=parsePagination(req);const r=await service.listDeadlines(requireInstitution(req),p);sendPage(res,r.items,r.total,p);}));
router.post("/deadlines",authorize("accreditation.manage"),validateBody(deadlineCreateSchema),asyncHandler(async(req,res)=>sendOk(res,await service.createDeadline(requireInstitution(req),requireAuthenticatedUser(req),req.body,auditMeta(req)),201)));
router.patch("/deadlines/:id/status",authorize("accreditation.manage"),validateParams(idParams),validateBody(deadlineStatusSchema),asyncHandler(async(req,res)=>sendOk(res,await service.updateDeadline(requireInstitution(req),requireAuthenticatedUser(req),req.params.id,req.body.status,auditMeta(req)))));
router.get("/indicators",authorize("accreditation.read"),validateQuery(accreditationListQuery),asyncHandler(async(req,res)=>{const p=parsePagination(req);const r=await service.listIndicators(requireInstitution(req),p,{criterionId:typeof req.query.criterionId==="string"?req.query.criterionId:undefined,departmentId:typeof req.query.departmentId==="string"?req.query.departmentId:undefined});sendPage(res,r.items,r.total,p);}));
router.post("/indicators",authorize("accreditation.manage"),validateBody(indicatorCreateSchema),asyncHandler(async(req,res)=>sendOk(res,await service.createIndicator(requireInstitution(req),requireAuthenticatedUser(req),req.body,auditMeta(req)),201)));
router.patch("/indicators/:id/status",authorize("accreditation.review"),validateParams(idParams),validateBody(indicatorStatusSchema),asyncHandler(async(req,res)=>sendOk(res,await service.verifyIndicator(requireInstitution(req),requireAuthenticatedUser(req),req.params.id,req.body.status,auditMeta(req)))));
router.get("/submissions",authorize("accreditation.reports.manage"),validateQuery(accreditationListQuery),asyncHandler(async(req,res)=>{const p=parsePagination(req);const r=await service.listSubmissions(requireInstitution(req),p);sendPage(res,r.items,r.total,p);}));
router.get("/submissions/:id/export",authorize("accreditation.reports.manage"),validateParams(idParams),asyncHandler(async(req,res)=>{
 const report=await service.buildSubmissionExport(requireInstitution(req),req.params.id);
 res.setHeader("Content-Type","application/json; charset=utf-8");
 res.setHeader("Content-Disposition",`attachment; filename="accreditation-${req.params.id}.json"`);
 res.status(200).json(report);
}));

router.get("/submissions/:id/export.xlsx",authorize("accreditation.reports.manage"),validateParams(idParams),asyncHandler(async(req,res)=>{
 const report=await service.buildSubmissionWorkbook(requireInstitution(req),req.params.id);
 res.setHeader("Content-Type","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
 res.setHeader("Content-Disposition", 'attachment; filename="'+report.filename+'"');
 res.status(200).send(report.buffer);
}));
router.post("/submissions",authorize("accreditation.reports.manage"),validateBody(submissionCreateSchema),asyncHandler(async(req,res)=>sendOk(res,await service.createSubmission(requireInstitution(req),requireAuthenticatedUser(req),req.body,auditMeta(req)),201)));
router.patch("/submissions/:id",authorize("accreditation.reports.manage"),validateParams(idParams),validateBody(submissionUpdateSchema),asyncHandler(async(req,res)=>sendOk(res,await service.updateSubmission(requireInstitution(req),requireAuthenticatedUser(req),req.params.id,req.body,auditMeta(req)))));
export default router;
