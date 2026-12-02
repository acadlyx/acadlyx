CREATE TABLE "employee_attendance_devices" (
 "id" TEXT PRIMARY KEY, "institutionId" TEXT NOT NULL REFERENCES "institutions"("id") ON DELETE CASCADE,
 "code" TEXT NOT NULL, "name" TEXT NOT NULL, "provider" TEXT NOT NULL, "deviceIdentifier" TEXT NOT NULL,
 "location" TEXT, "secretHash" TEXT NOT NULL, "configuration" JSONB, "status" TEXT NOT NULL DEFAULT 'ACTIVE',
 "lastSyncAt" TIMESTAMP(3), "lastSyncCursor" TEXT, "createdById" TEXT NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "employee_attendance_devices_creator_fk" FOREIGN KEY ("institutionId","createdById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT
);
CREATE UNIQUE INDEX "employee_attendance_devices_inst_id_key" ON "employee_attendance_devices"("institutionId","id");
CREATE UNIQUE INDEX "employee_attendance_devices_code_key" ON "employee_attendance_devices"("institutionId","code");
CREATE UNIQUE INDEX "employee_attendance_devices_identifier_key" ON "employee_attendance_devices"("institutionId","deviceIdentifier");
CREATE INDEX "employee_attendance_devices_status_sync_idx" ON "employee_attendance_devices"("institutionId","status","lastSyncAt");

CREATE TABLE "employee_device_sync_runs" (
 "id" TEXT PRIMARY KEY, "institutionId" TEXT NOT NULL REFERENCES "institutions"("id") ON DELETE CASCADE,
 "deviceId" TEXT NOT NULL, "idempotencyKey" TEXT NOT NULL, "receivedCount" INTEGER NOT NULL DEFAULT 0,
 "acceptedCount" INTEGER NOT NULL DEFAULT 0, "duplicateCount" INTEGER NOT NULL DEFAULT 0,
 "rejectedCount" INTEGER NOT NULL DEFAULT 0, "status" TEXT NOT NULL DEFAULT 'PROCESSING',
 "errorSummary" TEXT, "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "completedAt" TIMESTAMP(3), "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "employee_device_sync_device_fk" FOREIGN KEY ("institutionId","deviceId") REFERENCES "employee_attendance_devices"("institutionId","id") ON DELETE CASCADE
);
CREATE UNIQUE INDEX "employee_device_sync_inst_id_key" ON "employee_device_sync_runs"("institutionId","id");
CREATE UNIQUE INDEX "employee_device_sync_idempotency_key" ON "employee_device_sync_runs"("institutionId","idempotencyKey");
CREATE INDEX "employee_device_sync_device_started_idx" ON "employee_device_sync_runs"("institutionId","deviceId","startedAt");

CREATE TABLE "employee_statutory_profiles" (
 "id" TEXT PRIMARY KEY, "institutionId" TEXT NOT NULL REFERENCES "institutions"("id") ON DELETE CASCADE,
 "employeeProfileId" TEXT NOT NULL, "uanNumber" TEXT, "esiNumber" TEXT, "panNumber" TEXT, "taxRegime" TEXT,
 "verifiedAt" TIMESTAMP(3), "verifiedById" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "employee_statutory_profile_employee_fk" FOREIGN KEY ("institutionId","employeeProfileId") REFERENCES "employee_profiles"("institutionId","id") ON DELETE CASCADE,
 CONSTRAINT "employee_statutory_profile_verifier_fk" FOREIGN KEY ("institutionId","verifiedById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT
);
CREATE UNIQUE INDEX "employee_statutory_profiles_inst_id_key" ON "employee_statutory_profiles"("institutionId","id");
CREATE UNIQUE INDEX "employee_statutory_profiles_employee_key" ON "employee_statutory_profiles"("institutionId","employeeProfileId");
CREATE INDEX "employee_statutory_profiles_pan_idx" ON "employee_statutory_profiles"("institutionId","panNumber");
CREATE INDEX "employee_statutory_profiles_uan_idx" ON "employee_statutory_profiles"("institutionId","uanNumber");
CREATE INDEX "employee_statutory_profiles_esi_idx" ON "employee_statutory_profiles"("institutionId","esiNumber");

CREATE TABLE "payroll_statutory_filings" (
 "id" TEXT PRIMARY KEY, "institutionId" TEXT NOT NULL REFERENCES "institutions"("id") ON DELETE CASCADE,
 "payrollRunId" TEXT NOT NULL, "ruleType" TEXT NOT NULL, "reportingPeriod" TEXT NOT NULL,
 "status" TEXT NOT NULL DEFAULT 'NEEDS_DATA', "employeeCount" INTEGER NOT NULL DEFAULT 0,
 "employeeTotal" DECIMAL(16,2) NOT NULL DEFAULT 0, "employerTotal" DECIMAL(16,2) NOT NULL DEFAULT 0,
 "totalRemittance" DECIMAL(16,2) NOT NULL DEFAULT 0, "dueDate" DATE,
 "filingPayload" JSONB NOT NULL, "validationIssues" JSONB, "exportCsv" TEXT,
 "externalPortalReference" TEXT, "challanReference" TEXT, "remittanceDate" DATE,
 "remittanceAmount" DECIMAL(16,2), "filedAt" TIMESTAMP(3), "filedById" TEXT,
 "remittedAt" TIMESTAMP(3), "remittedById" TEXT, "approvedAt" TIMESTAMP(3), "approvedById" TEXT,
 "reviewNote" TEXT, "createdById" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "payroll_statutory_filings_payroll_fk" FOREIGN KEY ("institutionId","payrollRunId") REFERENCES "payroll_runs"("institutionId","id") ON DELETE CASCADE,
 CONSTRAINT "payroll_statutory_filings_creator_fk" FOREIGN KEY ("institutionId","createdById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT,
 CONSTRAINT "payroll_statutory_filings_approver_fk" FOREIGN KEY ("institutionId","approvedById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT,
 CONSTRAINT "payroll_statutory_filings_filer_fk" FOREIGN KEY ("institutionId","filedById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT,
 CONSTRAINT "payroll_statutory_filings_remitter_fk" FOREIGN KEY ("institutionId","remittedById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT,
 CONSTRAINT "payroll_statutory_filings_type_check" CHECK ("ruleType" IN ('PF','ESI','TDS')),
 CONSTRAINT "payroll_statutory_filings_status_check" CHECK ("status" IN ('NEEDS_DATA','PREPARED','APPROVED','FILED','RETURNED','REMITTED','RECONCILED'))
);
CREATE UNIQUE INDEX "payroll_statutory_filings_inst_id_key" ON "payroll_statutory_filings"("institutionId","id");
CREATE UNIQUE INDEX "payroll_statutory_filings_run_type_key" ON "payroll_statutory_filings"("institutionId","payrollRunId","ruleType");
CREATE INDEX "payroll_statutory_filings_due_idx" ON "payroll_statutory_filings"("institutionId","ruleType","status","dueDate");
CREATE INDEX "payroll_statutory_filings_period_idx" ON "payroll_statutory_filings"("institutionId","reportingPeriod","ruleType");

CREATE TABLE "employee_certificates" (
 "id" TEXT PRIMARY KEY, "institutionId" TEXT NOT NULL REFERENCES "institutions"("id") ON DELETE CASCADE,
 "employeeProfileId" TEXT NOT NULL, "certificateType" TEXT NOT NULL, "serialNumber" TEXT NOT NULL,
 "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "validUntil" DATE, "status" TEXT NOT NULL DEFAULT 'ISSUED',
 "payload" JSONB NOT NULL, "renderedHtml" TEXT NOT NULL, "issuedById" TEXT NOT NULL,
 "revokedAt" TIMESTAMP(3), "revokedById" TEXT, "revocationReason" TEXT,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "employee_certificates_employee_fk" FOREIGN KEY ("institutionId","employeeProfileId") REFERENCES "employee_profiles"("institutionId","id") ON DELETE CASCADE,
 CONSTRAINT "employee_certificates_issuer_fk" FOREIGN KEY ("institutionId","issuedById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT,
 CONSTRAINT "employee_certificates_revoker_fk" FOREIGN KEY ("institutionId","revokedById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT,
 CONSTRAINT "employee_certificates_status_check" CHECK ("status" IN ('ISSUED','REVOKED'))
);
CREATE UNIQUE INDEX "employee_certificates_inst_id_key" ON "employee_certificates"("institutionId","id");
CREATE UNIQUE INDEX "employee_certificates_serial_key" ON "employee_certificates"("institutionId","serialNumber");
CREATE INDEX "employee_certificates_employee_issued_idx" ON "employee_certificates"("institutionId","employeeProfileId","issuedAt");

CREATE TABLE "compliance_inspections" (
 "id" TEXT PRIMARY KEY, "institutionId" TEXT NOT NULL REFERENCES "institutions"("id") ON DELETE CASCADE,
 "complianceItemId" TEXT NOT NULL, "inspectionDate" DATE NOT NULL, "authority" TEXT NOT NULL,
 "inspectorName" TEXT, "findings" TEXT NOT NULL, "correctiveActions" TEXT, "evidenceReference" TEXT,
 "evidenceFileAssetId" TEXT, "status" TEXT NOT NULL DEFAULT 'RECORDED', "nextInspectionDate" DATE,
 "createdById" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "compliance_inspections_item_fk" FOREIGN KEY ("institutionId","complianceItemId") REFERENCES "compliance_register_items"("institutionId","id") ON DELETE CASCADE,
 CONSTRAINT "compliance_inspections_creator_fk" FOREIGN KEY ("institutionId","createdById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT,
 CONSTRAINT "compliance_inspections_file_fk" FOREIGN KEY ("evidenceFileAssetId") REFERENCES "file_assets"("id") ON DELETE SET NULL,
 CONSTRAINT "compliance_inspections_status_check" CHECK ("status" IN ('RECORDED','FOLLOW_UP_REQUIRED','CLOSED'))
);
CREATE UNIQUE INDEX "compliance_inspections_inst_id_key" ON "compliance_inspections"("institutionId","id");
CREATE INDEX "compliance_inspections_item_date_idx" ON "compliance_inspections"("institutionId","complianceItemId","inspectionDate");
CREATE INDEX "compliance_inspections_followup_idx" ON "compliance_inspections"("institutionId","status","nextInspectionDate");

CREATE TABLE "institutional_legal_documents" (
 "id" TEXT PRIMARY KEY, "institutionId" TEXT NOT NULL REFERENCES "institutions"("id") ON DELETE CASCADE,
 "documentType" TEXT NOT NULL, "title" TEXT NOT NULL, "contractNumber" TEXT, "counterparty" TEXT,
 "description" TEXT, "effectiveFrom" DATE, "effectiveTo" DATE, "renewalDate" DATE,
 "noticePeriodDays" INTEGER NOT NULL DEFAULT 30, "ownerId" TEXT NOT NULL, "fileAssetId" TEXT,
 "externalReference" TEXT, "status" TEXT NOT NULL DEFAULT 'ACTIVE', "metadata" JSONB,
 "createdById" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "institutional_legal_documents_owner_fk" FOREIGN KEY ("institutionId","ownerId") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT,
 CONSTRAINT "institutional_legal_documents_creator_fk" FOREIGN KEY ("institutionId","createdById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT,
 CONSTRAINT "institutional_legal_documents_file_fk" FOREIGN KEY ("fileAssetId") REFERENCES "file_assets"("id") ON DELETE SET NULL,
 CONSTRAINT "institutional_legal_documents_notice_check" CHECK ("noticePeriodDays" BETWEEN 0 AND 3650)
);
CREATE UNIQUE INDEX "institutional_legal_documents_inst_id_key" ON "institutional_legal_documents"("institutionId","id");
CREATE INDEX "institutional_legal_documents_type_status_idx" ON "institutional_legal_documents"("institutionId","documentType","status");
CREATE INDEX "institutional_legal_documents_renewal_idx" ON "institutional_legal_documents"("institutionId","renewalDate","status");
CREATE INDEX "institutional_legal_documents_end_idx" ON "institutional_legal_documents"("institutionId","effectiveTo","status");

CREATE TABLE "communication_templates" (
 "id" TEXT PRIMARY KEY, "institutionId" TEXT NOT NULL REFERENCES "institutions"("id") ON DELETE CASCADE,
 "code" TEXT NOT NULL, "name" TEXT NOT NULL, "channel" TEXT NOT NULL, "purpose" TEXT NOT NULL,
 "subject" TEXT, "body" TEXT NOT NULL, "variables" JSONB, "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
 "createdById" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "communication_templates_creator_fk" FOREIGN KEY ("institutionId","createdById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT,
 CONSTRAINT "communication_templates_channel_check" CHECK ("channel" IN ('EMAIL','SMS','WHATSAPP','PUSH'))
);
CREATE UNIQUE INDEX "communication_templates_inst_id_key" ON "communication_templates"("institutionId","id");
CREATE UNIQUE INDEX "communication_templates_code_key" ON "communication_templates"("institutionId","code");
CREATE INDEX "communication_templates_channel_purpose_idx" ON "communication_templates"("institutionId","channel","purpose","isActive");

CREATE TABLE "communication_campaigns" (
 "id" TEXT PRIMARY KEY, "institutionId" TEXT NOT NULL REFERENCES "institutions"("id") ON DELETE CASCADE,
 "title" TEXT NOT NULL, "channel" TEXT NOT NULL, "purpose" TEXT NOT NULL, "templateId" TEXT NOT NULL,
 "contentSnapshot" JSONB NOT NULL, "targetSegment" JSONB NOT NULL, "scheduleAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "status" TEXT NOT NULL DEFAULT 'READY', "maxAttempts" INTEGER NOT NULL DEFAULT 3, "retryDelaySeconds" INTEGER NOT NULL DEFAULT 120,
 "totalRecipients" INTEGER NOT NULL DEFAULT 0, "skippedRecipients" INTEGER NOT NULL DEFAULT 0,
 "startedAt" TIMESTAMP(3), "completedAt" TIMESTAMP(3), "createdById" TEXT NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "communication_campaigns_template_fk" FOREIGN KEY ("institutionId","templateId") REFERENCES "communication_templates"("institutionId","id") ON DELETE RESTRICT,
 CONSTRAINT "communication_campaigns_creator_fk" FOREIGN KEY ("institutionId","createdById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT,
 CONSTRAINT "communication_campaigns_channel_check" CHECK ("channel" IN ('EMAIL','SMS','WHATSAPP','PUSH')),
 CONSTRAINT "communication_campaigns_attempts_check" CHECK ("maxAttempts" BETWEEN 1 AND 10 AND "retryDelaySeconds" BETWEEN 15 AND 86400)
);
CREATE UNIQUE INDEX "communication_campaigns_inst_id_key" ON "communication_campaigns"("institutionId","id");
CREATE INDEX "communication_campaigns_status_schedule_idx" ON "communication_campaigns"("institutionId","status","scheduleAt");
CREATE INDEX "communication_campaigns_created_idx" ON "communication_campaigns"("institutionId","createdAt");

CREATE TABLE "communication_campaign_recipients" (
 "id" TEXT PRIMARY KEY, "institutionId" TEXT NOT NULL REFERENCES "institutions"("id") ON DELETE CASCADE,
 "campaignId" TEXT NOT NULL, "userId" TEXT NOT NULL, "idempotencyKey" TEXT NOT NULL,
 "status" TEXT NOT NULL DEFAULT 'PENDING', "attempts" INTEGER NOT NULL DEFAULT 0,
 "nextAttemptAt" TIMESTAMP(3), "lastAttemptAt" TIMESTAMP(3), "providerMessageId" TEXT,
 "lastError" TEXT, "sentAt" TIMESTAMP(3), "deliveredAt" TIMESTAMP(3),
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "communication_campaign_recipient_campaign_fk" FOREIGN KEY ("institutionId","campaignId") REFERENCES "communication_campaigns"("institutionId","id") ON DELETE CASCADE,
 CONSTRAINT "communication_campaign_recipient_user_fk" FOREIGN KEY ("institutionId","userId") REFERENCES "users"("institutionId","id") ON DELETE CASCADE,
 CONSTRAINT "communication_campaign_recipient_status_check" CHECK ("status" IN ('PENDING','PROCESSING','RETRY','SENT','DELIVERED','FAILED','SKIPPED'))
);
CREATE UNIQUE INDEX "communication_campaign_recipients_inst_id_key" ON "communication_campaign_recipients"("institutionId","id");
CREATE UNIQUE INDEX "communication_campaign_recipients_key" ON "communication_campaign_recipients"("institutionId","idempotencyKey");
CREATE UNIQUE INDEX "communication_campaign_recipients_campaign_user_key" ON "communication_campaign_recipients"("institutionId","campaignId","userId");
CREATE INDEX "communication_campaign_recipients_queue_idx" ON "communication_campaign_recipients"("institutionId","campaignId","status","nextAttemptAt");
CREATE INDEX "communication_campaign_recipients_user_idx" ON "communication_campaign_recipients"("institutionId","userId","createdAt");

CREATE TABLE "push_devices" (
 "id" TEXT PRIMARY KEY, "institutionId" TEXT NOT NULL REFERENCES "institutions"("id") ON DELETE CASCADE,
 "userId" TEXT NOT NULL, "platform" TEXT NOT NULL, "token" TEXT NOT NULL, "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
 "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "push_devices_user_fk" FOREIGN KEY ("institutionId","userId") REFERENCES "users"("institutionId","id") ON DELETE CASCADE,
 CONSTRAINT "push_devices_platform_check" CHECK ("platform" IN ('ANDROID','IOS','WEB'))
);
CREATE UNIQUE INDEX "push_devices_inst_id_key" ON "push_devices"("institutionId","id");
CREATE UNIQUE INDEX "push_devices_token_key" ON "push_devices"("institutionId","token");
CREATE INDEX "push_devices_user_active_idx" ON "push_devices"("institutionId","userId","isActive");

CREATE TABLE "communication_automation_rules" (
 "id" TEXT PRIMARY KEY, "institutionId" TEXT NOT NULL REFERENCES "institutions"("id") ON DELETE CASCADE,
 "code" TEXT NOT NULL, "eventName" TEXT NOT NULL, "templateId" TEXT NOT NULL, "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
 "createdById" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "communication_automation_rule_template_fk" FOREIGN KEY ("institutionId","templateId") REFERENCES "communication_templates"("institutionId","id") ON DELETE RESTRICT,
 CONSTRAINT "communication_automation_rule_creator_fk" FOREIGN KEY ("institutionId","createdById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT
);
CREATE UNIQUE INDEX "communication_automation_rules_inst_id_key" ON "communication_automation_rules"("institutionId","id");
CREATE UNIQUE INDEX "communication_automation_rules_code_key" ON "communication_automation_rules"("institutionId","code");
CREATE INDEX "communication_automation_rules_event_idx" ON "communication_automation_rules"("institutionId","eventName","isActive");

CREATE TABLE "communication_automation_events" (
 "id" TEXT PRIMARY KEY, "institutionId" TEXT NOT NULL REFERENCES "institutions"("id") ON DELETE CASCADE,
 "ruleId" TEXT NOT NULL, "domainEventId" TEXT NOT NULL, "userId" TEXT, "status" TEXT NOT NULL DEFAULT 'QUEUED',
 "campaignId" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "communication_automation_event_rule_fk" FOREIGN KEY ("institutionId","ruleId") REFERENCES "communication_automation_rules"("institutionId","id") ON DELETE CASCADE,
 CONSTRAINT "communication_automation_event_user_fk" FOREIGN KEY ("institutionId","userId") REFERENCES "users"("institutionId","id") ON DELETE SET NULL,
 CONSTRAINT "communication_automation_event_campaign_fk" FOREIGN KEY ("institutionId","campaignId") REFERENCES "communication_campaigns"("institutionId","id") ON DELETE SET NULL,
 CONSTRAINT "communication_automation_event_outbox_fk" FOREIGN KEY ("domainEventId") REFERENCES "domain_event_outbox"("id") ON DELETE CASCADE
);
CREATE UNIQUE INDEX "communication_automation_events_inst_id_key" ON "communication_automation_events"("institutionId","id");
CREATE UNIQUE INDEX "communication_automation_events_rule_event_key" ON "communication_automation_events"("institutionId","ruleId","domainEventId");
CREATE INDEX "communication_automation_events_status_created_idx" ON "communication_automation_events"("institutionId","status","createdAt");
