CREATE TABLE "employee_expense_claims" (
  "id" TEXT NOT NULL,
  "institutionId" TEXT NOT NULL,
  "employeeProfileId" TEXT NOT NULL,
  "claimNumber" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "merchantName" TEXT,
  "description" TEXT NOT NULL,
  "incurredOn" DATE NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'INR',
  "requestedAmount" DECIMAL(12,2) NOT NULL,
  "approvedAmount" DECIMAL(12,2),
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "submittedAt" TIMESTAMP(3),
  "reviewedById" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "reviewNote" TEXT,
  "paidById" TEXT,
  "paidAt" TIMESTAMP(3),
  "paymentReference" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "employee_expense_claims_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "employee_expense_claims_institution_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "employee_expense_claims_employee_tenant_fkey" FOREIGN KEY ("institutionId","employeeProfileId") REFERENCES "employee_profiles"("institutionId","id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "employee_expense_claims_reviewer_tenant_fkey" FOREIGN KEY ("institutionId","reviewedById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "employee_expense_claims_payer_tenant_fkey" FOREIGN KEY ("institutionId","paidById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "employee_expense_claims_amount_check" CHECK ("requestedAmount" > 0 AND ("approvedAmount" IS NULL OR ("approvedAmount" >= 0 AND "approvedAmount" <= "requestedAmount"))),
  CONSTRAINT "employee_expense_claims_status_check" CHECK ("status" IN ('DRAFT','SUBMITTED','APPROVED','REJECTED','PAID','VOID'))
);
CREATE UNIQUE INDEX "employee_expense_claims_institution_id_key" ON "employee_expense_claims"("institutionId","id");
CREATE UNIQUE INDEX "employee_expense_claims_number_key" ON "employee_expense_claims"("institutionId","claimNumber");
CREATE INDEX "employee_expense_claims_employee_date_idx" ON "employee_expense_claims"("institutionId","employeeProfileId","incurredOn");
CREATE INDEX "employee_expense_claims_status_submitted_idx" ON "employee_expense_claims"("institutionId","status","submittedAt");

CREATE TABLE "employee_expense_events" (
  "id" TEXT NOT NULL,
  "institutionId" TEXT NOT NULL,
  "claimId" TEXT NOT NULL,
  "fromStatus" TEXT,
  "toStatus" TEXT NOT NULL,
  "note" TEXT,
  "amount" DECIMAL(12,2),
  "changedById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "employee_expense_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "employee_expense_events_institution_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "employee_expense_events_claim_tenant_fkey" FOREIGN KEY ("institutionId","claimId") REFERENCES "employee_expense_claims"("institutionId","id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "employee_expense_events_actor_tenant_fkey" FOREIGN KEY ("institutionId","changedById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "employee_expense_events_claim_created_idx" ON "employee_expense_events"("institutionId","claimId","createdAt");

CREATE TABLE "employee_advance_requests" (
  "id" TEXT NOT NULL,
  "institutionId" TEXT NOT NULL,
  "employeeProfileId" TEXT NOT NULL,
  "advanceNumber" TEXT NOT NULL,
  "purpose" TEXT NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'INR',
  "requestedAmount" DECIMAL(12,2) NOT NULL,
  "approvedAmount" DECIMAL(12,2),
  "disbursedAmount" DECIMAL(12,2),
  "repaidAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "outstandingAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "approvedById" TEXT,
  "approvedAt" TIMESTAMP(3),
  "approvalNote" TEXT,
  "disbursedById" TEXT,
  "disbursedAt" TIMESTAMP(3),
  "disbursementReference" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "employee_advance_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "employee_advance_requests_institution_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "employee_advance_requests_employee_tenant_fkey" FOREIGN KEY ("institutionId","employeeProfileId") REFERENCES "employee_profiles"("institutionId","id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "employee_advance_requests_approver_tenant_fkey" FOREIGN KEY ("institutionId","approvedById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "employee_advance_requests_disburser_tenant_fkey" FOREIGN KEY ("institutionId","disbursedById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "employee_advance_requests_amount_check" CHECK ("requestedAmount" > 0 AND ("approvedAmount" IS NULL OR ("approvedAmount" >= 0 AND "approvedAmount" <= "requestedAmount")) AND ("disbursedAmount" IS NULL OR ("disbursedAmount" >= 0 AND "disbursedAmount" <= "approvedAmount")) AND "repaidAmount" >= 0 AND "outstandingAmount" >= 0),
  CONSTRAINT "employee_advance_requests_status_check" CHECK ("status" IN ('PENDING','APPROVED','REJECTED','DISBURSED','PARTIALLY_REPAID','SETTLED','VOID'))
);
CREATE UNIQUE INDEX "employee_advance_requests_institution_id_key" ON "employee_advance_requests"("institutionId","id");
CREATE UNIQUE INDEX "employee_advance_requests_number_key" ON "employee_advance_requests"("institutionId","advanceNumber");
CREATE INDEX "employee_advance_requests_employee_requested_idx" ON "employee_advance_requests"("institutionId","employeeProfileId","requestedAt");
CREATE INDEX "employee_advance_requests_status_requested_idx" ON "employee_advance_requests"("institutionId","status","requestedAt");

CREATE TABLE "employee_advance_repayments" (
  "id" TEXT NOT NULL,
  "institutionId" TEXT NOT NULL,
  "advanceId" TEXT NOT NULL,
  "amount" DECIMAL(12,2) NOT NULL,
  "repaymentDate" DATE NOT NULL,
  "method" TEXT NOT NULL,
  "reference" TEXT,
  "note" TEXT,
  "recordedById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "employee_advance_repayments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "employee_advance_repayments_institution_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "employee_advance_repayments_advance_tenant_fkey" FOREIGN KEY ("institutionId","advanceId") REFERENCES "employee_advance_requests"("institutionId","id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "employee_advance_repayments_actor_tenant_fkey" FOREIGN KEY ("institutionId","recordedById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "employee_advance_repayments_amount_check" CHECK ("amount" > 0)
);
CREATE UNIQUE INDEX "employee_advance_repayments_institution_id_key" ON "employee_advance_repayments"("institutionId","id");
CREATE INDEX "employee_advance_repayments_advance_date_idx" ON "employee_advance_repayments"("institutionId","advanceId","repaymentDate");

CREATE TABLE "employee_advance_events" (
  "id" TEXT NOT NULL,
  "institutionId" TEXT NOT NULL,
  "advanceId" TEXT NOT NULL,
  "fromStatus" TEXT,
  "toStatus" TEXT NOT NULL,
  "note" TEXT,
  "amount" DECIMAL(12,2),
  "changedById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "employee_advance_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "employee_advance_events_institution_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "employee_advance_events_advance_tenant_fkey" FOREIGN KEY ("institutionId","advanceId") REFERENCES "employee_advance_requests"("institutionId","id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "employee_advance_events_actor_tenant_fkey" FOREIGN KEY ("institutionId","changedById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "employee_advance_events_advance_created_idx" ON "employee_advance_events"("institutionId","advanceId","createdAt");
