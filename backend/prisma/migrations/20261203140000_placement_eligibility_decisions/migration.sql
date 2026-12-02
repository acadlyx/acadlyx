-- Persist explainable eligibility evaluations and reasoned, student-specific
-- overrides. Overrides are revocable and only one may be active per student
-- and drive. No existing placement records are modified or deleted.

CREATE TABLE "placement_eligibility_decisions" (
  "id" TEXT NOT NULL,
  "institutionId" TEXT NOT NULL,
  "driveId" TEXT NOT NULL,
  "studentId" TEXT NOT NULL,
  "policyVersion" TEXT NOT NULL,
  "sourceVersion" TEXT NOT NULL,
  "eligible" BOOLEAN NOT NULL,
  "overrideApplied" BOOLEAN NOT NULL DEFAULT FALSE,
  "criteria" JSONB NOT NULL,
  "reasons" JSONB NOT NULL,
  "evaluatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "placement_eligibility_decisions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "placement_eligibility_decisions_institutionId_driveId_studentId_policyVersion_sourceVersion_key"
ON "placement_eligibility_decisions"("institutionId", "driveId", "studentId", "policyVersion", "sourceVersion");
CREATE INDEX "placement_eligibility_decisions_institutionId_driveId_eligible_evaluatedAt_idx"
ON "placement_eligibility_decisions"("institutionId", "driveId", "eligible", "evaluatedAt");
CREATE INDEX "placement_eligibility_decisions_institutionId_studentId_evaluatedAt_idx"
ON "placement_eligibility_decisions"("institutionId", "studentId", "evaluatedAt");

ALTER TABLE "placement_eligibility_decisions"
ADD CONSTRAINT "placement_eligibility_decisions_institutionId_fkey"
FOREIGN KEY ("institutionId") REFERENCES "institutions"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "placement_eligibility_decisions"
ADD CONSTRAINT "placement_eligibility_decisions_driveId_fkey"
FOREIGN KEY ("driveId") REFERENCES "placement_drives"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "placement_eligibility_decisions"
ADD CONSTRAINT "placement_eligibility_decisions_studentId_fkey"
FOREIGN KEY ("studentId") REFERENCES "users"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "placement_eligibility_overrides" (
  "id" TEXT NOT NULL,
  "institutionId" TEXT NOT NULL,
  "driveId" TEXT NOT NULL,
  "studentId" TEXT NOT NULL,
  "policyVersion" TEXT NOT NULL,
  "sourceVersion" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "createdById" TEXT NOT NULL,
  "revokedAt" TIMESTAMP(3),
  "revokedById" TEXT,
  "revocationReason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "placement_eligibility_overrides_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "placement_eligibility_overrides_institutionId_driveId_studentId_revokedAt_idx"
ON "placement_eligibility_overrides"("institutionId", "driveId", "studentId", "revokedAt");
CREATE INDEX "placement_eligibility_overrides_institutionId_createdAt_idx"
ON "placement_eligibility_overrides"("institutionId", "createdAt");
CREATE UNIQUE INDEX "placement_eligibility_overrides_one_active_per_student_drive_policy_source"
ON "placement_eligibility_overrides"("institutionId", "driveId", "studentId", "policyVersion", "sourceVersion")
WHERE "revokedAt" IS NULL;

ALTER TABLE "placement_eligibility_overrides"
ADD CONSTRAINT "placement_eligibility_overrides_institutionId_fkey"
FOREIGN KEY ("institutionId") REFERENCES "institutions"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "placement_eligibility_overrides"
ADD CONSTRAINT "placement_eligibility_overrides_driveId_fkey"
FOREIGN KEY ("driveId") REFERENCES "placement_drives"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "placement_eligibility_overrides"
ADD CONSTRAINT "placement_eligibility_overrides_studentId_fkey"
FOREIGN KEY ("studentId") REFERENCES "users"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "placement_eligibility_overrides"
ADD CONSTRAINT "placement_eligibility_overrides_createdById_fkey"
FOREIGN KEY ("createdById") REFERENCES "users"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "placement_eligibility_overrides"
ADD CONSTRAINT "placement_eligibility_overrides_revokedById_fkey"
FOREIGN KEY ("revokedById") REFERENCES "users"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
