-- Structured evaluation scorecards on existing placement interview/test participant records.

ALTER TABLE "placement_test_participants"
ADD COLUMN "evaluationCriteria" JSONB,
ADD COLUMN "evaluatedById" TEXT,
ADD COLUMN "evaluatedAt" TIMESTAMP(3);

ALTER TABLE "placement_interview_participants"
ADD COLUMN "score" DOUBLE PRECISION,
ADD COLUMN "rating" DOUBLE PRECISION,
ADD COLUMN "evaluationCriteria" JSONB,
ADD COLUMN "evaluatedById" TEXT,
ADD COLUMN "evaluatedAt" TIMESTAMP(3);

ALTER TABLE "placement_test_participants"
ADD CONSTRAINT "placement_test_participants_evaluatedById_fkey"
FOREIGN KEY ("evaluatedById") REFERENCES "users"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "placement_interview_participants"
ADD CONSTRAINT "placement_interview_participants_evaluatedById_fkey"
FOREIGN KEY ("evaluatedById") REFERENCES "users"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "placement_test_participants_evaluatedById_evaluatedAt_idx"
ON "placement_test_participants"("evaluatedById", "evaluatedAt");

CREATE INDEX "placement_interview_participants_evaluatedById_evaluatedAt_idx"
ON "placement_interview_participants"("evaluatedById", "evaluatedAt");
