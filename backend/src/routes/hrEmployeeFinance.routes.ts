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
import * as service from "../services/hrEmployeeFinance.service";
import {
  advanceCreateSchema, advanceDisbursementSchema, advanceListQuery, advanceRepaymentSchema,
  advanceReviewSchema, expenseCreateSchema, expenseListQuery, expensePaymentSchema,
  expenseReviewSchema, expenseSubmitSchema,
} from "../validators/hrEmployeeFinance.validators";

const router = Router();
router.use(authenticate, requireFeature("hr"));

router.get("/expenses/me", authorize("hr.expenses.self"), validateQuery(expenseListQuery), asyncHandler(async (req,res) => {
  const pagination = parsePagination(req);
  const result = await service.listOwnExpenseClaims(requireInstitution(req), requireAuthenticatedUser(req), pagination);
  sendPage(res,result.items,result.total,pagination);
}));
router.post("/expenses", authorize("hr.expenses.self"), validateBody(expenseCreateSchema), asyncHandler(async (req,res) =>
  sendOk(res,await service.createOwnExpenseClaim(requireInstitution(req),requireAuthenticatedUser(req),req.body,auditMeta(req)),201),
));
router.post("/expenses/:id/submit", authorize("hr.expenses.self"), validateParams(idParams), validateBody(expenseSubmitSchema), asyncHandler(async (req,res) =>
  sendOk(res,await service.submitOwnExpenseClaim(requireInstitution(req),requireAuthenticatedUser(req),req.params.id,req.body.note,auditMeta(req))),
));
router.get("/expenses", authorize("hr.expenses.read"), validateQuery(expenseListQuery), asyncHandler(async (req,res) => {
  const pagination = parsePagination(req);
  const result = await service.listExpenseClaims(requireInstitution(req),pagination,{
    status: typeof req.query.status==="string" ? req.query.status : undefined,
    employeeProfileId: typeof req.query.employeeProfileId==="string" ? req.query.employeeProfileId : undefined,
    fromDate: typeof req.query.fromDate==="string" ? req.query.fromDate : undefined,
    toDate: typeof req.query.toDate==="string" ? req.query.toDate : undefined,
  });
  sendPage(res,result.items,result.total,pagination);
}));
router.patch("/expenses/:id/review", authorize("hr.expenses.approve"), validateParams(idParams), validateBody(expenseReviewSchema), asyncHandler(async (req,res) =>
  sendOk(res,await service.reviewExpenseClaim(requireInstitution(req),requireAuthenticatedUser(req),req.params.id,req.body,auditMeta(req))),
));
router.post("/expenses/:id/mark-paid", authorize("hr.expenses.pay"), validateParams(idParams), validateBody(expensePaymentSchema), asyncHandler(async (req,res) =>
  sendOk(res,await service.markExpenseClaimPaid(requireInstitution(req),requireAuthenticatedUser(req),req.params.id,req.body.paymentReference,req.body.paidAt,auditMeta(req))),
));

router.get("/advances/me", authorize("hr.advances.self"), validateQuery(advanceListQuery), asyncHandler(async (req,res) => {
  const pagination = parsePagination(req);
  const result = await service.listOwnAdvanceRequests(requireInstitution(req),requireAuthenticatedUser(req),pagination);
  sendPage(res,result.items,result.total,pagination);
}));
router.post("/advances", authorize("hr.advances.self"), validateBody(advanceCreateSchema), asyncHandler(async (req,res) =>
  sendOk(res,await service.createOwnAdvanceRequest(requireInstitution(req),requireAuthenticatedUser(req),req.body,auditMeta(req)),201),
));
router.get("/advances", authorize("hr.advances.read"), validateQuery(advanceListQuery), asyncHandler(async (req,res) => {
  const pagination = parsePagination(req);
  const result = await service.listAdvanceRequests(requireInstitution(req),pagination,{
    status: typeof req.query.status==="string" ? req.query.status : undefined,
    employeeProfileId: typeof req.query.employeeProfileId==="string" ? req.query.employeeProfileId : undefined,
  });
  sendPage(res,result.items,result.total,pagination);
}));
router.patch("/advances/:id/review", authorize("hr.advances.approve"), validateParams(idParams), validateBody(advanceReviewSchema), asyncHandler(async (req,res) =>
  sendOk(res,await service.reviewAdvanceRequest(requireInstitution(req),requireAuthenticatedUser(req),req.params.id,req.body,auditMeta(req))),
));
router.post("/advances/:id/disburse", authorize("hr.advances.disburse"), validateParams(idParams), validateBody(advanceDisbursementSchema), asyncHandler(async (req,res) =>
  sendOk(res,await service.disburseAdvance(requireInstitution(req),requireAuthenticatedUser(req),req.params.id,req.body.disbursementReference,req.body.disbursedAt,auditMeta(req))),
));
router.post("/advances/:id/repayments", authorize("hr.advances.repay"), validateParams(idParams), validateBody(advanceRepaymentSchema), asyncHandler(async (req,res) =>
  sendOk(res,await service.recordAdvanceRepayment(requireInstitution(req),requireAuthenticatedUser(req),req.params.id,req.body,auditMeta(req)),201),
));
router.get("/advances/:id/repayments", authorize("hr.advances.read"), validateParams(idParams), validateQuery(advanceListQuery), asyncHandler(async (req,res) => {
  const pagination = parsePagination(req);
  const result = await service.listAdvanceRepayments(requireInstitution(req),req.params.id,pagination);
  sendPage(res,result.items,result.total,pagination);
}));

export default router;
