CREATE TABLE "work_shifts" (
  "id" TEXT NOT NULL,
  "institutionId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "startTime" TEXT NOT NULL,
  "endTime" TEXT NOT NULL,
  "timeZone" TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  "graceMinutes" INTEGER NOT NULL DEFAULT 0,
  "breakMinutes" INTEGER NOT NULL DEFAULT 0,
  "weeklyOffDays" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[],
  "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "work_shifts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "work_shifts_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "work_shifts_graceMinutes_check" CHECK ("graceMinutes" BETWEEN 0 AND 240),
  CONSTRAINT "work_shifts_breakMinutes_check" CHECK ("breakMinutes" BETWEEN 0 AND 600),
  CONSTRAINT "work_shifts_weeklyOffDays_check" CHECK (array_position("weeklyOffDays", 0) IS NULL OR array_position("weeklyOffDays", 0) >= 0)
);
CREATE UNIQUE INDEX "work_shifts_institutionId_code_key" ON "work_shifts"("institutionId", "code");
CREATE UNIQUE INDEX "work_shifts_institutionId_id_key" ON "work_shifts"("institutionId", "id");
CREATE INDEX "work_shifts_institutionId_isActive_idx" ON "work_shifts"("institutionId", "isActive");

CREATE TABLE "employee_shift_assignments" (
  "id" TEXT NOT NULL,
  "institutionId" TEXT NOT NULL,
  "employeeProfileId" TEXT NOT NULL,
  "shiftId" TEXT NOT NULL,
  "effectiveFrom" DATE NOT NULL,
  "effectiveTo" DATE,
  "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
  "assignedById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "employee_shift_assignments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "employee_shift_assignments_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "employee_shift_assignments_employee_tenant_fkey" FOREIGN KEY ("institutionId", "employeeProfileId") REFERENCES "employee_profiles"("institutionId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "employee_shift_assignments_shift_tenant_fkey" FOREIGN KEY ("institutionId", "shiftId") REFERENCES "work_shifts"("institutionId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "employee_shift_assignments_assignedBy_tenant_fkey" FOREIGN KEY ("institutionId", "assignedById") REFERENCES "users"("institutionId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "employee_shift_assignments_date_check" CHECK ("effectiveTo" IS NULL OR "effectiveTo" >= "effectiveFrom")
);
CREATE UNIQUE INDEX "employee_shift_assignments_institutionId_id_key" ON "employee_shift_assignments"("institutionId", "id");
CREATE INDEX "employee_shift_assignments_employee_dates_idx" ON "employee_shift_assignments"("institutionId", "employeeProfileId", "effectiveFrom", "effectiveTo");
CREATE INDEX "employee_shift_assignments_shift_date_idx" ON "employee_shift_assignments"("institutionId", "shiftId", "effectiveFrom");

CREATE TABLE "employee_attendance_events" (
  "id" TEXT NOT NULL,
  "institutionId" TEXT NOT NULL,
  "employeeProfileId" TEXT NOT NULL,
  "workDate" DATE NOT NULL,
  "eventType" TEXT NOT NULL,
  "source" TEXT NOT NULL DEFAULT 'MANUAL',
  "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "recordedById" TEXT NOT NULL,
  "idempotencyKey" TEXT,
  "externalEventId" TEXT,
  "deviceIdentifier" TEXT,
  "note" TEXT,
  CONSTRAINT "employee_attendance_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "employee_attendance_events_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "employee_attendance_events_employee_tenant_fkey" FOREIGN KEY ("institutionId", "employeeProfileId") REFERENCES "employee_profiles"("institutionId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "employee_attendance_events_recordedBy_tenant_fkey" FOREIGN KEY ("institutionId", "recordedById") REFERENCES "users"("institutionId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "employee_attendance_events_type_check" CHECK ("eventType" IN ('IN', 'OUT', 'BREAK_START', 'BREAK_END')),
  CONSTRAINT "employee_attendance_events_source_check" CHECK ("source" IN ('MANUAL', 'ADMIN', 'DEVICE', 'API'))
);
CREATE UNIQUE INDEX "employee_attendance_events_institutionId_idempotencyKey_key" ON "employee_attendance_events"("institutionId", "idempotencyKey");
CREATE UNIQUE INDEX "employee_attendance_events_external_event_key" ON "employee_attendance_events"("institutionId", "source", "externalEventId");
CREATE INDEX "employee_attendance_events_workdate_idx" ON "employee_attendance_events"("institutionId", "employeeProfileId", "workDate", "recordedAt");
CREATE INDEX "employee_attendance_events_date_type_idx" ON "employee_attendance_events"("institutionId", "workDate", "eventType");

CREATE TABLE "employee_attendance_days" (
  "id" TEXT NOT NULL,
  "institutionId" TEXT NOT NULL,
  "employeeProfileId" TEXT NOT NULL,
  "shiftId" TEXT NOT NULL,
  "workDate" DATE NOT NULL,
  "firstIn" TIMESTAMP(3),
  "lastOut" TIMESTAMP(3),
  "totalWorkMinutes" INTEGER NOT NULL DEFAULT 0,
  "breakMinutes" INTEGER NOT NULL DEFAULT 0,
  "lateMinutes" INTEGER NOT NULL DEFAULT 0,
  "earlyLeaveMinutes" INTEGER NOT NULL DEFAULT 0,
  "overtimeMinutes" INTEGER NOT NULL DEFAULT 0,
  "status" TEXT NOT NULL DEFAULT 'INCOMPLETE',
  "reviewedById" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "reviewNote" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "employee_attendance_days_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "employee_attendance_days_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "employee_attendance_days_employee_tenant_fkey" FOREIGN KEY ("institutionId", "employeeProfileId") REFERENCES "employee_profiles"("institutionId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "employee_attendance_days_shift_tenant_fkey" FOREIGN KEY ("institutionId", "shiftId") REFERENCES "work_shifts"("institutionId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "employee_attendance_days_reviewer_tenant_fkey" FOREIGN KEY ("institutionId", "reviewedById") REFERENCES "users"("institutionId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "employee_attendance_days_institutionId_id_key" ON "employee_attendance_days"("institutionId", "id");
CREATE UNIQUE INDEX "employee_attendance_days_employee_workdate_key" ON "employee_attendance_days"("institutionId", "employeeProfileId", "workDate");
CREATE INDEX "employee_attendance_days_date_status_idx" ON "employee_attendance_days"("institutionId", "workDate", "status");
CREATE INDEX "employee_attendance_days_employee_date_idx" ON "employee_attendance_days"("institutionId", "employeeProfileId", "workDate");

CREATE TABLE "employee_overtime_requests" (
  "id" TEXT NOT NULL,
  "institutionId" TEXT NOT NULL,
  "employeeProfileId" TEXT NOT NULL,
  "attendanceDayId" TEXT NOT NULL,
  "requestedMinutes" INTEGER NOT NULL,
  "approvedMinutes" INTEGER,
  "reason" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reviewedById" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "reviewNote" TEXT,
  CONSTRAINT "employee_overtime_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "employee_overtime_requests_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "employee_overtime_requests_employee_tenant_fkey" FOREIGN KEY ("institutionId", "employeeProfileId") REFERENCES "employee_profiles"("institutionId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "employee_overtime_requests_day_tenant_fkey" FOREIGN KEY ("institutionId", "attendanceDayId") REFERENCES "employee_attendance_days"("institutionId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "employee_overtime_requests_reviewer_tenant_fkey" FOREIGN KEY ("institutionId", "reviewedById") REFERENCES "users"("institutionId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "employee_overtime_requests_minutes_check" CHECK ("requestedMinutes" > 0 AND ("approvedMinutes" IS NULL OR "approvedMinutes" >= 0))
);
CREATE UNIQUE INDEX "employee_overtime_requests_institutionId_id_key" ON "employee_overtime_requests"("institutionId", "id");
CREATE UNIQUE INDEX "employee_overtime_requests_employee_day_key" ON "employee_overtime_requests"("institutionId", "employeeProfileId", "attendanceDayId");
CREATE INDEX "employee_overtime_requests_status_requested_idx" ON "employee_overtime_requests"("institutionId", "status", "requestedAt");
CREATE INDEX "employee_overtime_requests_employee_requested_idx" ON "employee_overtime_requests"("institutionId", "employeeProfileId", "requestedAt");
