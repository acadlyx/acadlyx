import {Router} from "express";
import {z} from "zod";
import {authenticate} from "../middleware/authenticate";
import {authorize} from "../middleware/authorize";
import {requireFeature} from "../middleware/requireFeature";
import {validateBody,validateParams,validateQuery} from "../middleware/validate";
import {asyncHandler} from "../utils/asyncHandler";
import {auditMeta,sendOk,sendPage} from "../utils/http";
import {parsePagination} from "../utils/pagination";
import {requireAuthenticatedUser,requireInstitution} from "../utils/requireInstitution";
import {idParams} from "../validators/common";
import * as service from "../services/hrPeopleDevelopment.service";
import {
  appraisalAcknowledgeSchema,appraisalCreateSchema,appraisalCycleCreateSchema,appraisalCycleStatusSchema,
  appraisalListQuery,appraisalReviewSchema,appraisalSubmitSchema,benefitCreateSchema,benefitListQuery,
  benefitStatusSchema,trainingEnrollmentQuery,trainingEnrollmentUpdateSchema,trainingProgramCreateSchema,
  workloadCreateSchema,workloadListQuery,
} from "../validators/hrPeopleDevelopment.validators";

const router=Router();
router.use(authenticate,requireFeature("hr"));

router.get("/training/programs",authorize("hr.training.read"),asyncHandler(async(req,res)=>sendOk(res,await service.listTrainingPrograms(requireInstitution(req)))));
router.get("/training/available",authorize("hr.training.self"),asyncHandler(async(req,res)=>sendOk(res,await service.listAvailableTrainingPrograms(requireInstitution(req)))));
router.post("/training/programs",authorize("hr.training.manage"),validateBody(trainingProgramCreateSchema),asyncHandler(async(req,res)=>sendOk(res,await service.createTrainingProgram(requireInstitution(req),requireAuthenticatedUser(req),req.body,auditMeta(req)),201)));
router.patch("/training/programs/:id/status",authorize("hr.training.manage"),validateParams(idParams),validateBody(appraisalCycleStatusSchema.omit({status:true}).extend({status:z.enum(["PUBLISHED","CLOSED","CANCELLED"])})),asyncHandler(async(req,res)=>sendOk(res,await service.changeTrainingProgramStatus(requireInstitution(req),requireAuthenticatedUser(req),req.params.id,req.body.status,auditMeta(req)))));
router.get("/training/me",authorize("hr.training.self"),validateQuery(trainingEnrollmentQuery),asyncHandler(async(req,res)=>{
 const pagination=parsePagination(req);const result=await service.listOwnTrainingEnrollments(requireInstitution(req),requireAuthenticatedUser(req),pagination);sendPage(res,result.items,result.total,pagination);
}));
router.post("/training/programs/:id/enroll",authorize("hr.training.self"),validateParams(idParams),asyncHandler(async(req,res)=>sendOk(res,await service.enrollOwnInTraining(requireInstitution(req),requireAuthenticatedUser(req),req.params.id,auditMeta(req)),201)));
router.get("/training/programs/:id/enrollments",authorize("hr.training.manage"),validateParams(idParams),validateQuery(trainingEnrollmentQuery),asyncHandler(async(req,res)=>{
 const pagination=parsePagination(req);const result=await service.listTrainingEnrollments(requireInstitution(req),req.params.id,pagination);sendPage(res,result.items,result.total,pagination);
}));
router.patch("/training/enrollments/:id",authorize("hr.training.manage"),validateParams(idParams),validateBody(trainingEnrollmentUpdateSchema),asyncHandler(async(req,res)=>sendOk(res,await service.updateTrainingEnrollment(requireInstitution(req),requireAuthenticatedUser(req),req.params.id,req.body,auditMeta(req)))));

router.get("/appraisal-cycles",authorize("hr.appraisal.read"),asyncHandler(async(req,res)=>sendOk(res,await service.listAppraisalCycles(requireInstitution(req)))));
router.post("/appraisal-cycles",authorize("hr.appraisal.manage"),validateBody(appraisalCycleCreateSchema),asyncHandler(async(req,res)=>sendOk(res,await service.createAppraisalCycle(requireInstitution(req),requireAuthenticatedUser(req),req.body,auditMeta(req)),201)));
router.patch("/appraisal-cycles/:id/status",authorize("hr.appraisal.manage"),validateParams(idParams),validateBody(appraisalCycleStatusSchema),asyncHandler(async(req,res)=>sendOk(res,await service.changeAppraisalCycleStatus(requireInstitution(req),requireAuthenticatedUser(req),req.params.id,req.body.status,auditMeta(req)))));
router.get("/appraisals/me",authorize("hr.appraisal.self"),validateQuery(appraisalListQuery),asyncHandler(async(req,res)=>{
 const pagination=parsePagination(req);const result=await service.listOwnAppraisals(requireInstitution(req),requireAuthenticatedUser(req),pagination);sendPage(res,result.items,result.total,pagination);
}));
router.get("/appraisals",authorize("hr.appraisal.read"),validateQuery(appraisalListQuery),asyncHandler(async(req,res)=>{
 const pagination=parsePagination(req);const result=await service.listAppraisals(requireInstitution(req),pagination,{status:typeof req.query.status==="string"?req.query.status:undefined,reviewerId:typeof req.query.reviewerId==="string"?req.query.reviewerId:undefined,employeeProfileId:typeof req.query.employeeProfileId==="string"?req.query.employeeProfileId:undefined});sendPage(res,result.items,result.total,pagination);
}));
router.post("/appraisals",authorize("hr.appraisal.manage"),validateBody(appraisalCreateSchema),asyncHandler(async(req,res)=>sendOk(res,await service.createAppraisal(requireInstitution(req),requireAuthenticatedUser(req),req.body,auditMeta(req)),201)));
router.post("/appraisals/:id/submit-self",authorize("hr.appraisal.submit"),validateParams(idParams),validateBody(appraisalSubmitSchema),asyncHandler(async(req,res)=>sendOk(res,await service.submitSelfAssessment(requireInstitution(req),requireAuthenticatedUser(req),req.params.id,req.body,auditMeta(req)))));
router.post("/appraisals/:id/review",authorize("hr.appraisal.review"),validateParams(idParams),validateBody(appraisalReviewSchema),asyncHandler(async(req,res)=>sendOk(res,await service.reviewAppraisal(requireInstitution(req),requireAuthenticatedUser(req),req.params.id,req.body,auditMeta(req)))));
router.post("/appraisals/:id/acknowledge",authorize("hr.appraisal.acknowledge"),validateParams(idParams),validateBody(appraisalAcknowledgeSchema),asyncHandler(async(req,res)=>sendOk(res,await service.acknowledgeAppraisal(requireInstitution(req),requireAuthenticatedUser(req),req.params.id,req.body.note,auditMeta(req)))));

router.get("/workload/me",authorize("hr.workload.self"),validateQuery(workloadListQuery),asyncHandler(async(req,res)=>{
 const pagination=parsePagination(req);const result=await service.listOwnWorkloadPlans(requireInstitution(req),requireAuthenticatedUser(req),pagination);sendPage(res,result.items,result.total,pagination);
}));
router.get("/workload",authorize("hr.workload.read"),validateQuery(workloadListQuery),asyncHandler(async(req,res)=>{
 const pagination=parsePagination(req);const result=await service.listWorkloadPlans(requireInstitution(req),pagination,typeof req.query.employeeProfileId==="string"?req.query.employeeProfileId:undefined);sendPage(res,result.items,result.total,pagination);
}));
router.post("/workload",authorize("hr.workload.manage"),validateBody(workloadCreateSchema),asyncHandler(async(req,res)=>sendOk(res,await service.createWorkloadPlan(requireInstitution(req),requireAuthenticatedUser(req),req.body,auditMeta(req)),201)));
router.patch("/workload/:id/approve",authorize("hr.workload.approve"),validateParams(idParams),asyncHandler(async(req,res)=>sendOk(res,await service.approveWorkloadPlan(requireInstitution(req),requireAuthenticatedUser(req),req.params.id,auditMeta(req)))));

router.get("/benefits/me",authorize("hr.benefits.self"),validateQuery(benefitListQuery),asyncHandler(async(req,res)=>{
 const pagination=parsePagination(req);const result=await service.listOwnBenefits(requireInstitution(req),requireAuthenticatedUser(req),pagination);sendPage(res,result.items,result.total,pagination);
}));
router.get("/benefits",authorize("hr.benefits.read"),validateQuery(benefitListQuery),asyncHandler(async(req,res)=>{
 const pagination=parsePagination(req);const result=await service.listBenefits(requireInstitution(req),pagination,typeof req.query.employeeProfileId==="string"?req.query.employeeProfileId:undefined);sendPage(res,result.items,result.total,pagination);
}));
router.post("/benefits",authorize("hr.benefits.manage"),validateBody(benefitCreateSchema),asyncHandler(async(req,res)=>sendOk(res,await service.createBenefitEnrollment(requireInstitution(req),requireAuthenticatedUser(req),req.body,auditMeta(req)),201)));
router.patch("/benefits/:id/status",authorize("hr.benefits.manage"),validateParams(idParams),validateBody(benefitStatusSchema),asyncHandler(async(req,res)=>sendOk(res,await service.updateBenefitStatus(requireInstitution(req),requireAuthenticatedUser(req),req.params.id,req.body.status,auditMeta(req)))));

export default router;
