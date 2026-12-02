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
import * as service from "../services/complianceRegister.service";
import {
  complianceAttestSchema, complianceCreateSchema, complianceListQuery,
  complianceNoteSchema, complianceReviewSchema, complianceUpdateSchema,
} from "../validators/complianceRegister.validators";

const router = Router();
router.use(authenticate, requireFeature("audit"));

router.get("/dashboard", authorize("compliance.read"), asyncHandler(async (req, res) =>
  sendOk(res, await service.complianceDashboard(requireInstitution(req)))
));
router.get("/", authorize("compliance.read"), validateQuery(complianceListQuery), asyncHandler(async (req, res) => {
  const pagination = parsePagination(req);
  const result = await service.listComplianceItems(requireInstitution(req), pagination, {
    status: typeof req.query.status === "string" ? req.query.status : undefined,
    category: typeof req.query.category === "string" ? req.query.category : undefined,
    riskLevel: typeof req.query.riskLevel === "string" ? req.query.riskLevel : undefined,
    ownerId: typeof req.query.ownerId === "string" ? req.query.ownerId : undefined,
    overdueOnly: req.query.overdueOnly === true || req.query.overdueOnly === "true",
    search: typeof req.query.search === "string" ? req.query.search : undefined,
  });
  sendPage(res, result.items, result.total, pagination);
}));
router.post("/", authorize("compliance.manage"), validateBody(complianceCreateSchema), asyncHandler(async (req, res) =>
  sendOk(res, await service.createComplianceItem(requireInstitution(req), requireAuthenticatedUser(req), req.body, auditMeta(req)), 201)
));
router.patch("/:id", authorize("compliance.manage"), validateParams(idParams), validateBody(complianceUpdateSchema), asyncHandler(async (req, res) =>
  sendOk(res, await service.updateComplianceItem(requireInstitution(req), requireAuthenticatedUser(req), req.params.id, req.body, auditMeta(req)))
));
router.post("/:id/open", authorize("compliance.manage"), validateParams(idParams), asyncHandler(async (req, res) =>
  sendOk(res, await service.openComplianceItem(requireInstitution(req), requireAuthenticatedUser(req), req.params.id, auditMeta(req)))
));
router.post("/:id/submit", authorize("compliance.submit"), validateParams(idParams), validateBody(complianceNoteSchema), asyncHandler(async (req, res) =>
  sendOk(res, await service.submitComplianceItem(requireInstitution(req), requireAuthenticatedUser(req), req.params.id, req.body.note, auditMeta(req)))
));
router.post("/:id/review", authorize("compliance.review"), validateParams(idParams), validateBody(complianceReviewSchema), asyncHandler(async (req, res) =>
  sendOk(res, await service.reviewComplianceItem(requireInstitution(req), requireAuthenticatedUser(req), req.params.id, req.body, auditMeta(req)))
));
router.post("/:id/attest", authorize("compliance.submit"), validateParams(idParams), validateBody(complianceAttestSchema), asyncHandler(async (req, res) =>
  sendOk(res, await service.attestComplianceItem(requireInstitution(req), requireAuthenticatedUser(req), req.params.id, req.body, auditMeta(req)))
));
router.post("/:id/waive", authorize("compliance.approve"), validateParams(idParams), validateBody(complianceNoteSchema), asyncHandler(async (req, res) =>
  sendOk(res, await service.waiveComplianceItem(requireInstitution(req), requireAuthenticatedUser(req), req.params.id, req.body.note, auditMeta(req)))
));
router.post("/:id/close", authorize("compliance.approve"), validateParams(idParams), validateBody(complianceNoteSchema), asyncHandler(async (req, res) =>
  sendOk(res, await service.closeComplianceItem(requireInstitution(req), requireAuthenticatedUser(req), req.params.id, req.body.note, auditMeta(req)))
));
router.get("/:id/events", authorize("compliance.read"), validateParams(idParams), validateQuery(complianceListQuery), asyncHandler(async (req, res) => {
  const pagination = parsePagination(req);
  const result = await service.listComplianceEvents(requireInstitution(req), req.params.id, pagination);
  sendPage(res, result.items, result.total, pagination);
}));

export default router;
