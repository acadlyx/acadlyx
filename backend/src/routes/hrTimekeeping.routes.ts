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
import * as service from "../services/hrTimekeeping.service";
import { attendanceQuery, overtimeCreateSchema, overtimeQuery, overtimeReviewSchema, punchSchema, shiftAssignmentSchema, shiftCreateSchema, shiftUpdateSchema } from "../validators/hrTimekeeping.validators";

const router = Router();
router.use(authenticate, requireFeature("hr"));

router.get("/me", asyncHandler(async (req, res) => {
  const result = await service.getMyAttendance(requireInstitution(req), requireAuthenticatedUser(req), parsePagination(req), {
    fromDate: typeof req.query.fromDate === "string" ? req.query.fromDate : undefined,
    toDate: typeof req.query.toDate === "string" ? req.query.toDate : undefined,
  });
  sendPage(res, result.items, result.total, parsePagination(req));
}));
router.post("/punch", validateBody(punchSchema), asyncHandler(async (req, res) =>
  sendOk(res, await service.recordOwnPunch(requireInstitution(req), requireAuthenticatedUser(req), req.body.eventType, req.body.idempotencyKey, req.body.note, auditMeta(req)), 201),
));
router.get("/days", authorize("hr.attendance.read"), validateQuery(attendanceQuery), asyncHandler(async (req, res) => {
  const pagination = parsePagination(req);
  const result = await service.listAttendanceDays(requireInstitution(req), pagination, {
    fromDate: typeof req.query.fromDate === "string" ? req.query.fromDate : undefined,
    toDate: typeof req.query.toDate === "string" ? req.query.toDate : undefined,
    employeeProfileId: typeof req.query.employeeProfileId === "string" ? req.query.employeeProfileId : undefined,
    departmentId: typeof req.query.departmentId === "string" ? req.query.departmentId : undefined,
    status: typeof req.query.status === "string" ? req.query.status : undefined,
  });
  sendPage(res, result.items, result.total, pagination);
}));

router.get("/shifts", authorize("hr.attendance.read"), asyncHandler(async (req, res) =>
  sendOk(res, await service.listShifts(requireInstitution(req))),
));
router.post("/shifts", authorize("hr.shifts.manage"), validateBody(shiftCreateSchema), asyncHandler(async (req, res) =>
  sendOk(res, await service.createShift(requireInstitution(req), requireAuthenticatedUser(req), req.body, auditMeta(req)), 201),
));
router.patch("/shifts/:id", authorize("hr.shifts.manage"), validateParams(idParams), validateBody(shiftUpdateSchema), asyncHandler(async (req, res) =>
  sendOk(res, await service.updateShift(requireInstitution(req), requireAuthenticatedUser(req), req.params.id, req.body, auditMeta(req))),
));
router.get("/assignments", authorize("hr.attendance.read"), validateQuery(attendanceQuery), asyncHandler(async (req, res) => {
  const pagination = parsePagination(req);
  const employeeProfileId = typeof req.query.employeeProfileId === "string" ? req.query.employeeProfileId : undefined;
  const result = await service.listAssignments(requireInstitution(req), pagination, employeeProfileId);
  sendPage(res, result.items, result.total, pagination);
}));
router.post("/assignments", authorize("hr.shifts.manage"), validateBody(shiftAssignmentSchema), asyncHandler(async (req, res) =>
  sendOk(res, await service.assignShift(requireInstitution(req), requireAuthenticatedUser(req), req.body, auditMeta(req)), 201),
));

router.get("/overtime/me", asyncHandler(async (req, res) => {
  const employee = await service.getMyAttendance(requireInstitution(req), requireAuthenticatedUser(req), { page: 1, pageSize: 1, skip: 0, take: 1 }, {});
  const pagination = parsePagination(req);
  const result = await service.listOvertimeRequests(requireInstitution(req), pagination, employee.employee.id);
  sendPage(res, result.items, result.total, pagination);
}));
router.post("/overtime", validateBody(overtimeCreateSchema), asyncHandler(async (req, res) =>
  sendOk(res, await service.createOvertimeRequest(requireInstitution(req), requireAuthenticatedUser(req), req.body, auditMeta(req)), 201),
));
router.get("/overtime", authorize("hr.overtime.read"), validateQuery(overtimeQuery), asyncHandler(async (req, res) => {
  const pagination = parsePagination(req);
  const result = await service.listOvertimeRequests(requireInstitution(req), pagination, undefined, typeof req.query.status === "string" ? req.query.status : undefined);
  sendPage(res, result.items, result.total, pagination);
}));
router.patch("/overtime/:id/review", authorize("hr.overtime.approve"), validateParams(idParams), validateBody(overtimeReviewSchema), asyncHandler(async (req, res) =>
  sendOk(res, await service.reviewOvertimeRequest(requireInstitution(req), requireAuthenticatedUser(req), req.params.id, req.body, auditMeta(req))),
));

export default router;
