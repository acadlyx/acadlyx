import { Router } from "express";
import { authenticate } from "../middleware/authenticate";
import { authorize } from "../middleware/authorize";
import { requireFeature } from "../middleware/requireFeature";
import { validateBody, validateParams, validateQuery } from "../middleware/validate";
import { asyncHandler } from "../utils/asyncHandler";
import { auditMeta, sendOk, sendPage } from "../utils/http";
import { parsePagination } from "../utils/pagination";
import { requireAuthenticatedUser, requireInstitution } from "../utils/requireInstitution";
import { idParams } from "../validators/common";
import * as service from "../services/hrPayroll.service";
import * as accountingService from "../services/hrPayrollAccounting.service";
import {
  payrollComponentCreateSchema, payrollListQuery, payrollRunCreateSchema,
  payrollRunReviewSchema, payrollRunPaidSchema, payrollStructureCreateSchema, payrollStructureStatusSchema,
  salaryAssignmentSchema, statutoryRuleCreateSchema, statutoryRuleVerifySchema,
} from "../validators/hrPayroll.validators";

const router = Router();
router.use(authenticate, requireFeature("hr"));

router.get("/me/payslips", authorize("hr.payroll.self.read"), asyncHandler(async (req, res) => {
  const pagination = parsePagination(req);
  const result = await service.listMyPayslips(requireInstitution(req), requireAuthenticatedUser(req), pagination);
  sendPage(res, result.items, result.total, pagination);
}));
router.get("/components", authorize("hr.payroll.read"), asyncHandler(async (req, res) =>
  sendOk(res, await service.listComponents(requireInstitution(req))),
));
router.post("/components", authorize("hr.payroll.manage"), validateBody(payrollComponentCreateSchema), asyncHandler(async (req, res) =>
  sendOk(res, await service.createComponent(requireInstitution(req), requireAuthenticatedUser(req), req.body, auditMeta(req)), 201),
));
router.get("/structures", authorize("hr.payroll.read"), asyncHandler(async (req, res) =>
  sendOk(res, await service.listSalaryStructures(requireInstitution(req))),
));
router.post("/structures", authorize("hr.payroll.manage"), validateBody(payrollStructureCreateSchema), asyncHandler(async (req, res) =>
  sendOk(res, await service.createSalaryStructure(requireInstitution(req), requireAuthenticatedUser(req), req.body, auditMeta(req)), 201),
));
router.patch("/structures/:id/status", authorize("hr.payroll.manage"), validateParams(idParams), validateBody(payrollStructureStatusSchema), asyncHandler(async (req, res) =>
  sendOk(res, await service.updateSalaryStructureStatus(requireInstitution(req), requireAuthenticatedUser(req), req.params.id, req.body.status, auditMeta(req))),
));
router.get("/assignments", authorize("hr.payroll.read"), validateQuery(payrollListQuery), asyncHandler(async (req, res) => {
  const pagination = parsePagination(req);
  const result = await service.listSalaryAssignments(requireInstitution(req), pagination);
  sendPage(res, result.items, result.total, pagination);
}));
router.post("/assignments", authorize("hr.payroll.manage"), validateBody(salaryAssignmentSchema), asyncHandler(async (req, res) =>
  sendOk(res, await service.assignSalaryStructure(requireInstitution(req), requireAuthenticatedUser(req), req.body, auditMeta(req)), 201),
));
router.get("/statutory-rules", authorize("hr.payroll.read"), asyncHandler(async (req, res) =>
  sendOk(res, await service.listStatutoryRules(requireInstitution(req))),
));
router.post("/statutory-rules", authorize("hr.payroll.manage"), validateBody(statutoryRuleCreateSchema), asyncHandler(async (req, res) =>
  sendOk(res, await service.createStatutoryRule(requireInstitution(req), requireAuthenticatedUser(req), req.body, auditMeta(req)), 201),
));
router.patch("/statutory-rules/:id/verify", authorize("hr.payroll.verify"), validateParams(idParams), validateBody(statutoryRuleVerifySchema), asyncHandler(async (req, res) =>
  sendOk(res, await service.verifyStatutoryRule(requireInstitution(req), requireAuthenticatedUser(req), req.params.id, req.body, auditMeta(req))),
));
router.get("/runs", authorize("hr.payroll.read"), validateQuery(payrollListQuery), asyncHandler(async (req, res) => {
  const pagination = parsePagination(req);
  const result = await service.listPayrollRuns(requireInstitution(req), pagination);
  sendPage(res, result.items, result.total, pagination);
}));
router.post("/runs", authorize("hr.payroll.manage"), validateBody(payrollRunCreateSchema), asyncHandler(async (req, res) =>
  sendOk(res, await service.createPayrollRun(requireInstitution(req), requireAuthenticatedUser(req), req.body, auditMeta(req)), 201),
));
router.post("/runs/:id/post-to-ledger", authorize("hr.payroll.accounting.post"), validateParams(idParams), asyncHandler(async (req, res) =>
  sendOk(res, await accountingService.postApprovedPayrollRunToLedger(requireInstitution(req), requireAuthenticatedUser(req), req.params.id, auditMeta(req)))
));
router.get("/runs/:id/payslips", authorize("hr.payroll.read"), validateParams(idParams), validateQuery(payrollListQuery), asyncHandler(async (req, res) => {
  const pagination = parsePagination(req);
  const result = await service.listPayrollSlips(requireInstitution(req), req.params.id, pagination);
  sendPage(res, result.items, result.total, pagination);
}));
router.patch("/runs/:id/review", authorize("hr.payroll.approve"), validateParams(idParams), validateBody(payrollRunReviewSchema), asyncHandler(async (req, res) =>
  sendOk(res, await service.reviewPayrollRun(requireInstitution(req), requireAuthenticatedUser(req), req.params.id, req.body, auditMeta(req))),
));
router.post("/runs/:id/paid", authorize("hr.payroll.pay"), validateParams(idParams), validateBody(payrollRunPaidSchema), asyncHandler(async (req, res) =>
  sendOk(res, await service.markPayrollRunPaid(requireInstitution(req), requireAuthenticatedUser(req), req.params.id, req.body, auditMeta(req))),
));
router.get("/runs/:id/export", authorize("hr.payroll.read"), validateParams(idParams), asyncHandler(async (req, res) => {
  const result = await service.buildPayrollRunExport(requireInstitution(req), req.params.id);
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="' + result.filename + '"');
  res.status(200).send(result.csv);
}));

export default router;
