CREATE TABLE "accreditation_frameworks" (
 "id" TEXT NOT NULL,"institutionId" TEXT NOT NULL,"code" TEXT NOT NULL,"name" TEXT NOT NULL,
 "frameworkType" TEXT NOT NULL,"version" TEXT,"cycleStart" DATE,"cycleEnd" DATE,
 "status" TEXT NOT NULL DEFAULT 'DRAFT',"createdById" TEXT NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "accreditation_frameworks_pkey" PRIMARY KEY ("id"),
 CONSTRAINT "accreditation_frameworks_institution_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT "accreditation_frameworks_creator_tenant_fkey" FOREIGN KEY ("institutionId","createdById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT "accreditation_frameworks_type_check" CHECK ("frameworkType" IN ('IQAC','NAAC','NBA')),
 CONSTRAINT "accreditation_frameworks_status_check" CHECK ("status" IN ('DRAFT','ACTIVE','ARCHIVED')),
 CONSTRAINT "accreditation_frameworks_dates_check" CHECK ("cycleEnd" IS NULL OR "cycleStart" IS NULL OR "cycleEnd">="cycleStart")
);
CREATE UNIQUE INDEX "accreditation_frameworks_institution_id_key" ON "accreditation_frameworks"("institutionId","id");
CREATE UNIQUE INDEX "accreditation_frameworks_code_key" ON "accreditation_frameworks"("institutionId","code");
CREATE INDEX "accreditation_frameworks_type_status_idx" ON "accreditation_frameworks"("institutionId","frameworkType","status");

CREATE TABLE "accreditation_criteria" (
 "id" TEXT NOT NULL,"institutionId" TEXT NOT NULL,"frameworkId" TEXT NOT NULL,"code" TEXT NOT NULL,
 "title" TEXT NOT NULL,"description" TEXT,"weightPercent" DECIMAL(6,2) NOT NULL DEFAULT 0,"status" TEXT NOT NULL DEFAULT 'ACTIVE',
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "accreditation_criteria_pkey" PRIMARY KEY ("id"),
 CONSTRAINT "accreditation_criteria_institution_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT "accreditation_criteria_framework_tenant_fkey" FOREIGN KEY ("institutionId","frameworkId") REFERENCES "accreditation_frameworks"("institutionId","id") ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT "accreditation_criteria_weight_check" CHECK ("weightPercent" BETWEEN 0 AND 100)
);
CREATE UNIQUE INDEX "accreditation_criteria_institution_id_key" ON "accreditation_criteria"("institutionId","id");
CREATE UNIQUE INDEX "accreditation_criteria_code_key" ON "accreditation_criteria"("institutionId","frameworkId","code");
CREATE INDEX "accreditation_criteria_framework_status_idx" ON "accreditation_criteria"("institutionId","frameworkId","status");

CREATE TABLE "accreditation_evidence" (
 "id" TEXT NOT NULL,"institutionId" TEXT NOT NULL,"criterionId" TEXT NOT NULL,"title" TEXT NOT NULL,
 "evidenceType" TEXT NOT NULL,"academicYear" TEXT,"description" TEXT,"fileAssetId" TEXT,"externalReference" TEXT,
 "version" INTEGER NOT NULL DEFAULT 1,"status" TEXT NOT NULL DEFAULT 'DRAFT',"collectedById" TEXT NOT NULL,
 "verifiedById" TEXT,"verifiedAt" TIMESTAMP(3),"verificationNote" TEXT,"checksum" TEXT,
 "validFrom" DATE,"validTo" DATE,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "accreditation_evidence_pkey" PRIMARY KEY ("id"),
 CONSTRAINT "accreditation_evidence_institution_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT "accreditation_evidence_criterion_tenant_fkey" FOREIGN KEY ("institutionId","criterionId") REFERENCES "accreditation_criteria"("institutionId","id") ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT "accreditation_evidence_file_fkey" FOREIGN KEY ("fileAssetId") REFERENCES "file_assets"("id") ON DELETE SET NULL ON UPDATE CASCADE,
 CONSTRAINT "accreditation_evidence_collector_tenant_fkey" FOREIGN KEY ("institutionId","collectedById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT "accreditation_evidence_verifier_tenant_fkey" FOREIGN KEY ("institutionId","verifiedById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT "accreditation_evidence_version_check" CHECK ("version">0),
 CONSTRAINT "accreditation_evidence_status_check" CHECK ("status" IN ('DRAFT','SUBMITTED','VERIFIED','REJECTED','ARCHIVED')),
 CONSTRAINT "accreditation_evidence_dates_check" CHECK ("validTo" IS NULL OR "validFrom" IS NULL OR "validTo">="validFrom")
);
CREATE UNIQUE INDEX "accreditation_evidence_institution_id_key" ON "accreditation_evidence"("institutionId","id");
CREATE INDEX "accreditation_evidence_criterion_status_idx" ON "accreditation_evidence"("institutionId","criterionId","status");
CREATE INDEX "accreditation_evidence_year_type_idx" ON "accreditation_evidence"("institutionId","academicYear","evidenceType");

CREATE TABLE "accreditation_action_taken_reports" (
 "id" TEXT NOT NULL,"institutionId" TEXT NOT NULL,"criterionId" TEXT NOT NULL,"title" TEXT NOT NULL,
 "actionRequired" TEXT NOT NULL,"department" TEXT,"ownerId" TEXT,"createdById" TEXT NOT NULL,
 "dueDate" DATE,"status" TEXT NOT NULL DEFAULT 'OPEN',"completedAt" TIMESTAMP(3),"completionNote" TEXT,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "accreditation_action_taken_reports_pkey" PRIMARY KEY ("id"),
 CONSTRAINT "accreditation_action_taken_reports_institution_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT "accreditation_action_taken_reports_criterion_tenant_fkey" FOREIGN KEY ("institutionId","criterionId") REFERENCES "accreditation_criteria"("institutionId","id") ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT "accreditation_action_taken_reports_owner_tenant_fkey" FOREIGN KEY ("institutionId","ownerId") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT "accreditation_action_taken_reports_creator_tenant_fkey" FOREIGN KEY ("institutionId","createdById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT "accreditation_action_taken_reports_status_check" CHECK ("status" IN ('OPEN','IN_PROGRESS','COMPLETED','OVERDUE'))
);
CREATE UNIQUE INDEX "accreditation_action_taken_reports_institution_id_key" ON "accreditation_action_taken_reports"("institutionId","id");
CREATE INDEX "accreditation_action_taken_reports_criterion_status_idx" ON "accreditation_action_taken_reports"("institutionId","criterionId","status");
CREATE INDEX "accreditation_action_taken_reports_owner_due_idx" ON "accreditation_action_taken_reports"("institutionId","ownerId","status","dueDate");

CREATE TABLE "accreditation_deadlines" (
 "id" TEXT NOT NULL,"institutionId" TEXT NOT NULL,"frameworkId" TEXT,"title" TEXT NOT NULL,"description" TEXT,
 "dueDate" DATE NOT NULL,"status" TEXT NOT NULL DEFAULT 'OPEN',"assignedToId" TEXT,"createdById" TEXT NOT NULL,
 "completedAt" TIMESTAMP(3),"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "accreditation_deadlines_pkey" PRIMARY KEY ("id"),
 CONSTRAINT "accreditation_deadlines_institution_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT "accreditation_deadlines_framework_tenant_fkey" FOREIGN KEY ("institutionId","frameworkId") REFERENCES "accreditation_frameworks"("institutionId","id") ON DELETE SET NULL ON UPDATE CASCADE,
 CONSTRAINT "accreditation_deadlines_assignee_tenant_fkey" FOREIGN KEY ("institutionId","assignedToId") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT "accreditation_deadlines_creator_tenant_fkey" FOREIGN KEY ("institutionId","createdById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT "accreditation_deadlines_status_check" CHECK ("status" IN ('OPEN','COMPLETED','CANCELLED'))
);
CREATE UNIQUE INDEX "accreditation_deadlines_institution_id_key" ON "accreditation_deadlines"("institutionId","id");
CREATE INDEX "accreditation_deadlines_status_due_idx" ON "accreditation_deadlines"("institutionId","status","dueDate");

CREATE TABLE "institution_quality_indicators" (
 "id" TEXT NOT NULL,"institutionId" TEXT NOT NULL,"criterionId" TEXT,"departmentId" TEXT,"code" TEXT NOT NULL,
 "label" TEXT NOT NULL,"periodStart" DATE NOT NULL,"periodEnd" DATE NOT NULL,"numericValue" DECIMAL(16,4) NOT NULL,
 "unit" TEXT NOT NULL,"sourceReference" TEXT,"verificationStatus" TEXT NOT NULL DEFAULT 'UNVERIFIED',
 "recordedById" TEXT NOT NULL,"recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "institution_quality_indicators_pkey" PRIMARY KEY ("id"),
 CONSTRAINT "institution_quality_indicators_institution_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT "institution_quality_indicators_criterion_tenant_fkey" FOREIGN KEY ("institutionId","criterionId") REFERENCES "accreditation_criteria"("institutionId","id") ON DELETE SET NULL ON UPDATE CASCADE,
 CONSTRAINT "institution_quality_indicators_department_tenant_fkey" FOREIGN KEY ("institutionId","departmentId") REFERENCES "departments"("institutionId","id") ON DELETE SET NULL ON UPDATE CASCADE,
 CONSTRAINT "institution_quality_indicators_recorder_tenant_fkey" FOREIGN KEY ("institutionId","recordedById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT "institution_quality_indicators_period_check" CHECK ("periodEnd">="periodStart"),
 CONSTRAINT "institution_quality_indicators_status_check" CHECK ("verificationStatus" IN ('UNVERIFIED','VERIFIED','REJECTED'))
);
CREATE UNIQUE INDEX "institution_quality_indicators_institution_id_key" ON "institution_quality_indicators"("institutionId","id");
CREATE INDEX "institution_quality_indicators_criterion_period_idx" ON "institution_quality_indicators"("institutionId","criterionId","periodStart","periodEnd");
CREATE INDEX "institution_quality_indicators_department_period_idx" ON "institution_quality_indicators"("institutionId","departmentId","code","periodStart");

CREATE TABLE "accreditation_submissions" (
 "id" TEXT NOT NULL,"institutionId" TEXT NOT NULL,"frameworkId" TEXT,"reportType" TEXT NOT NULL,"reportingPeriod" TEXT NOT NULL,
 "title" TEXT NOT NULL,"status" TEXT NOT NULL DEFAULT 'DRAFT',"validationSummary" TEXT,"submissionReference" TEXT,
 "submittedAt" TIMESTAMP(3),"createdById" TEXT NOT NULL,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "accreditation_submissions_pkey" PRIMARY KEY ("id"),
 CONSTRAINT "accreditation_submissions_institution_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT "accreditation_submissions_framework_tenant_fkey" FOREIGN KEY ("institutionId","frameworkId") REFERENCES "accreditation_frameworks"("institutionId","id") ON DELETE SET NULL ON UPDATE CASCADE,
 CONSTRAINT "accreditation_submissions_creator_tenant_fkey" FOREIGN KEY ("institutionId","createdById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT "accreditation_submissions_report_type_check" CHECK ("reportType" IN ('AQAR','SSR','SELF_STUDY','NBA_SAR','OTHER')),
 CONSTRAINT "accreditation_submissions_status_check" CHECK ("status" IN ('DRAFT','IN_REVIEW','READY','SUBMITTED','ACCEPTED','RETURNED'))
);
CREATE UNIQUE INDEX "accreditation_submissions_institution_id_key" ON "accreditation_submissions"("institutionId","id");
CREATE UNIQUE INDEX "accreditation_submissions_title_period_key" ON "accreditation_submissions"("institutionId","reportType","reportingPeriod","title");
CREATE INDEX "accreditation_submissions_status_type_idx" ON "accreditation_submissions"("institutionId","status","reportType");
