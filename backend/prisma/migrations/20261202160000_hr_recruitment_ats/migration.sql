CREATE UNIQUE INDEX "departments_institutionId_id_key" ON "departments"("institutionId", "id");
CREATE UNIQUE INDEX "users_institutionId_id_key" ON "users"("institutionId", "id");

CREATE TABLE "hr_requisitions" (
  "id" TEXT NOT NULL,
  "institutionId" TEXT NOT NULL,
  "departmentId" TEXT,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "requirements" TEXT,
  "employmentType" TEXT NOT NULL DEFAULT 'FULL_TIME',
  "openings" INTEGER NOT NULL DEFAULT 1,
  "location" TEXT,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "openDate" TIMESTAMP(3),
  "closingDate" TIMESTAMP(3),
  "createdById" TEXT NOT NULL,
  "approvedById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "hr_requisitions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "hr_requisitions_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "hr_requisitions_departmentTenant_fkey" FOREIGN KEY ("institutionId", "departmentId") REFERENCES "departments"("institutionId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "hr_requisitions_createdByTenant_fkey" FOREIGN KEY ("institutionId", "createdById") REFERENCES "users"("institutionId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "hr_requisitions_approvedByTenant_fkey" FOREIGN KEY ("institutionId", "approvedById") REFERENCES "users"("institutionId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "hr_requisitions_institutionId_id_key" ON "hr_requisitions"("institutionId", "id");
CREATE INDEX "hr_requisitions_institutionId_status_createdAt_idx" ON "hr_requisitions"("institutionId", "status", "createdAt");
CREATE INDEX "hr_requisitions_institutionId_departmentId_status_idx" ON "hr_requisitions"("institutionId", "departmentId", "status");

CREATE TABLE "hr_applicants" (
  "id" TEXT NOT NULL,
  "institutionId" TEXT NOT NULL,
  "requisitionId" TEXT NOT NULL,
  "firstName" TEXT NOT NULL,
  "lastName" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "phone" TEXT,
  "source" TEXT,
  "coverNote" TEXT,
  "status" TEXT NOT NULL DEFAULT 'APPLIED',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "hr_applicants_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "hr_applicants_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "hr_applicants_requisitionTenant_fkey" FOREIGN KEY ("institutionId", "requisitionId") REFERENCES "hr_requisitions"("institutionId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "hr_applicants_institutionId_id_key" ON "hr_applicants"("institutionId", "id");
CREATE UNIQUE INDEX "hr_applicants_institutionId_requisitionId_email_key" ON "hr_applicants"("institutionId", "requisitionId", "email");
CREATE INDEX "hr_applicants_institutionId_status_createdAt_idx" ON "hr_applicants"("institutionId", "status", "createdAt");
CREATE INDEX "hr_applicants_institutionId_requisitionId_status_idx" ON "hr_applicants"("institutionId", "requisitionId", "status");

CREATE TABLE "hr_applicant_events" (
  "id" TEXT NOT NULL,
  "institutionId" TEXT NOT NULL,
  "applicantId" TEXT NOT NULL,
  "fromStatus" TEXT,
  "toStatus" TEXT NOT NULL,
  "note" TEXT,
  "changedById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "hr_applicant_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "hr_applicant_events_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "hr_applicant_events_applicantTenant_fkey" FOREIGN KEY ("institutionId", "applicantId") REFERENCES "hr_applicants"("institutionId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "hr_applicant_events_changedByTenant_fkey" FOREIGN KEY ("institutionId", "changedById") REFERENCES "users"("institutionId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "hr_applicant_events_institutionId_applicantId_createdAt_idx" ON "hr_applicant_events"("institutionId", "applicantId", "createdAt");
CREATE INDEX "hr_applicant_events_institutionId_toStatus_createdAt_idx" ON "hr_applicant_events"("institutionId", "toStatus", "createdAt");
