-- Student self-registration, consent and TPO verification for placement seasons.

CREATE TABLE "placement_season_registrations" (
  "id" TEXT NOT NULL,
  "institutionId" TEXT NOT NULL,
  "seasonId" TEXT NOT NULL,
  "studentId" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "consentAcceptedAt" TIMESTAMP(3) NOT NULL,
  "undertakingAcceptedAt" TIMESTAMP(3),
  "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reviewedAt" TIMESTAMP(3),
  "reviewedById" TEXT,
  "reviewReason" TEXT,
  "profileSnapshot" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "placement_season_registrations_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "placement_season_registrations_institutionId_seasonId_studentId_key"
ON "placement_season_registrations"("institutionId", "seasonId", "studentId");
CREATE INDEX "placement_season_registrations_institutionId_seasonId_status_submittedAt_idx"
ON "placement_season_registrations"("institutionId", "seasonId", "status", "submittedAt");
CREATE INDEX "placement_season_registrations_institutionId_studentId_status_idx"
ON "placement_season_registrations"("institutionId", "studentId", "status");

ALTER TABLE "placement_season_registrations"
ADD CONSTRAINT "placement_season_registrations_institutionId_fkey"
FOREIGN KEY ("institutionId") REFERENCES "institutions"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "placement_season_registrations"
ADD CONSTRAINT "placement_season_registrations_seasonId_fkey"
FOREIGN KEY ("seasonId") REFERENCES "placement_seasons"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "placement_season_registrations"
ADD CONSTRAINT "placement_season_registrations_studentId_fkey"
FOREIGN KEY ("studentId") REFERENCES "users"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "placement_season_registrations"
ADD CONSTRAINT "placement_season_registrations_reviewedById_fkey"
FOREIGN KEY ("reviewedById") REFERENCES "users"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
