CREATE TABLE "regulatory_reports" (
  "id" TEXT NOT NULL,
  "institutionId" TEXT NOT NULL,
  "reportType" TEXT NOT NULL,
  "reportingPeriod" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "payload" JSONB NOT NULL,
  "sourceSnapshot" JSONB NOT NULL,
  "mappingConfirmed" BOOLEAN NOT NULL DEFAULT false,
  "templateReference" TEXT,
  "mappingConfirmedById" TEXT,
  "mappingConfirmedAt" TIMESTAMP(3),
  "validationIssues" JSONB,
  "validatedAt" TIMESTAMP(3),
  "submissionReference" TEXT,
  "submittedAt" TIMESTAMP(3),
  "submittedById" TEXT,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "regulatory_reports_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "regulatory_reports_institution_fkey"
    FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "regulatory_reports_creator_tenant_fkey"
    FOREIGN KEY ("institutionId", "createdById") REFERENCES "users"("institutionId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "regulatory_reports_mapping_confirmer_tenant_fkey"
    FOREIGN KEY ("institutionId", "mappingConfirmedById") REFERENCES "users"("institutionId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "regulatory_reports_submitter_tenant_fkey"
    FOREIGN KEY ("institutionId", "submittedById") REFERENCES "users"("institutionId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "regulatory_reports_type_check" CHECK ("reportType" IN ('AISHE', 'NIRF')),
  CONSTRAINT "regulatory_reports_status_check" CHECK ("status" IN ('DRAFT', 'VALIDATION_PENDING', 'READY', 'SUBMITTED', 'ACKNOWLEDGED', 'RETURNED')),
  CONSTRAINT "regulatory_reports_version_check" CHECK ("version" > 0)
);

CREATE UNIQUE INDEX "regulatory_reports_institution_id_key"
  ON "regulatory_reports"("institutionId", "id");
CREATE UNIQUE INDEX "regulatory_reports_version_key"
  ON "regulatory_reports"("institutionId", "reportType", "reportingPeriod", "version");
CREATE INDEX "regulatory_reports_type_period_status_idx"
  ON "regulatory_reports"("institutionId", "reportType", "reportingPeriod", "status");
CREATE INDEX "regulatory_reports_status_updated_idx"
  ON "regulatory_reports"("institutionId", "status", "updatedAt");

CREATE TABLE "regulatory_report_events" (
  "id" TEXT NOT NULL,
  "institutionId" TEXT NOT NULL,
  "reportId" TEXT NOT NULL,
  "fromStatus" TEXT,
  "toStatus" TEXT NOT NULL,
  "changedById" TEXT NOT NULL,
  "note" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "regulatory_report_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "regulatory_report_events_institution_fkey"
    FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "regulatory_report_events_report_tenant_fkey"
    FOREIGN KEY ("institutionId", "reportId") REFERENCES "regulatory_reports"("institutionId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "regulatory_report_events_actor_tenant_fkey"
    FOREIGN KEY ("institutionId", "changedById") REFERENCES "users"("institutionId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "regulatory_report_events_institution_id_key"
  ON "regulatory_report_events"("institutionId", "id");
CREATE INDEX "regulatory_report_events_report_created_idx"
  ON "regulatory_report_events"("institutionId", "reportId", "createdAt");
