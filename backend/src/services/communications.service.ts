import { createHash } from "crypto";
import { Prisma } from "@prisma/client";
import { env } from "../config/env";
import { prisma } from "../lib/prisma";
import { AppError } from "../middleware/errorHandler";
import { AuthenticatedUser } from "../types/auth";
import { PaginationParams } from "../utils/pagination";
import { recordAuditLog } from "./audit.service";
import { sendEmail } from "./email.service";
import { verifyResendWebhookSignature, verifyTwilioWebhookSignature } from "./communications.webhook";

type Meta = { ipAddress?: string; userAgent?: string };
type Channel = "EMAIL" | "SMS" | "WHATSAPP";
type Purpose = "ACADEMIC" | "FINANCE" | "HR" | "SECURITY" | "TRANSACTIONAL" | "MARKETING" | "GENERAL";
type DeliveryStatus = "QUEUED" | "SENT" | "DELIVERED" | "FAILED" | "BOUNCED";

function maskRecipient(value: string, channel: Channel) {
  if (channel === "EMAIL") {
    const [local, domain] = value.split("@");
    if (!domain) return "***";
    return (local.slice(0, 1) || "*") + "***@" + domain;
  }
  return value.length > 4 ? "*".repeat(Math.max(0, value.length - 4)) + value.slice(-4) : "****";
}
function htmlEscape(value: string) {
  const entities: Record<string, string> = {
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  };
  return value.replace(/[&<>"']/g, (character) => entities[character] ?? character);
}
function hashContent(subject: string | undefined, body: string) {
  return createHash("sha256").update((subject ?? "") + "\n" + body).digest("hex");
}
async function appendDeliveryEvent(
  tx: Prisma.TransactionClient,
  input: { institutionId: string; deliveryId: string; fromStatus: string | null; toStatus: string; note?: string | null; changedById?: string | null; providerEventId?: string | null },
) {
  await tx.communicationDeliveryEvent.create({
    data: {
      institutionId: input.institutionId,
      deliveryId: input.deliveryId,
      fromStatus: input.fromStatus,
      toStatus: input.toStatus,
      note: input.note ?? null,
      changedById: input.changedById ?? null,
      providerEventId: input.providerEventId ?? null,
    },
  });
}
async function sendTwilio(channel: Channel, recipient: string, body: string) {
  if (env.smsProvider !== "twilio" || !env.twilioAccountSid || !env.twilioAuthToken) {
    throw new AppError("SMS delivery is not configured. Set SMS_PROVIDER=twilio and the Twilio credentials.", 503);
  }
  const from = channel === "WHATSAPP" ? env.twilioWhatsAppFrom : env.twilioSmsFrom;
  if (!from) throw new AppError("The configured Twilio sender is missing for this channel", 503);
  const toAddress = channel === "WHATSAPP" && !recipient.startsWith("whatsapp:")
    ? "whatsapp:" + recipient : recipient;
  const fromAddress = channel === "WHATSAPP" && !from.startsWith("whatsapp:")
    ? "whatsapp:" + from : from;
  const form = new URLSearchParams({ To: toAddress, From: fromAddress, Body: body });
  if (env.communicationWebhookBaseUrl && env.communicationWebhookToken) {
    const callback = env.communicationWebhookBaseUrl.replace(/\/+$/, "")
      + "/communications/webhooks/twilio";
    form.set("StatusCallback", callback);
  }
  const authorization = Buffer.from(env.twilioAccountSid + ":" + env.twilioAuthToken).toString("base64");
  const response = await fetch(
    "https://api.twilio.com/2010-04-01/Accounts/" + encodeURIComponent(env.twilioAccountSid) + "/Messages.json",
    { method: "POST", headers: { Authorization: "Basic " + authorization, "Content-Type": "application/x-www-form-urlencoded" }, body: form.toString() },
  );
  const raw = await response.text();
  if (!response.ok) throw new AppError("Twilio message submission failed: " + raw.slice(0, 250), 502);
  const result = JSON.parse(raw) as { sid?: string; status?: string };
  if (!result.sid) throw new AppError("Twilio accepted an invalid message response", 502);
  return { provider: "twilio", id: result.sid, providerStatus: result.status ?? "queued" };
}

export async function listMyConsents(institutionId: string, actor: AuthenticatedUser) {
  return prisma.communicationConsent.findMany({
    where: { institutionId, userId: actor.id },
    include: { events: { orderBy: { createdAt: "desc" }, take: 10 } },
    orderBy: [{ channel: "asc" }, { purpose: "asc" }],
  });
}

export async function setMyConsent(
  institutionId: string, actor: AuthenticatedUser,
  input: { channel: Channel; purpose: Purpose; granted: boolean; source?: string; policyVersion?: string },
  meta: Meta,
) {
  const user = await prisma.user.findFirst({
    where: { id: actor.id, institutionId, isActive: true, deletedAt: null }, select: { id: true },
  });
  if (!user) throw new AppError("An active institutional user is required to manage communication preferences", 403);
  const current = await prisma.communicationConsent.findUnique({
    where: { institutionId_userId_channel_purpose: { institutionId, userId: actor.id, channel: input.channel, purpose: input.purpose } },
  });
  const nextStatus = input.granted ? "GRANTED" : "REVOKED";
  const row = await prisma.$transaction(async (tx) => {
    const saved = await tx.communicationConsent.upsert({
      where: { institutionId_userId_channel_purpose: { institutionId, userId: actor.id, channel: input.channel, purpose: input.purpose } },
      create: {
        institutionId, userId: actor.id, channel: input.channel, purpose: input.purpose,
        status: nextStatus, source: input.source?.trim() || "SELF_SERVICE",
        policyVersion: input.policyVersion?.trim() || null,
        capturedAt: input.granted ? new Date() : null,
        revokedAt: input.granted ? null : new Date(),
        changedById: actor.id,
      },
      update: {
        status: nextStatus, source: input.source?.trim() || "SELF_SERVICE",
        policyVersion: input.policyVersion?.trim() || undefined,
        capturedAt: input.granted ? new Date() : undefined,
        revokedAt: input.granted ? null : new Date(),
        changedById: actor.id,
      },
    });
    if (!current || current.status !== nextStatus) {
      await tx.communicationConsentEvent.create({
        data: {
          institutionId, consentId: saved.id, fromStatus: current?.status ?? null,
          toStatus: nextStatus, source: input.source?.trim() || "SELF_SERVICE", changedById: actor.id,
        },
      });
    }
    return saved;
  });
  await recordAuditLog({
    institutionId, userId: actor.id, action: "communications.consent.changed",
    entityType: "CommunicationConsent", entityId: row.id,
    metadata: { channel: row.channel, purpose: row.purpose, status: row.status }, ...meta,
  });
  return row;
}

export async function listDeliveries(
  institutionId: string, pagination: PaginationParams,
  filters: { status?: string; channel?: string; purpose?: string; userId?: string },
) {
  const where = {
    institutionId,
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.channel ? { channel: filters.channel } : {}),
    ...(filters.purpose ? { purpose: filters.purpose } : {}),
    ...(filters.userId ? { userId: filters.userId } : {}),
  };
  const [items, total] = await Promise.all([
    prisma.communicationDelivery.findMany({
      where,
      include: {
        user: { select: { id: true, firstName: true, lastName: true, email: true } },
        createdBy: { select: { id: true, firstName: true, lastName: true } },
        events: { orderBy: { createdAt: "desc" }, take: 10 },
      },
      orderBy: { createdAt: "desc" }, skip: pagination.skip, take: pagination.take,
    }),
    prisma.communicationDelivery.count({ where }),
  ]);
  return { items, total };
}

export async function sendCommunication(
  institutionId: string, actor: AuthenticatedUser,
  input: { userId: string; channel: Channel; purpose: Purpose; subject?: string; body: string; idempotencyKey?: string },
  meta: Meta,
) {
  if (input.channel === "EMAIL" && (!input.subject?.trim() || !input.subject.trim().length)) {
    throw new AppError("An email subject is required", 422);
  }
  if (input.body.trim().length < 1 || input.body.length > 20000) throw new AppError("Message body must contain 1 to 20,000 characters", 422);
  if (input.idempotencyKey) {
    const existing = await prisma.communicationDelivery.findFirst({
      where: { institutionId, idempotencyKey: input.idempotencyKey },
    });
    if (existing) return existing;
  }
  const [user, consent] = await Promise.all([
    prisma.user.findFirst({
      where: { id: input.userId, institutionId, isActive: true, deletedAt: null },
      select: { id: true, email: true, phone: true },
    }),
    prisma.communicationConsent.findUnique({
      where: { institutionId_userId_channel_purpose: { institutionId, userId: input.userId, channel: input.channel, purpose: input.purpose } },
      select: { id: true, status: true },
    }),
  ]);
  if (!user) throw new AppError("Communication recipient is not an active user in this institution", 404);
  if (!consent || consent.status !== "GRANTED") throw new AppError("The recipient has not granted consent for this channel and purpose", 403);
  const recipient = input.channel === "EMAIL" ? user.email : user.phone;
  if (!recipient) throw new AppError("The recipient does not have a contact address for this channel", 422);
  const provider = input.channel === "EMAIL" ? env.emailProvider : env.smsProvider;
  const delivery = await prisma.$transaction(async (tx) => {
    const saved = await tx.communicationDelivery.create({
      data: {
        institutionId, userId: user.id, createdById: actor.id,
        channel: input.channel, purpose: input.purpose, provider,
        recipientMasked: maskRecipient(recipient, input.channel),
        subject: input.subject?.trim() || null,
        contentHash: hashContent(input.subject, input.body),
        idempotencyKey: input.idempotencyKey,
        status: "QUEUED",
      },
    });
    await appendDeliveryEvent(tx, {
      institutionId, deliveryId: saved.id, fromStatus: null, toStatus: "QUEUED",
      changedById: actor.id, note: "Delivery request accepted by ACADLYX",
    });
    return saved;
  });
  try {
    let response: { provider: string; id: string | null };
    if (input.channel === "EMAIL") {
      if (provider !== "resend") throw new AppError("Email delivery is disabled or uses an unsupported provider", 503);
      const html = "<p>" + htmlEscape(input.body).replace(/\r?\n/g, "<br>") + "</p>";
      response = await sendEmail({ to: recipient, subject: input.subject!.trim(), html, text: input.body });
    } else {
      const sent = await sendTwilio(input.channel, recipient, input.body);
      response = { provider: sent.provider, id: sent.id };
    }
    await prisma.$transaction(async (tx) => {
      const changed = await tx.communicationDelivery.updateMany({
        where: { id: delivery.id, institutionId, status: "QUEUED" },
        data: { provider: response.provider, providerMessageId: response.id, status: "SENT", sentAt: new Date() },
      });
      if (changed.count === 1) await appendDeliveryEvent(tx, {
        institutionId, deliveryId: delivery.id, fromStatus: "QUEUED", toStatus: "SENT",
        changedById: null, note: "Provider accepted the message; final delivery receipt is pending",
      });
    });
    await recordAuditLog({
      institutionId, userId: actor.id, action: "communications.delivery.sent",
      entityType: "CommunicationDelivery", entityId: delivery.id,
      metadata: { channel: input.channel, purpose: input.purpose, provider: response.provider, providerMessageId: response.id }, ...meta,
    });
    return prisma.communicationDelivery.findFirstOrThrow({ where: { id: delivery.id, institutionId } });
  } catch (error) {
    const summary = error instanceof Error ? error.message.slice(0, 1000) : "Provider delivery failed";
    await prisma.$transaction(async (tx) => {
      const changed = await tx.communicationDelivery.updateMany({
        where: { id: delivery.id, institutionId, status: "QUEUED" },
        data: { status: "FAILED", failedAt: new Date(), errorSummary: summary },
      });
      if (changed.count === 1) await appendDeliveryEvent(tx, {
        institutionId, deliveryId: delivery.id, fromStatus: "QUEUED", toStatus: "FAILED",
        changedById: null, note: summary,
      });
    });
    await recordAuditLog({
      institutionId, userId: actor.id, action: "communications.delivery.failed",
      entityType: "CommunicationDelivery", entityId: delivery.id,
      metadata: { channel: input.channel, purpose: input.purpose, provider, error: summary }, ...meta,
    });
    if (error instanceof AppError) throw error;
    throw new AppError("Message submission failed and the failure was recorded", 502);
  }
}

export async function processProviderWebhook(
  provider: string,
  input: { headers: Record<string, string | undefined>; callbackUrl: string; rawBody: string; payload: Record<string, unknown> },
) {
  const headers = input.headers;
  const verified = provider === "resend"
    ? verifyResendWebhookSignature({
        secret: env.resendWebhookSecret ?? "",
        id: headers["svix-id"] ?? "",
        timestamp: headers["svix-timestamp"] ?? "",
        signature: headers["svix-signature"] ?? "",
        rawBody: input.rawBody,
      })
    : provider === "twilio"
      ? verifyTwilioWebhookSignature({
          authToken: env.twilioAuthToken ?? "",
          url: input.callbackUrl,
          params: input.payload,
          signature: headers["x-twilio-signature"] ?? "",
        })
      : false;
  if (!verified) throw new AppError("Invalid provider webhook signature", 401);
  const payload = input.payload;
  let providerMessageId: string | undefined;
  let eventType: string | undefined;
  let providerEventId: string | undefined;
  let errorSummary: string | undefined;
  if (provider === "resend") {
    const data = payload.data && typeof payload.data === "object" ? payload.data as Record<string, unknown> : {};
    providerMessageId = typeof data.email_id === "string" ? data.email_id : undefined;
    eventType = typeof payload.type === "string" ? payload.type : undefined;
    providerEventId = typeof payload.id === "string" ? payload.id : undefined;
    errorSummary = typeof data.bounce === "object" && data.bounce !== null
      ? (JSON.stringify(data.bounce) ?? "").slice(0, 500) : undefined;
  } else if (provider === "twilio") {
    providerMessageId = typeof payload.MessageSid === "string" ? payload.MessageSid : undefined;
    eventType = typeof payload.MessageStatus === "string" ? payload.MessageStatus : undefined;
    const code = typeof payload.ErrorCode === "string" ? payload.ErrorCode : "";
    providerEventId = createHash("sha256").update(JSON.stringify({ providerMessageId, eventType, code })).digest("hex");
    errorSummary = typeof payload.ErrorMessage === "string" ? payload.ErrorMessage.slice(0, 500) : code || undefined;
  } else {
    throw new AppError("Unsupported communication webhook provider", 404);
  }
  if (!providerMessageId || !eventType) throw new AppError("Webhook is missing its provider message identifier or status", 422);
  const nextStatus: DeliveryStatus | null =
    provider === "resend"
      ? eventType === "email.delivered" ? "DELIVERED" : eventType === "email.bounced" ? "BOUNCED" : eventType === "email.failed" ? "FAILED" : null
      : ["delivered"].includes(eventType) ? "DELIVERED"
        : ["failed", "undelivered"].includes(eventType) ? "FAILED"
          : ["sent", "accepted"].includes(eventType) ? "SENT" : null;
  if (!nextStatus) return { accepted: true, ignored: true, reason: "Status event does not change delivery state" };
  const delivery = await prisma.communicationDelivery.findFirst({
    where: { provider, providerMessageId },
    select: { id: true, institutionId: true, status: true },
  });
  if (!delivery) throw new AppError("No delivery record matches this provider message ID", 404);
  if (["DELIVERED", "FAILED", "BOUNCED"].includes(delivery.status)) {
    return { accepted: true, ignored: true, reason: "Delivery already reached a terminal state" };
  }
  let applied = false;
  try {
    applied = await prisma.$transaction(async (tx) => {
      const changed = await tx.communicationDelivery.updateMany({
        where: { id: delivery.id, institutionId: delivery.institutionId, status: delivery.status },
        data: {
          status: nextStatus,
          deliveredAt: nextStatus === "DELIVERED" ? new Date() : undefined,
          failedAt: nextStatus === "FAILED" || nextStatus === "BOUNCED" ? new Date() : undefined,
          errorSummary: nextStatus === "FAILED" || nextStatus === "BOUNCED" ? errorSummary ?? null : undefined,
        },
      });
      if (changed.count !== 1) return false;
      await tx.communicationDeliveryEvent.create({
        data: {
          institutionId: delivery.institutionId, deliveryId: delivery.id,
          fromStatus: delivery.status, toStatus: nextStatus, providerEventId,
          note: errorSummary ?? "Provider delivery status callback",
        },
      });
      return true;
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { accepted: true, ignored: true, reason: "Duplicate provider event" };
    }
    throw error;
  }
  if (!applied) return { accepted: true, ignored: true, reason: "Delivery state was already changed by another callback" };
  return { accepted: true, ignored: false };
}
