import { Router } from "express";
import { authenticate } from "../middleware/authenticate";
import { authorize } from "../middleware/authorize";
import { requireFeature } from "../middleware/requireFeature";
import { validateBody, validateParams, validateQuery } from "../middleware/validate";
import { asyncHandler } from "../utils/asyncHandler";
import { auditMeta, searchTerm, sendOk } from "../utils/http";
import { buildPaginationMeta, parsePagination } from "../utils/pagination";
import { requireAuthenticatedUser, requireInstitution } from "../utils/requireInstitution";
import { idParams } from "../validators/common";
import * as service from "../services/hrRecruitment.service";
import {
  applicantListQuery,
  changeApplicantStageSchema,
  createApplicantSchema,
  createRequisitionSchema,
  requisitionListQuery,
  updateRequisitionSchema,
} from "../validators/hrRecruitment.validators";

const router = Router();
router.use(authenticate, requireFeature("hr"));

router.get(
  "/requisitions",
  authorize("hr.recruitment.read"),
  validateQuery(requisitionListQuery),
  asyncHandler(async (req, res) => {
    const pagination = parsePagination(req);
    const result = await service.listRequisitions(requireInstitution(req), pagination, {
      status: typeof req.query.status === "string" ? req.query.status : undefined,
      departmentId: typeof req.query.departmentId === "string" ? req.query.departmentId : undefined,
      search: searchTerm(req.query.search),
    });
    res.status(200).json({
      success: true, data: result.items,
      meta: buildPaginationMeta(result.total, pagination),
    });
  }),
);

router.post(
  "/requisitions",
  authorize("hr.recruitment.manage"),
  validateBody(createRequisitionSchema),
  asyncHandler(async (req, res) => sendOk(
    res,
    await service.createRequisition(requireInstitution(req), requireAuthenticatedUser(req), req.body, auditMeta(req)),
    201,
  )),
);

router.patch(
  "/requisitions/:id",
  authorize("hr.recruitment.manage"),
  validateParams(idParams),
  validateBody(updateRequisitionSchema),
  asyncHandler(async (req, res) => sendOk(
    res,
    await service.updateRequisition(requireInstitution(req), requireAuthenticatedUser(req), req.params.id, req.body, auditMeta(req)),
  )),
);

router.get(
  "/requisitions/:id/applicants",
  authorize("hr.recruitment.read"),
  validateParams(idParams),
  validateQuery(applicantListQuery),
  asyncHandler(async (req, res) => {
    const pagination = parsePagination(req);
    const result = await service.listApplicants(requireInstitution(req), req.params.id, pagination, {
      status: typeof req.query.status === "string" ? req.query.status : undefined,
      search: searchTerm(req.query.search),
    });
    res.status(200).json({
      success: true, data: result.items,
      meta: buildPaginationMeta(result.total, pagination),
    });
  }),
);

router.post(
  "/requisitions/:id/applicants",
  authorize("hr.recruitment.manage"),
  validateParams(idParams),
  validateBody(createApplicantSchema),
  asyncHandler(async (req, res) => sendOk(
    res,
    await service.createApplicant(requireInstitution(req), requireAuthenticatedUser(req), req.params.id, req.body, auditMeta(req)),
    201,
  )),
);

router.get(
  "/applicants/:id/history",
  authorize("hr.recruitment.read"),
  validateParams(idParams),
  asyncHandler(async (req, res) => sendOk(
    res,
    await service.listApplicantHistory(requireInstitution(req), req.params.id),
  )),
);

router.post(
  "/applicants/:id/stage",
  authorize("hr.recruitment.manage"),
  validateParams(idParams),
  validateBody(changeApplicantStageSchema),
  asyncHandler(async (req, res) => sendOk(
    res,
    await service.changeApplicantStage(
      requireInstitution(req), requireAuthenticatedUser(req), req.params.id,
      req.body.status, req.body.note, auditMeta(req),
    ),
  )),
);

export default router;
