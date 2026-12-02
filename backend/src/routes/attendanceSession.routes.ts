import { Router } from "express";
import * as attendanceController from "../controllers/attendanceSession.controller";
import { authenticate } from "../middleware/authenticate";
import { authorize, authorizeWorkflow } from "../middleware/authorize";
import { requireFeature } from "../middleware/requireFeature";
import { validateBody, validateQuery } from "../middleware/validate";
import {
  createSessionSchema,
  listSessionsQuerySchema,
  updateRecordsSchema,
  updateSuspensionSchema,
} from "../validators/attendanceSession.validators";

const router = Router();

router.use(authenticate);
router.use(requireFeature("attendance"));

router.get(
  "/",
  authorize("attendance.read"),
  validateQuery(listSessionsQuerySchema),
  attendanceController.list
);
router.get("/:id", authorize("attendance.read"), attendanceController.getById);
router.post(
  "/",
  authorizeWorkflow("attendance.mark"),
  validateBody(createSessionSchema),
  attendanceController.create
);
router.patch(
  "/:id/suspension",
  authorizeWorkflow("attendance.mark"),
  validateBody(updateSuspensionSchema),
  attendanceController.updateSuspension
);
router.patch(
  "/:id/records",
  authorizeWorkflow("attendance.mark"),
  validateBody(updateRecordsSchema),
  attendanceController.updateRecords
);

export default router;
