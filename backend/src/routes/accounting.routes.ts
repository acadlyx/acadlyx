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
import {
  accountingAccountCreateSchema, accountingAccountListQuery, accountingAccountUpdateSchema,
  accountingJournalCreateSchema, accountingListQuery, accountingNoteSchema, accountingTrialBalanceQuery,
} from "../validators/accounting.validators";
import * as service from "../services/accounting.service";

const router = Router();
router.use(authenticate, requireFeature("accounting"));

router.get("/accounts", authorize("accounting.read"), validateQuery(accountingAccountListQuery), asyncHandler(async (req, res) =>
  sendOk(res, await service.listAccounts(requireInstitution(req), {
    accountType: typeof req.query.accountType === "string" ? req.query.accountType : undefined,
    activeOnly: req.query.activeOnly === true || req.query.activeOnly === "true",
  }))
));
router.post("/accounts", authorize("accounting.accounts.manage"), validateBody(accountingAccountCreateSchema), asyncHandler(async (req, res) =>
  sendOk(res, await service.createAccount(requireInstitution(req), requireAuthenticatedUser(req), req.body, auditMeta(req)), 201)
));
router.patch("/accounts/:id", authorize("accounting.accounts.manage"), validateParams(idParams), validateBody(accountingAccountUpdateSchema), asyncHandler(async (req, res) =>
  sendOk(res, await service.updateAccount(requireInstitution(req), requireAuthenticatedUser(req), req.params.id, req.body, auditMeta(req)))
));

router.get("/financial-statements", authorize("accounting.read"), validateQuery(accountingTrialBalanceQuery), asyncHandler(async (req, res) =>
  sendOk(res, await service.financialStatements(requireInstitution(req), {
    dateFrom: typeof req.query.dateFrom === "string" ? req.query.dateFrom : undefined,
    dateTo: typeof req.query.dateTo === "string" ? req.query.dateTo : undefined,
  }))
));
router.get("/trial-balance", authorize("accounting.read"), validateQuery(accountingTrialBalanceQuery), asyncHandler(async (req, res) =>
  sendOk(res, await service.trialBalance(requireInstitution(req), {
    dateFrom: typeof req.query.dateFrom === "string" ? req.query.dateFrom : undefined,
    dateTo: typeof req.query.dateTo === "string" ? req.query.dateTo : undefined,
  }))
));
router.get("/journals", authorize("accounting.read"), validateQuery(accountingListQuery), asyncHandler(async (req, res) => {
  const pagination = parsePagination(req);
  const result = await service.listJournals(requireInstitution(req), pagination, {
    status: typeof req.query.status === "string" ? req.query.status : undefined,
    dateFrom: typeof req.query.dateFrom === "string" ? req.query.dateFrom : undefined,
    dateTo: typeof req.query.dateTo === "string" ? req.query.dateTo : undefined,
  });
  sendPage(res, result.items, result.total, pagination);
}));
router.post("/journals", authorize("accounting.journals.manage"), validateBody(accountingJournalCreateSchema), asyncHandler(async (req, res) =>
  sendOk(res, await service.createJournal(requireInstitution(req), requireAuthenticatedUser(req), req.body, auditMeta(req)), 201)
));
router.post("/journals/:id/submit", authorize("accounting.journals.submit"), validateParams(idParams), validateBody(accountingNoteSchema), asyncHandler(async (req, res) =>
  sendOk(res, await service.submitJournal(requireInstitution(req), requireAuthenticatedUser(req), req.params.id, req.body.note, auditMeta(req)))
));
router.post("/journals/:id/approve", authorize("accounting.journals.approve"), validateParams(idParams), validateBody(accountingNoteSchema), asyncHandler(async (req, res) =>
  sendOk(res, await service.approveJournal(requireInstitution(req), requireAuthenticatedUser(req), req.params.id, req.body.note, auditMeta(req)))
));
router.post("/journals/:id/post", authorize("accounting.journals.post"), validateParams(idParams), validateBody(accountingNoteSchema), asyncHandler(async (req, res) =>
  sendOk(res, await service.postJournal(requireInstitution(req), requireAuthenticatedUser(req), req.params.id, req.body.note, auditMeta(req)))
));
router.post("/journals/:id/reversal", authorize("accounting.journals.reverse"), validateParams(idParams), validateBody(accountingNoteSchema), asyncHandler(async (req, res) =>
  sendOk(res, await service.createReversalJournal(requireInstitution(req), requireAuthenticatedUser(req), req.params.id, req.body.note, auditMeta(req)), 201)
));
router.get("/journals/:id/events", authorize("accounting.read"), validateParams(idParams), validateQuery(accountingListQuery), asyncHandler(async (req, res) => {
  const pagination = parsePagination(req);
  const result = await service.listJournalEvents(requireInstitution(req), req.params.id, pagination);
  sendPage(res, result.items, result.total, pagination);
}));

export default router;
