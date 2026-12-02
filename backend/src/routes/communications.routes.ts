import express, { Router } from "express";
import { authenticate } from "../middleware/authenticate";
import { authorize } from "../middleware/authorize";
import { requireFeature } from "../middleware/requireFeature";
import { validateBody, validateParams, validateQuery } from "../middleware/validate";
import { asyncHandler } from "../utils/asyncHandler";
import { auditMeta, sendOk, sendPage } from "../utils/http";
import { parsePagination } from "../utils/pagination";
import { requireAuthenticatedUser, requireInstitution } from "../utils/requireInstitution";
import { communicationConsentSchema, communicationDeliveryQuery, communicationSendSchema } from "../validators/communications.validators";
import * as service from "../services/communications.service";

const router = Router();

// Provider callbacks are authenticated by the configured unguessable shared webhook token.
router.post("/webhooks/:provider", express.urlencoded({ extended: false }), asyncHandler(async (req, res) => {
  const token = typeof req.query.token === "string" ? req.query.token : req.header("x-communication-webhook-token");
  const result = await service.processProviderWebhook(
    req.params.provider,
    token,
    req.body && typeof req.body === "object" ? req.body as Record<string, unknown> : {},
  );
  sendOk(res, result);
}));

router.use(authenticate, requireFeature("notifications"));

router.get("/consents/me", asyncHandler(async (req, res) =>
  sendOk(res, await service.listMyConsents(requireInstitution(req), requireAuthenticatedUser(req)))
));
router.put("/consents/me", validateBody(communicationConsentSchema), asyncHandler(async (req, res) =>
  sendOk(res, await service.setMyConsent(requireInstitution(req), requireAuthenticatedUser(req), req.body, auditMeta(req)))
));
router.get("/deliveries", authorize("communication.read"), validateQuery(communicationDeliveryQuery), asyncHandler(async (req, res) => {
  const pagination = parsePagination(req);
  const result = await service.listDeliveries(requireInstitution(req), pagination, {
    status: typeof req.query.status === "string" ? req.query.status : undefined,
    channel: typeof req.query.channel === "string" ? req.query.channel : undefined,
    purpose: typeof req.query.purpose === "string" ? req.query.purpose : undefined,
    userId: typeof req.query.userId === "string" ? req.query.userId : undefined,
  });
  sendPage(res, result.items, result.total, pagination);
}));
router.post("/send", authorize("communication.send"), validateBody(communicationSendSchema), asyncHandler(async (req, res) =>
  sendOk(res, await service.sendCommunication(requireInstitution(req), requireAuthenticatedUser(req), req.body, auditMeta(req)), 201)
));

export default router;
