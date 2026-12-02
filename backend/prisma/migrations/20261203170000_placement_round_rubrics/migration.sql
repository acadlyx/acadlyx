-- Configurable evaluator rubrics for the existing placement interview and test rounds.
ALTER TABLE "placement_tests"
ADD COLUMN "evaluationCriteria" JSONB;

ALTER TABLE "placement_interviews"
ADD COLUMN "evaluationCriteria" JSONB;
