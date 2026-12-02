CREATE TABLE "institution_budgets" (
  "id" TEXT NOT NULL,"institutionId" TEXT NOT NULL,"fiscalYear" TEXT NOT NULL,"title" TEXT NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'INR',"startDate" DATE NOT NULL,"endDate" DATE NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',"notes" TEXT,
  "createdById" TEXT NOT NULL,"submittedById" TEXT,"submittedAt" TIMESTAMP(3),
  "approvedById" TEXT,"approvedAt" TIMESTAMP(3),"activatedById" TEXT,"activatedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "institution_budgets_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "institution_budgets_institution_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "institution_budgets_creator_tenant_fkey" FOREIGN KEY ("institutionId","createdById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "institution_budgets_submitter_tenant_fkey" FOREIGN KEY ("institutionId","submittedById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "institution_budgets_approver_tenant_fkey" FOREIGN KEY ("institutionId","approvedById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "institution_budgets_activator_tenant_fkey" FOREIGN KEY ("institutionId","activatedById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "institution_budgets_date_check" CHECK ("startDate" <= "endDate"),
  CONSTRAINT "institution_budgets_status_check" CHECK ("status" IN ('DRAFT','PENDING_APPROVAL','RETURNED','APPROVED','ACTIVE','CLOSED'))
);
CREATE UNIQUE INDEX "institution_budgets_institution_id_key" ON "institution_budgets"("institutionId","id");
CREATE UNIQUE INDEX "institution_budgets_fiscal_year_key" ON "institution_budgets"("institutionId","fiscalYear");
CREATE INDEX "institution_budgets_status_period_idx" ON "institution_budgets"("institutionId","status","startDate","endDate");

CREATE TABLE "institution_budget_lines" (
  "id" TEXT NOT NULL,"institutionId" TEXT NOT NULL,"budgetId" TEXT NOT NULL,"accountId" TEXT NOT NULL,
  "allocatedAmount" DECIMAL(18,2) NOT NULL,"reserveAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
  "notes" TEXT,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "institution_budget_lines_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "institution_budget_lines_institution_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "institution_budget_lines_budget_tenant_fkey" FOREIGN KEY ("institutionId","budgetId") REFERENCES "institution_budgets"("institutionId","id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "institution_budget_lines_account_tenant_fkey" FOREIGN KEY ("institutionId","accountId") REFERENCES "accounting_accounts"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "institution_budget_lines_amount_check" CHECK ("allocatedAmount" > 0 AND "reserveAmount" >= 0 AND "reserveAmount" <= "allocatedAmount")
);
CREATE UNIQUE INDEX "institution_budget_lines_institution_id_key" ON "institution_budget_lines"("institutionId","id");
CREATE UNIQUE INDEX "institution_budget_lines_budget_account_key" ON "institution_budget_lines"("institutionId","budgetId","accountId");
CREATE INDEX "institution_budget_lines_account_budget_idx" ON "institution_budget_lines"("institutionId","accountId","budgetId");

CREATE TABLE "institution_budget_events" (
  "id" TEXT NOT NULL,"institutionId" TEXT NOT NULL,"budgetId" TEXT NOT NULL,"fromStatus" TEXT,
  "toStatus" TEXT NOT NULL,"changedById" TEXT NOT NULL,"note" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "institution_budget_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "institution_budget_events_institution_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "institution_budget_events_budget_tenant_fkey" FOREIGN KEY ("institutionId","budgetId") REFERENCES "institution_budgets"("institutionId","id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "institution_budget_events_actor_tenant_fkey" FOREIGN KEY ("institutionId","changedById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "institution_budget_events_institution_id_key" ON "institution_budget_events"("institutionId","id");
CREATE INDEX "institution_budget_events_budget_created_idx" ON "institution_budget_events"("institutionId","budgetId","createdAt");
