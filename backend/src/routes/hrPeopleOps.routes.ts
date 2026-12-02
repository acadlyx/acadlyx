import { Router } from "express";
import { authenticate } from "../middleware/authenticate";
import { authorize } from "../middleware/authorize";
import { requireFeature } from "../middleware/requireFeature";
import { validateBody, validateParams, validateQuery } from "../middleware/validate";
import { asyncHandler } from "../utils/asyncHandler";
import { auditMeta, sendPage, sendOk } from "../utils/http";
import { parsePagination } from "../utils/pagination";
import { requireAuthenticatedUser, requireInstitution } from "../utils/requireInstitution";
import { idParams } from "../validators/common";
import * as service from "../services/hrPeopleOps.service";
import {
  employeeDocumentCreateSchema,
  employeeDocumentStatusSchema,
  employeeDocumentsQuery,
  onboardingTaskCreateSchema,
  onboardingTaskUpdateSchema,
  onboardingTasksQuery,
} from "../validators/hrPeopleOps.validators";

const router = Router();
router.use(authenticate, requireFeature("hr"));

router.get("/employees/:id/documents", authorize("hr.documents.read"), validateParams(idParams), validateQuery(employeeDocumentsQuery), asyncHandler(async (req, res) => {
  const pagination = parsePagination(req);
  const result = await service.listEmployeeDocuments(requireInstitution(req), req.params.id, pagination);
  sendPage(res, result.items, result.total, pagination);
}));
router.post("/employees/:id/documents", authorize("hr.documents.manage"), validateParams(idParams), validateBody(employeeDocumentCreateSchema), asyncHandler(async (req, res) =>
  sendOk(res, await service.createEmployeeDocument(requireInstitution(req), requireAuthenticatedUser(req), req.params.id, req.body, auditMeta(req)), 201),
));
router.patch("/documents/:id/status", authorize("hr.documents.manage"), validateParams(idParams), validateBody(employeeDocumentStatusSchema), asyncHandler(async (req, res) =>
  sendOk(res, await service.updateEmployeeDocumentStatus(requireInstitution(req), requireAuthenticatedUser(req), req.params.id, req.body, auditMeta(req))),
));

router.get("/employees/:id/onboarding", authorize("hr.onboarding.read"), validateParams(idParams), validateQuery(onboardingTasksQuery), asyncHandler(async (req, res) => {
  const pagination = parsePagination(req);
  const result = await service.listOnboardingTasks(requireInstitution(req), req.params.id, pagination);
  sendPage(res, result.items, result.total, pagination);
}));
router.post("/employees/:id/onboarding", authorize("hr.onboarding.manage"), validateParams(idParams), validateBody(onboardingTaskCreateSchema), asyncHandler(async (req, res) =>
  sendOk(res, await service.createOnboardingTask(requireInstitution(req), requireAuthenticatedUser(req), req.params.id, req.body, auditMeta(req)), 201),
));
router.patch("/onboarding/:id", authorize("hr.onboarding.manage"), validateParams(idParams), validateBody(onboardingTaskUpdateSchema), asyncHandler(async (req, res) =>
  sendOk(res, await service.updateOnboardingTask(requireInstitution(req), requireAuthenticatedUser(req), req.params.id, req.body, auditMeta(req))),
));

export default router;
