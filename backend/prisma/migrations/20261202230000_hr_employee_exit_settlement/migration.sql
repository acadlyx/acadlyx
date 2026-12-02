CREATE TABLE "employee_exit_cases" (
 "id" TEXT NOT NULL,
 "institutionId" TEXT NOT NULL,
 "employeeProfileId" TEXT NOT NULL,
 "caseNumber" TEXT NOT NULL,
 "separationType" TEXT NOT NULL,
 "noticeDate" DATE NOT NULL,
 "proposedLastWorkingDate" DATE NOT NULL,
 "approvedLastWorkingDate" DATE,
 "reason" TEXT NOT NULL,
 "status" TEXT NOT NULL DEFAULT 'SUBMITTED',
 "createdById" TEXT NOT NULL,
 "reviewedById" TEXT,
 "reviewedAt" TIMESTAMP(3),
 "reviewNote" TEXT,
 "grossSettlement" DECIMAL(14,2) NOT NULL DEFAULT 0,
 "unpaidSalary" DECIMAL(14,2) NOT NULL DEFAULT 0,
 "leaveEncashment" DECIMAL(14,2) NOT NULL DEFAULT 0,
 "gratuityAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
 "bonusAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
 "otherSettlement" DECIMAL(14,2) NOT NULL DEFAULT 0,
 "deductions" DECIMAL(14,2) NOT NULL DEFAULT 0,
 "recoveries" DECIMAL(14,2) NOT NULL DEFAULT 0,
 "netSettlement" DECIMAL(14,2) NOT NULL DEFAULT 0,
 "settlementCurrency" TEXT NOT NULL DEFAULT 'INR',
 "settlementNote" TEXT,
 "settlementPaidById" TEXT,
 "settlementPaidAt" TIMESTAMP(3),
 "settlementPaymentReference" TEXT,
 "relievingCertificateReference" TEXT,
 "experienceCertificateReference" TEXT,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "employee_exit_cases_pkey" PRIMARY KEY ("id"),
 CONSTRAINT "employee_exit_cases_institution_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT "employee_exit_cases_employee_tenant_fkey" FOREIGN KEY ("institutionId","employeeProfileId") REFERENCES "employee_profiles"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT "employee_exit_cases_creator_tenant_fkey" FOREIGN KEY ("institutionId","createdById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT "employee_exit_cases_reviewer_tenant_fkey" FOREIGN KEY ("institutionId","reviewedById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT "employee_exit_cases_payer_tenant_fkey" FOREIGN KEY ("institutionId","settlementPaidById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT "employee_exit_cases_type_check" CHECK ("separationType" IN ('RESIGNATION','TERMINATION','RETIREMENT','CONTRACT_END')),
 CONSTRAINT "employee_exit_cases_status_check" CHECK ("status" IN ('SUBMITTED','IN_REVIEW','CLEARANCE_PENDING','SETTLEMENT_PENDING','REJECTED','COMPLETED','CANCELLED')),
 CONSTRAINT "employee_exit_cases_dates_check" CHECK ("proposedLastWorkingDate">="noticeDate"),
 CONSTRAINT "employee_exit_cases_amounts_check" CHECK ("grossSettlement">=0 AND "unpaidSalary">=0 AND "leaveEncashment">=0 AND "gratuityAmount">=0 AND "bonusAmount">=0 AND "otherSettlement">=0 AND "deductions">=0 AND "recoveries">=0 AND "netSettlement">=0)
);
CREATE UNIQUE INDEX "employee_exit_cases_institution_id_key" ON "employee_exit_cases"("institutionId","id");
CREATE UNIQUE INDEX "employee_exit_cases_number_key" ON "employee_exit_cases"("institutionId","caseNumber");
CREATE INDEX "employee_exit_cases_employee_status_idx" ON "employee_exit_cases"("institutionId","employeeProfileId","status");
CREATE INDEX "employee_exit_cases_status_date_idx" ON "employee_exit_cases"("institutionId","status","proposedLastWorkingDate");

CREATE TABLE "employee_exit_checklist_items" (
 "id" TEXT NOT NULL,"institutionId" TEXT NOT NULL,"exitCaseId" TEXT NOT NULL,
 "title" TEXT NOT NULL,"department" TEXT,"isRequired" BOOLEAN NOT NULL DEFAULT TRUE,
 "status" TEXT NOT NULL DEFAULT 'PENDING',"assignedToId" TEXT,"clearedById" TEXT,
 "clearedAt" TIMESTAMP(3),"note" TEXT,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "employee_exit_checklist_items_pkey" PRIMARY KEY ("id"),
 CONSTRAINT "employee_exit_checklist_institution_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT "employee_exit_checklist_case_tenant_fkey" FOREIGN KEY ("institutionId","exitCaseId") REFERENCES "employee_exit_cases"("institutionId","id") ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT "employee_exit_checklist_assignee_tenant_fkey" FOREIGN KEY ("institutionId","assignedToId") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT "employee_exit_checklist_clearer_tenant_fkey" FOREIGN KEY ("institutionId","clearedById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT "employee_exit_checklist_status_check" CHECK ("status" IN ('PENDING','CLEARED','WAIVED'))
);
CREATE UNIQUE INDEX "employee_exit_checklist_id_key" ON "employee_exit_checklist_items"("institutionId","id");
CREATE UNIQUE INDEX "employee_exit_checklist_title_key" ON "employee_exit_checklist_items"("institutionId","exitCaseId","title");
CREATE INDEX "employee_exit_checklist_case_status_idx" ON "employee_exit_checklist_items"("institutionId","exitCaseId","status");

CREATE TABLE "employee_exit_events" (
 "id" TEXT NOT NULL,"institutionId" TEXT NOT NULL,"exitCaseId" TEXT NOT NULL,
 "fromStatus" TEXT,"toStatus" TEXT NOT NULL,"note" TEXT,"amount" DECIMAL(14,2),
 "changedById" TEXT NOT NULL,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "employee_exit_events_pkey" PRIMARY KEY ("id"),
 CONSTRAINT "employee_exit_events_institution_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT "employee_exit_events_case_tenant_fkey" FOREIGN KEY ("institutionId","exitCaseId") REFERENCES "employee_exit_cases"("institutionId","id") ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT "employee_exit_events_actor_tenant_fkey" FOREIGN KEY ("institutionId","changedById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "employee_exit_events_case_created_idx" ON "employee_exit_events"("institutionId","exitCaseId","createdAt");
