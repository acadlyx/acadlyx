ALTER TABLE "payroll_runs"
  ADD COLUMN "paidById" TEXT,
  ADD COLUMN "paidAt" TIMESTAMP(3),
  ADD COLUMN "paymentReference" TEXT;

CREATE TABLE "payroll_run_events" (
  "id" TEXT NOT NULL,
  "institutionId" TEXT NOT NULL,
  "payrollRunId" TEXT NOT NULL,
  "fromStatus" TEXT,
  "toStatus" TEXT NOT NULL,
  "changedById" TEXT NOT NULL,
  "note" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "payroll_run_events_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "payroll_run_events_institutionId_payrollRunId_createdAt_idx"
  ON "payroll_run_events"("institutionId", "payrollRunId", "createdAt");

ALTER TABLE "payroll_runs"
  ADD CONSTRAINT "payroll_runs_institutionId_paidById_fkey"
  FOREIGN KEY ("institutionId", "paidById") REFERENCES "users"("institutionId", "id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "payroll_run_events"
  ADD CONSTRAINT "payroll_run_events_institutionId_fkey"
  FOREIGN KEY ("institutionId") REFERENCES "institutions"("id")
  ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "payroll_run_events_institutionId_payrollRunId_fkey"
  FOREIGN KEY ("institutionId", "payrollRunId") REFERENCES "payroll_runs"("institutionId", "id")
  ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "payroll_run_events_institutionId_changedById_fkey"
  FOREIGN KEY ("institutionId", "changedById") REFERENCES "users"("institutionId", "id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
