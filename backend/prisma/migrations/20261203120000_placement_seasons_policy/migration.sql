-- Placement seasons, scoped coordinators and immutable policy revisions.
-- This migration is forward-only and preserves all existing placement rows.

CREATE TABLE "placement_seasons" (
  "id" TEXT NOT NULL,
  "institutionId" TEXT NOT NULL,
  "academicYearId" TEXT,
  "name" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "startsAt" TIMESTAMP(3),
  "endsAt" TIMESTAMP(3),
  "registrationOpensAt" TIMESTAMP(3),
  "registrationDeadline" TIMESTAMP(3),
  "applicationDeadline" TIMESTAMP(3),
  "tpoUserId" TEXT,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "placement_seasons_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "placement_seasons_institutionId_code_key"
ON "placement_seasons"("institutionId", "code");
CREATE INDEX "placement_seasons_institutionId_status_registrationDeadline_idx"
ON "placement_seasons"("institutionId", "status", "registrationDeadline");
CREATE INDEX "placement_seasons_institutionId_academicYearId_idx"
ON "placement_seasons"("institutionId", "academicYearId");

ALTER TABLE "placement_seasons"
ADD CONSTRAINT "placement_seasons_institutionId_fkey"
FOREIGN KEY ("institutionId") REFERENCES "institutions"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "placement_seasons"
ADD CONSTRAINT "placement_seasons_academicYearId_fkey"
FOREIGN KEY ("academicYearId") REFERENCES "academic_years"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "placement_seasons"
ADD CONSTRAINT "placement_seasons_tpoUserId_fkey"
FOREIGN KEY ("tpoUserId") REFERENCES "users"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "placement_seasons"
ADD CONSTRAINT "placement_seasons_createdById_fkey"
FOREIGN KEY ("createdById") REFERENCES "users"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "placement_season_batches" (
  "id" TEXT NOT NULL,
  "institutionId" TEXT NOT NULL,
  "seasonId" TEXT NOT NULL,
  "batchId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "placement_season_batches_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "placement_season_batches_seasonId_batchId_key"
ON "placement_season_batches"("seasonId", "batchId");
CREATE INDEX "placement_season_batches_institutionId_batchId_idx"
ON "placement_season_batches"("institutionId", "batchId");

ALTER TABLE "placement_season_batches"
ADD CONSTRAINT "placement_season_batches_institutionId_fkey"
FOREIGN KEY ("institutionId") REFERENCES "institutions"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "placement_season_batches"
ADD CONSTRAINT "placement_season_batches_seasonId_fkey"
FOREIGN KEY ("seasonId") REFERENCES "placement_seasons"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "placement_season_batches"
ADD CONSTRAINT "placement_season_batches_batchId_fkey"
FOREIGN KEY ("batchId") REFERENCES "batches"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "placement_season_coordinators" (
  "id" TEXT NOT NULL,
  "institutionId" TEXT NOT NULL,
  "seasonId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "role" TEXT NOT NULL DEFAULT 'DEPARTMENT_COORDINATOR',
  "campusId" TEXT,
  "departmentId" TEXT,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "placement_season_coordinators_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "placement_season_coordinators_institutionId_seasonId_idx"
ON "placement_season_coordinators"("institutionId", "seasonId");
CREATE INDEX "placement_season_coordinators_institutionId_userId_idx"
ON "placement_season_coordinators"("institutionId", "userId");
CREATE INDEX "placement_season_coordinators_institutionId_departmentId_idx"
ON "placement_season_coordinators"("institutionId", "departmentId");
CREATE INDEX "placement_season_coordinators_institutionId_campusId_idx"
ON "placement_season_coordinators"("institutionId", "campusId");

ALTER TABLE "placement_season_coordinators"
ADD CONSTRAINT "placement_season_coordinators_institutionId_fkey"
FOREIGN KEY ("institutionId") REFERENCES "institutions"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "placement_season_coordinators"
ADD CONSTRAINT "placement_season_coordinators_seasonId_fkey"
FOREIGN KEY ("seasonId") REFERENCES "placement_seasons"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "placement_season_coordinators"
ADD CONSTRAINT "placement_season_coordinators_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "users"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "placement_season_coordinators"
ADD CONSTRAINT "placement_season_coordinators_campusId_fkey"
FOREIGN KEY ("campusId") REFERENCES "campuses"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "placement_season_coordinators"
ADD CONSTRAINT "placement_season_coordinators_departmentId_fkey"
FOREIGN KEY ("departmentId") REFERENCES "departments"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "placement_season_coordinators"
ADD CONSTRAINT "placement_season_coordinators_createdById_fkey"
FOREIGN KEY ("createdById") REFERENCES "users"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "placement_season_policy_revisions" (
  "id" TEXT NOT NULL,
  "institutionId" TEXT NOT NULL,
  "seasonId" TEXT NOT NULL,
  "version" INTEGER NOT NULL,
  "policy" JSONB NOT NULL,
  "changeReason" TEXT NOT NULL,
  "effectiveAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "placement_season_policy_revisions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "placement_season_policy_revisions_seasonId_version_key"
ON "placement_season_policy_revisions"("seasonId", "version");
CREATE INDEX "placement_season_policy_revisions_institutionId_seasonId_effectiveAt_idx"
ON "placement_season_policy_revisions"("institutionId", "seasonId", "effectiveAt");

ALTER TABLE "placement_season_policy_revisions"
ADD CONSTRAINT "placement_season_policy_revisions_institutionId_fkey"
FOREIGN KEY ("institutionId") REFERENCES "institutions"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "placement_season_policy_revisions"
ADD CONSTRAINT "placement_season_policy_revisions_seasonId_fkey"
FOREIGN KEY ("seasonId") REFERENCES "placement_seasons"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "placement_season_policy_revisions"
ADD CONSTRAINT "placement_season_policy_revisions_createdById_fkey"
FOREIGN KEY ("createdById") REFERENCES "users"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "placement_drives"
ADD COLUMN "seasonId" TEXT;
CREATE INDEX "placement_drives_institutionId_seasonId_status_idx"
ON "placement_drives"("institutionId", "seasonId", "status");
ALTER TABLE "placement_drives"
ADD CONSTRAINT "placement_drives_seasonId_fkey"
FOREIGN KEY ("seasonId") REFERENCES "placement_seasons"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
