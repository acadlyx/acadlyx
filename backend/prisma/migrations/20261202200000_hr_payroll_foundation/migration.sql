CREATE TABLE "payroll_components" (
  "id" TEXT NOT NULL,
  "institutionId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "calculationType" TEXT NOT NULL,
  "isTaxable" BOOLEAN NOT NULL DEFAULT TRUE,
  "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "payroll_components_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "payroll_components_institution_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "payroll_components_category_check" CHECK ("category" IN ('EARNING','DEDUCTION')),
  CONSTRAINT "payroll_components_type_check" CHECK ("calculationType" IN ('FIXED','PERCENTAGE_OF_BASIC','PERCENTAGE_OF_GROSS'))
);
CREATE UNIQUE INDEX "payroll_components_institution_code_key" ON "payroll_components"("institutionId","code");
CREATE UNIQUE INDEX "payroll_components_institution_id_key" ON "payroll_components"("institutionId","id");
CREATE INDEX "payroll_components_institution_category_active_idx" ON "payroll_components"("institutionId","category","isActive");

CREATE TABLE "payroll_salary_structures" (
  "id" TEXT NOT NULL,
  "institutionId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'INR',
  "effectiveFrom" DATE NOT NULL,
  "effectiveTo" DATE,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "payroll_salary_structures_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "payroll_salary_structures_institution_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "payroll_salary_structures_dates_check" CHECK ("effectiveTo" IS NULL OR "effectiveTo" >= "effectiveFrom"),
  CONSTRAINT "payroll_salary_structures_status_check" CHECK ("status" IN ('DRAFT','ACTIVE','ARCHIVED'))
);
CREATE UNIQUE INDEX "payroll_salary_structures_institution_code_key" ON "payroll_salary_structures"("institutionId","code");
CREATE UNIQUE INDEX "payroll_salary_structures_institution_id_key" ON "payroll_salary_structures"("institutionId","id");
CREATE INDEX "payroll_salary_structures_institution_status_date_idx" ON "payroll_salary_structures"("institutionId","status","effectiveFrom","effectiveTo");

CREATE TABLE "payroll_structure_items" (
  "id" TEXT NOT NULL,
  "institutionId" TEXT NOT NULL,
  "salaryStructureId" TEXT NOT NULL,
  "componentId" TEXT NOT NULL,
  "amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "percentage" DECIMAL(7,4),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "payroll_structure_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "payroll_structure_items_institution_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "payroll_structure_items_structure_tenant_fkey" FOREIGN KEY ("institutionId","salaryStructureId") REFERENCES "payroll_salary_structures"("institutionId","id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "payroll_structure_items_component_tenant_fkey" FOREIGN KEY ("institutionId","componentId") REFERENCES "payroll_components"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "payroll_structure_items_amount_check" CHECK ("amount" >= 0),
  CONSTRAINT "payroll_structure_items_percentage_check" CHECK ("percentage" IS NULL OR "percentage" BETWEEN 0 AND 100)
);
CREATE UNIQUE INDEX "payroll_structure_items_structure_component_key" ON "payroll_structure_items"("institutionId","salaryStructureId","componentId");
CREATE UNIQUE INDEX "payroll_structure_items_institution_id_key" ON "payroll_structure_items"("institutionId","id");
CREATE INDEX "payroll_structure_items_structure_idx" ON "payroll_structure_items"("institutionId","salaryStructureId");

CREATE TABLE "employee_salary_assignments" (
  "id" TEXT NOT NULL,
  "institutionId" TEXT NOT NULL,
  "employeeProfileId" TEXT NOT NULL,
  "salaryStructureId" TEXT NOT NULL,
  "effectiveFrom" DATE NOT NULL,
  "effectiveTo" DATE,
  "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
  "assignedById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "employee_salary_assignments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "employee_salary_assignments_institution_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "employee_salary_assignments_employee_tenant_fkey" FOREIGN KEY ("institutionId","employeeProfileId") REFERENCES "employee_profiles"("institutionId","id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "employee_salary_assignments_structure_tenant_fkey" FOREIGN KEY ("institutionId","salaryStructureId") REFERENCES "payroll_salary_structures"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "employee_salary_assignments_assignedBy_tenant_fkey" FOREIGN KEY ("institutionId","assignedById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "employee_salary_assignments_dates_check" CHECK ("effectiveTo" IS NULL OR "effectiveTo" >= "effectiveFrom")
);
CREATE UNIQUE INDEX "employee_salary_assignments_institution_id_key" ON "employee_salary_assignments"("institutionId","id");
CREATE INDEX "employee_salary_assignments_employee_date_idx" ON "employee_salary_assignments"("institutionId","employeeProfileId","effectiveFrom","effectiveTo");
CREATE INDEX "employee_salary_assignments_structure_date_idx" ON "employee_salary_assignments"("institutionId","salaryStructureId","effectiveFrom");

CREATE TABLE "payroll_statutory_rules" (
  "id" TEXT NOT NULL,
  "institutionId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "ruleType" TEXT NOT NULL,
  "contributionSide" TEXT NOT NULL,
  "calculationBase" TEXT NOT NULL,
  "ratePercent" DECIMAL(7,4) NOT NULL DEFAULT 0,
  "fixedAmount" DECIMAL(12,2),
  "calculationCap" DECIMAL(12,2),
  "isApplicable" BOOLEAN NOT NULL DEFAULT FALSE,
  "verificationStatus" TEXT NOT NULL DEFAULT 'DRAFT',
  "jurisdiction" TEXT,
  "referenceUrl" TEXT,
  "verificationNote" TEXT,
  "effectiveFrom" DATE NOT NULL,
  "effectiveTo" DATE,
  "verifiedById" TEXT,
  "verifiedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "payroll_statutory_rules_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "payroll_statutory_rules_institution_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "payroll_statutory_rules_verifiedBy_tenant_fkey" FOREIGN KEY ("institutionId","verifiedById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "payroll_statutory_rules_type_check" CHECK ("ruleType" IN ('PF','ESI','TDS','OTHER')),
  CONSTRAINT "payroll_statutory_rules_side_check" CHECK ("contributionSide" IN ('EMPLOYEE','EMPLOYER','BOTH')),
  CONSTRAINT "payroll_statutory_rules_base_check" CHECK ("calculationBase" IN ('BASIC','GROSS','TAXABLE_GROSS')),
  CONSTRAINT "payroll_statutory_rules_status_check" CHECK ("verificationStatus" IN ('DRAFT','VERIFIED','SUSPENDED')),
  CONSTRAINT "payroll_statutory_rules_dates_check" CHECK ("effectiveTo" IS NULL OR "effectiveTo" >= "effectiveFrom"),
  CONSTRAINT "payroll_statutory_rules_amount_check" CHECK ("ratePercent" BETWEEN 0 AND 100 AND ("fixedAmount" IS NULL OR "fixedAmount" >= 0) AND ("calculationCap" IS NULL OR "calculationCap" >= 0))
);
CREATE UNIQUE INDEX "payroll_statutory_rules_institution_code_key" ON "payroll_statutory_rules"("institutionId","code");
CREATE UNIQUE INDEX "payroll_statutory_rules_institution_id_key" ON "payroll_statutory_rules"("institutionId","id");
CREATE INDEX "payroll_statutory_rules_effective_idx" ON "payroll_statutory_rules"("institutionId","isApplicable","verificationStatus","effectiveFrom","effectiveTo");

CREATE TABLE "payroll_runs" (
  "id" TEXT NOT NULL,
  "institutionId" TEXT NOT NULL,
  "periodStart" DATE NOT NULL,
  "periodEnd" DATE NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'INR',
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "employeeCount" INTEGER NOT NULL DEFAULT 0,
  "grossTotal" DECIMAL(16,2) NOT NULL DEFAULT 0,
  "employeeDeductions" DECIMAL(16,2) NOT NULL DEFAULT 0,
  "employerContributions" DECIMAL(16,2) NOT NULL DEFAULT 0,
  "netTotal" DECIMAL(16,2) NOT NULL DEFAULT 0,
  "createdById" TEXT NOT NULL,
  "approvedById" TEXT,
  "approvedAt" TIMESTAMP(3),
  "reviewNote" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "payroll_runs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "payroll_runs_institution_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "payroll_runs_createdBy_tenant_fkey" FOREIGN KEY ("institutionId","createdById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "payroll_runs_approvedBy_tenant_fkey" FOREIGN KEY ("institutionId","approvedById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "payroll_runs_period_check" CHECK ("periodEnd" >= "periodStart"),
  CONSTRAINT "payroll_runs_status_check" CHECK ("status" IN ('DRAFT','APPROVED','REJECTED','PAID','VOID'))
);
CREATE UNIQUE INDEX "payroll_runs_institution_id_key" ON "payroll_runs"("institutionId","id");
CREATE UNIQUE INDEX "payroll_runs_period_key" ON "payroll_runs"("institutionId","periodStart","periodEnd");
CREATE INDEX "payroll_runs_status_period_idx" ON "payroll_runs"("institutionId","status","periodStart");

CREATE TABLE "payroll_lines" (
  "id" TEXT NOT NULL,
  "institutionId" TEXT NOT NULL,
  "payrollRunId" TEXT NOT NULL,
  "employeeProfileId" TEXT NOT NULL,
  "salaryStructureId" TEXT NOT NULL,
  "basicAmount" DECIMAL(12,2) NOT NULL,
  "grossAmount" DECIMAL(12,2) NOT NULL,
  "employeeDeduction" DECIMAL(12,2) NOT NULL,
  "employerContribution" DECIMAL(12,2) NOT NULL,
  "netAmount" DECIMAL(12,2) NOT NULL,
  "payslipNumber" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'GENERATED',
  "generatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "payroll_lines_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "payroll_lines_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "payroll_lines_run_tenant_fkey" FOREIGN KEY ("institutionId","payrollRunId") REFERENCES "payroll_runs"("institutionId","id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "payroll_lines_employee_tenant_fkey" FOREIGN KEY ("institutionId","employeeProfileId") REFERENCES "employee_profiles"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "payroll_lines_structure_tenant_fkey" FOREIGN KEY ("institutionId","salaryStructureId") REFERENCES "payroll_salary_structures"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "payroll_lines_institution_id_key" ON "payroll_lines"("institutionId","id");
CREATE UNIQUE INDEX "payroll_lines_run_employee_key" ON "payroll_lines"("institutionId","payrollRunId","employeeProfileId");
CREATE UNIQUE INDEX "payroll_lines_payslip_key" ON "payroll_lines"("institutionId","payslipNumber");
CREATE INDEX "payroll_lines_employee_generated_idx" ON "payroll_lines"("institutionId","employeeProfileId","generatedAt");

CREATE TABLE "payroll_line_items" (
  "id" TEXT NOT NULL,
  "institutionId" TEXT NOT NULL,
  "payrollLineId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "amount" DECIMAL(12,2) NOT NULL,
  "sourceType" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "payroll_line_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "payroll_line_items_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "payroll_line_items_line_tenant_fkey" FOREIGN KEY ("institutionId","payrollLineId") REFERENCES "payroll_lines"("institutionId","id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "payroll_line_items_category_check" CHECK ("category" IN ('EARNING','DEDUCTION','EMPLOYER_CONTRIBUTION'))
);
CREATE INDEX "payroll_line_items_line_idx" ON "payroll_line_items"("institutionId","payrollLineId");
