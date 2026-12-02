CREATE TABLE "employee_training_programs" (
  "id" TEXT NOT NULL,
  "institutionId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "programType" TEXT NOT NULL,
  "provider" TEXT,
  "description" TEXT,
  "deliveryMode" TEXT NOT NULL DEFAULT 'ONSITE',
  "venue" TEXT,
  "startDate" DATE NOT NULL,
  "endDate" DATE NOT NULL,
  "durationHours" DECIMAL(7,2) NOT NULL,
  "capacity" INTEGER,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "employee_training_programs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "employee_training_programs_institution_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "employee_training_programs_creator_tenant_fkey" FOREIGN KEY ("institutionId","createdById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "employee_training_programs_type_check" CHECK ("programType" IN ('FDP','WORKSHOP','SEMINAR','WEBINAR','CERTIFICATION','OTHER')),
  CONSTRAINT "employee_training_programs_mode_check" CHECK ("deliveryMode" IN ('ONSITE','ONLINE','HYBRID')),
  CONSTRAINT "employee_training_programs_dates_check" CHECK ("endDate">="startDate" AND "durationHours">0),
  CONSTRAINT "employee_training_programs_capacity_check" CHECK ("capacity" IS NULL OR "capacity">0),
  CONSTRAINT "employee_training_programs_status_check" CHECK ("status" IN ('DRAFT','PUBLISHED','CLOSED','CANCELLED'))
);
CREATE UNIQUE INDEX "employee_training_programs_institution_id_key" ON "employee_training_programs"("institutionId","id");
CREATE UNIQUE INDEX "employee_training_programs_code_key" ON "employee_training_programs"("institutionId","code");
CREATE INDEX "employee_training_programs_status_start_idx" ON "employee_training_programs"("institutionId","status","startDate");

CREATE TABLE "employee_training_enrollments" (
  "id" TEXT NOT NULL,
  "institutionId" TEXT NOT NULL,
  "programId" TEXT NOT NULL,
  "employeeProfileId" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'REGISTERED',
  "attendancePercent" DECIMAL(5,2) NOT NULL DEFAULT 0,
  "completionDate" DATE,
  "certificateReference" TEXT,
  "certificateIssuedAt" TIMESTAMP(3),
  "verifiedById" TEXT,
  "completionNote" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "employee_training_enrollments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "employee_training_enrollments_institution_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "employee_training_enrollments_program_tenant_fkey" FOREIGN KEY ("institutionId","programId") REFERENCES "employee_training_programs"("institutionId","id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "employee_training_enrollments_employee_tenant_fkey" FOREIGN KEY ("institutionId","employeeProfileId") REFERENCES "employee_profiles"("institutionId","id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "employee_training_enrollments_verifier_tenant_fkey" FOREIGN KEY ("institutionId","verifiedById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "employee_training_enrollments_status_check" CHECK ("status" IN ('REGISTERED','ATTENDED','COMPLETED','NOT_COMPLETED','CANCELLED')),
  CONSTRAINT "employee_training_enrollments_attendance_check" CHECK ("attendancePercent" BETWEEN 0 AND 100)
);
CREATE UNIQUE INDEX "employee_training_enrollments_institution_id_key" ON "employee_training_enrollments"("institutionId","id");
CREATE UNIQUE INDEX "employee_training_enrollments_program_employee_key" ON "employee_training_enrollments"("institutionId","programId","employeeProfileId");
CREATE INDEX "employee_training_enrollments_employee_status_idx" ON "employee_training_enrollments"("institutionId","employeeProfileId","status");
CREATE INDEX "employee_training_enrollments_program_status_idx" ON "employee_training_enrollments"("institutionId","programId","status");

CREATE TABLE "employee_appraisal_cycles" (
  "id" TEXT NOT NULL,
  "institutionId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "periodStart" DATE NOT NULL,
  "periodEnd" DATE NOT NULL,
  "dueDate" DATE,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "employee_appraisal_cycles_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "employee_appraisal_cycles_institution_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "employee_appraisal_cycles_creator_tenant_fkey" FOREIGN KEY ("institutionId","createdById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "employee_appraisal_cycles_dates_check" CHECK ("periodEnd">="periodStart"),
  CONSTRAINT "employee_appraisal_cycles_status_check" CHECK ("status" IN ('DRAFT','OPEN','CLOSED'))
);
CREATE UNIQUE INDEX "employee_appraisal_cycles_institution_id_key" ON "employee_appraisal_cycles"("institutionId","id");
CREATE UNIQUE INDEX "employee_appraisal_cycles_name_period_key" ON "employee_appraisal_cycles"("institutionId","name","periodStart");
CREATE INDEX "employee_appraisal_cycles_status_period_idx" ON "employee_appraisal_cycles"("institutionId","status","periodStart","periodEnd");

CREATE TABLE "employee_appraisals" (
  "id" TEXT NOT NULL,
  "institutionId" TEXT NOT NULL,
  "cycleId" TEXT NOT NULL,
  "employeeProfileId" TEXT NOT NULL,
  "reviewerId" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "selfSummary" TEXT,
  "managerSummary" TEXT,
  "overallScore" DECIMAL(5,2),
  "submittedAt" TIMESTAMP(3),
  "reviewedById" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "acknowledgedAt" TIMESTAMP(3),
  "employeeAckNote" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "employee_appraisals_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "employee_appraisals_institution_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "employee_appraisals_cycle_tenant_fkey" FOREIGN KEY ("institutionId","cycleId") REFERENCES "employee_appraisal_cycles"("institutionId","id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "employee_appraisals_employee_tenant_fkey" FOREIGN KEY ("institutionId","employeeProfileId") REFERENCES "employee_profiles"("institutionId","id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "employee_appraisals_reviewer_tenant_fkey" FOREIGN KEY ("institutionId","reviewerId") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "employee_appraisals_reviewedBy_tenant_fkey" FOREIGN KEY ("institutionId","reviewedById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "employee_appraisals_status_check" CHECK ("status" IN ('DRAFT','SELF_SUBMITTED','REVIEWED','ACKNOWLEDGED')),
  CONSTRAINT "employee_appraisals_score_check" CHECK ("overallScore" IS NULL OR "overallScore" BETWEEN 0 AND 100)
);
CREATE UNIQUE INDEX "employee_appraisals_institution_id_key" ON "employee_appraisals"("institutionId","id");
CREATE UNIQUE INDEX "employee_appraisals_cycle_employee_key" ON "employee_appraisals"("institutionId","cycleId","employeeProfileId");
CREATE INDEX "employee_appraisals_employee_status_idx" ON "employee_appraisals"("institutionId","employeeProfileId","status");
CREATE INDEX "employee_appraisals_reviewer_status_idx" ON "employee_appraisals"("institutionId","reviewerId","status");

CREATE TABLE "employee_appraisal_kpis" (
  "id" TEXT NOT NULL,
  "institutionId" TEXT NOT NULL,
  "appraisalId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "weightPercent" DECIMAL(5,2) NOT NULL DEFAULT 0,
  "selfRating" INTEGER,
  "reviewerRating" INTEGER,
  "reviewerComment" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "employee_appraisal_kpis_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "employee_appraisal_kpis_institution_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "employee_appraisal_kpis_appraisal_tenant_fkey" FOREIGN KEY ("institutionId","appraisalId") REFERENCES "employee_appraisals"("institutionId","id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "employee_appraisal_kpis_weight_check" CHECK ("weightPercent" BETWEEN 0 AND 100),
  CONSTRAINT "employee_appraisal_kpis_ratings_check" CHECK (("selfRating" IS NULL OR "selfRating" BETWEEN 1 AND 5) AND ("reviewerRating" IS NULL OR "reviewerRating" BETWEEN 1 AND 5))
);
CREATE UNIQUE INDEX "employee_appraisal_kpis_code_key" ON "employee_appraisal_kpis"("institutionId","appraisalId","code");
CREATE INDEX "employee_appraisal_kpis_appraisal_idx" ON "employee_appraisal_kpis"("institutionId","appraisalId");

CREATE TABLE "employee_workload_plans" (
  "id" TEXT NOT NULL,
  "institutionId" TEXT NOT NULL,
  "employeeProfileId" TEXT NOT NULL,
  "periodStart" DATE NOT NULL,
  "periodEnd" DATE NOT NULL,
  "teachingHours" DECIMAL(7,2) NOT NULL DEFAULT 0,
  "labHours" DECIMAL(7,2) NOT NULL DEFAULT 0,
  "researchHours" DECIMAL(7,2) NOT NULL DEFAULT 0,
  "mentoringHours" DECIMAL(7,2) NOT NULL DEFAULT 0,
  "administrativeHours" DECIMAL(7,2) NOT NULL DEFAULT 0,
  "notes" TEXT,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "createdById" TEXT NOT NULL,
  "approvedById" TEXT,
  "approvedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "employee_workload_plans_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "employee_workload_plans_institution_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "employee_workload_plans_employee_tenant_fkey" FOREIGN KEY ("institutionId","employeeProfileId") REFERENCES "employee_profiles"("institutionId","id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "employee_workload_plans_creator_tenant_fkey" FOREIGN KEY ("institutionId","createdById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "employee_workload_plans_approver_tenant_fkey" FOREIGN KEY ("institutionId","approvedById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "employee_workload_plans_dates_check" CHECK ("periodEnd">="periodStart"),
  CONSTRAINT "employee_workload_plans_hours_check" CHECK ("teachingHours">=0 AND "labHours">=0 AND "researchHours">=0 AND "mentoringHours">=0 AND "administrativeHours">=0),
  CONSTRAINT "employee_workload_plans_status_check" CHECK ("status" IN ('DRAFT','APPROVED','ARCHIVED'))
);
CREATE UNIQUE INDEX "employee_workload_plans_institution_id_key" ON "employee_workload_plans"("institutionId","id");
CREATE INDEX "employee_workload_plans_employee_period_idx" ON "employee_workload_plans"("institutionId","employeeProfileId","periodStart","periodEnd");
CREATE INDEX "employee_workload_plans_status_period_idx" ON "employee_workload_plans"("institutionId","status","periodStart");

CREATE TABLE "employee_benefit_enrollments" (
  "id" TEXT NOT NULL,
  "institutionId" TEXT NOT NULL,
  "employeeProfileId" TEXT NOT NULL,
  "benefitType" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "planName" TEXT NOT NULL,
  "maskedPolicyReference" TEXT,
  "coverageAmount" DECIMAL(14,2),
  "annualPremium" DECIMAL(12,2),
  "currency" TEXT NOT NULL DEFAULT 'INR',
  "effectiveFrom" DATE NOT NULL,
  "effectiveTo" DATE,
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "notes" TEXT,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "employee_benefit_enrollments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "employee_benefit_enrollments_institution_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "employee_benefit_enrollments_employee_tenant_fkey" FOREIGN KEY ("institutionId","employeeProfileId") REFERENCES "employee_profiles"("institutionId","id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "employee_benefit_enrollments_creator_tenant_fkey" FOREIGN KEY ("institutionId","createdById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "employee_benefit_enrollments_dates_check" CHECK ("effectiveTo" IS NULL OR "effectiveTo">="effectiveFrom"),
  CONSTRAINT "employee_benefit_enrollments_amount_check" CHECK (("coverageAmount" IS NULL OR "coverageAmount">=0) AND ("annualPremium" IS NULL OR "annualPremium">=0)),
  CONSTRAINT "employee_benefit_enrollments_status_check" CHECK ("status" IN ('ACTIVE','EXPIRED','TERMINATED'))
);
CREATE UNIQUE INDEX "employee_benefit_enrollments_institution_id_key" ON "employee_benefit_enrollments"("institutionId","id");
CREATE INDEX "employee_benefit_enrollments_employee_status_idx" ON "employee_benefit_enrollments"("institutionId","employeeProfileId","status","effectiveFrom");
CREATE INDEX "employee_benefit_enrollments_type_status_idx" ON "employee_benefit_enrollments"("institutionId","benefitType","status");
