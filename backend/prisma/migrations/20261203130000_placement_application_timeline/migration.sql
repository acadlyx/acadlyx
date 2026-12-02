-- Persist the resume version submitted with an application and append-only
-- application stage events. Existing applications remain valid with a null
-- resume reference; no historical application rows are deleted.

ALTER TABLE "applications"
ADD COLUMN "placementResumeId" TEXT;

CREATE INDEX "applications_institutionId_placementResumeId_idx"
ON "applications"("institutionId", "placementResumeId");

ALTER TABLE "applications"
ADD CONSTRAINT "applications_placementResumeId_fkey"
FOREIGN KEY ("placementResumeId") REFERENCES "placement_resumes"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "placement_application_events" (
  "id" TEXT NOT NULL,
  "institutionId" TEXT NOT NULL,
  "applicationId" TEXT NOT NULL,
  "actorId" TEXT,
  "eventType" TEXT NOT NULL,
  "fromStatus" TEXT,
  "toStatus" TEXT,
  "visibility" TEXT NOT NULL DEFAULT 'STUDENT',
  "message" TEXT,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "placement_application_events_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "placement_application_events_institutionId_applicationId_createdAt_idx"
ON "placement_application_events"("institutionId", "applicationId", "createdAt");
CREATE INDEX "placement_application_events_institutionId_actorId_createdAt_idx"
ON "placement_application_events"("institutionId", "actorId", "createdAt");

ALTER TABLE "placement_application_events"
ADD CONSTRAINT "placement_application_events_institutionId_fkey"
FOREIGN KEY ("institutionId") REFERENCES "institutions"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "placement_application_events"
ADD CONSTRAINT "placement_application_events_applicationId_fkey"
FOREIGN KEY ("applicationId") REFERENCES "applications"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "placement_application_events"
ADD CONSTRAINT "placement_application_events_actorId_fkey"
FOREIGN KEY ("actorId") REFERENCES "users"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
