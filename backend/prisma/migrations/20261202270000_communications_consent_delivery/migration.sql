CREATE TABLE "communication_consents" (
  "id" TEXT NOT NULL,"institutionId" TEXT NOT NULL,"userId" TEXT NOT NULL,
  "channel" TEXT NOT NULL,"purpose" TEXT NOT NULL,"status" TEXT NOT NULL DEFAULT 'UNKNOWN',
  "source" TEXT,"policyVersion" TEXT,"capturedAt" TIMESTAMP(3),"revokedAt" TIMESTAMP(3),
  "changedById" TEXT NOT NULL,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "communication_consents_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "communication_consents_institution_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "communication_consents_user_tenant_fkey" FOREIGN KEY ("institutionId","userId") REFERENCES "users"("institutionId","id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "communication_consents_changer_tenant_fkey" FOREIGN KEY ("institutionId","changedById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "communication_consents_channel_check" CHECK ("channel" IN ('EMAIL','SMS','WHATSAPP')),
  CONSTRAINT "communication_consents_status_check" CHECK ("status" IN ('UNKNOWN','GRANTED','REVOKED'))
);
CREATE UNIQUE INDEX "communication_consents_institution_user_channel_purpose_key" ON "communication_consents"("institutionId","userId","channel","purpose");
CREATE UNIQUE INDEX "communication_consents_institution_id_key" ON "communication_consents"("institutionId","id");
CREATE INDEX "communication_consents_user_status_idx" ON "communication_consents"("institutionId","userId","status");
CREATE INDEX "communication_consents_channel_purpose_status_idx" ON "communication_consents"("institutionId","channel","purpose","status");

CREATE TABLE "communication_consent_events" (
  "id" TEXT NOT NULL,"institutionId" TEXT NOT NULL,"consentId" TEXT NOT NULL,
  "fromStatus" TEXT,"toStatus" TEXT NOT NULL,"source" TEXT,"changedById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "communication_consent_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "communication_consent_events_institution_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "communication_consent_events_consent_tenant_fkey" FOREIGN KEY ("institutionId","consentId") REFERENCES "communication_consents"("institutionId","id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "communication_consent_events_changer_tenant_fkey" FOREIGN KEY ("institutionId","changedById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "communication_consent_events_institution_id_key" ON "communication_consent_events"("institutionId","id");
CREATE INDEX "communication_consent_events_history_idx" ON "communication_consent_events"("institutionId","consentId","createdAt");

CREATE TABLE "communication_deliveries" (
  "id" TEXT NOT NULL,"institutionId" TEXT NOT NULL,"userId" TEXT NOT NULL,"createdById" TEXT NOT NULL,
  "channel" TEXT NOT NULL,"purpose" TEXT NOT NULL,"provider" TEXT NOT NULL,"providerMessageId" TEXT,
  "recipientMasked" TEXT NOT NULL,"subject" TEXT,"contentHash" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'QUEUED',"errorCode" TEXT,"errorSummary" TEXT,"idempotencyKey" TEXT,
  "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"sentAt" TIMESTAMP(3),
  "deliveredAt" TIMESTAMP(3),"failedAt" TIMESTAMP(3),"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "communication_deliveries_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "communication_deliveries_institution_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "communication_deliveries_user_tenant_fkey" FOREIGN KEY ("institutionId","userId") REFERENCES "users"("institutionId","id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "communication_deliveries_creator_tenant_fkey" FOREIGN KEY ("institutionId","createdById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "communication_deliveries_channel_check" CHECK ("channel" IN ('EMAIL','SMS','WHATSAPP')),
  CONSTRAINT "communication_deliveries_status_check" CHECK ("status" IN ('QUEUED','SENT','DELIVERED','FAILED','BOUNCED'))
);
CREATE UNIQUE INDEX "communication_deliveries_institution_id_key" ON "communication_deliveries"("institutionId","id");
CREATE UNIQUE INDEX "communication_deliveries_provider_message_key" ON "communication_deliveries"("provider","providerMessageId");
CREATE UNIQUE INDEX "communication_deliveries_idempotency_key" ON "communication_deliveries"("institutionId","idempotencyKey");
CREATE INDEX "communication_deliveries_user_created_idx" ON "communication_deliveries"("institutionId","userId","createdAt");
CREATE INDEX "communication_deliveries_status_created_idx" ON "communication_deliveries"("institutionId","status","createdAt");
CREATE INDEX "communication_deliveries_channel_purpose_status_idx" ON "communication_deliveries"("institutionId","channel","purpose","status");

CREATE TABLE "communication_delivery_events" (
  "id" TEXT NOT NULL,"institutionId" TEXT NOT NULL,"deliveryId" TEXT NOT NULL,
  "fromStatus" TEXT,"toStatus" TEXT NOT NULL,"providerEventId" TEXT,"note" TEXT,"changedById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "communication_delivery_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "communication_delivery_events_institution_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "communication_delivery_events_delivery_tenant_fkey" FOREIGN KEY ("institutionId","deliveryId") REFERENCES "communication_deliveries"("institutionId","id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "communication_delivery_events_changer_tenant_fkey" FOREIGN KEY ("institutionId","changedById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "communication_delivery_events_institution_id_key" ON "communication_delivery_events"("institutionId","id");
CREATE UNIQUE INDEX "communication_delivery_events_provider_event_key" ON "communication_delivery_events"("providerEventId");
CREATE INDEX "communication_delivery_events_history_idx" ON "communication_delivery_events"("institutionId","deliveryId","createdAt");
