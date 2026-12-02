CREATE TABLE "accounting_accounts" (
  "id" TEXT NOT NULL,"institutionId" TEXT NOT NULL,"code" TEXT NOT NULL,"name" TEXT NOT NULL,
  "accountType" TEXT NOT NULL,"normalBalance" TEXT NOT NULL,"parentId" TEXT,"isSystem" BOOLEAN NOT NULL DEFAULT false,
  "isActive" BOOLEAN NOT NULL DEFAULT true,"description" TEXT,"createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "accounting_accounts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "accounting_accounts_institution_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "accounting_accounts_creator_tenant_fkey" FOREIGN KEY ("institutionId","createdById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "accounting_accounts_type_check" CHECK ("accountType" IN ('ASSET','LIABILITY','EQUITY','INCOME','EXPENSE')),
  CONSTRAINT "accounting_accounts_balance_check" CHECK ("normalBalance" IN ('DEBIT','CREDIT'))
);
CREATE UNIQUE INDEX "accounting_accounts_institution_id_key" ON "accounting_accounts"("institutionId","id");
ALTER TABLE "accounting_accounts"
  ADD CONSTRAINT "accounting_accounts_parent_tenant_fkey"
  FOREIGN KEY ("institutionId","parentId") REFERENCES "accounting_accounts"("institutionId","id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX "accounting_accounts_code_key" ON "accounting_accounts"("institutionId","code");
CREATE INDEX "accounting_accounts_type_active_idx" ON "accounting_accounts"("institutionId","accountType","isActive");
CREATE INDEX "accounting_accounts_parent_idx" ON "accounting_accounts"("institutionId","parentId");

CREATE TABLE "accounting_journal_entries" (
  "id" TEXT NOT NULL,"institutionId" TEXT NOT NULL,"entryNumber" TEXT NOT NULL,"entryDate" DATE NOT NULL,
  "description" TEXT NOT NULL,"referenceType" TEXT,"referenceNumber" TEXT,"status" TEXT NOT NULL DEFAULT 'DRAFT',
  "createdById" TEXT NOT NULL,"submittedById" TEXT,"submittedAt" TIMESTAMP(3),
  "approvedById" TEXT,"approvedAt" TIMESTAMP(3),"postedById" TEXT,"postedAt" TIMESTAMP(3),
  "reversedById" TEXT,"reversedAt" TIMESTAMP(3),"reversalOfId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "accounting_journal_entries_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "accounting_journal_entries_institution_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "accounting_journal_entries_creator_tenant_fkey" FOREIGN KEY ("institutionId","createdById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "accounting_journal_entries_submitter_tenant_fkey" FOREIGN KEY ("institutionId","submittedById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "accounting_journal_entries_approver_tenant_fkey" FOREIGN KEY ("institutionId","approvedById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "accounting_journal_entries_poster_tenant_fkey" FOREIGN KEY ("institutionId","postedById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "accounting_journal_entries_reverser_tenant_fkey" FOREIGN KEY ("institutionId","reversedById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "accounting_journal_entries_status_check" CHECK ("status" IN ('DRAFT','PENDING_APPROVAL','APPROVED','POSTED','REVERSED')),
  CONSTRAINT "accounting_journal_entries_not_self_reversal" CHECK ("reversalOfId" IS NULL OR "reversalOfId" <> "id")
);
CREATE UNIQUE INDEX "accounting_journal_entries_institution_id_key" ON "accounting_journal_entries"("institutionId","id");
ALTER TABLE "accounting_journal_entries"
  ADD CONSTRAINT "accounting_journal_entries_reversal_tenant_fkey"
  FOREIGN KEY ("institutionId","reversalOfId") REFERENCES "accounting_journal_entries"("institutionId","id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX "accounting_journal_entries_number_key" ON "accounting_journal_entries"("institutionId","entryNumber");
CREATE UNIQUE INDEX "accounting_journal_entries_reversal_key" ON "accounting_journal_entries"("institutionId","reversalOfId");
CREATE INDEX "accounting_journal_entries_status_date_idx" ON "accounting_journal_entries"("institutionId","status","entryDate");
CREATE INDEX "accounting_journal_entries_date_number_idx" ON "accounting_journal_entries"("institutionId","entryDate","entryNumber");

CREATE TABLE "accounting_journal_lines" (
  "id" TEXT NOT NULL,"institutionId" TEXT NOT NULL,"journalEntryId" TEXT NOT NULL,"accountId" TEXT NOT NULL,
  "lineNumber" INTEGER NOT NULL,"description" TEXT,"debit" DECIMAL(18,2) NOT NULL DEFAULT 0,"credit" DECIMAL(18,2) NOT NULL DEFAULT 0,
  CONSTRAINT "accounting_journal_lines_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "accounting_journal_lines_institution_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "accounting_journal_lines_entry_tenant_fkey" FOREIGN KEY ("institutionId","journalEntryId") REFERENCES "accounting_journal_entries"("institutionId","id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "accounting_journal_lines_account_tenant_fkey" FOREIGN KEY ("institutionId","accountId") REFERENCES "accounting_accounts"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "accounting_journal_lines_amount_check" CHECK ("debit" >= 0 AND "credit" >= 0 AND NOT ("debit" > 0 AND "credit" > 0) AND ("debit" > 0 OR "credit" > 0))
);
CREATE UNIQUE INDEX "accounting_journal_lines_institution_id_key" ON "accounting_journal_lines"("institutionId","id");
CREATE UNIQUE INDEX "accounting_journal_lines_entry_line_key" ON "accounting_journal_lines"("institutionId","journalEntryId","lineNumber");
CREATE INDEX "accounting_journal_lines_account_entry_idx" ON "accounting_journal_lines"("institutionId","accountId","journalEntryId");

CREATE TABLE "accounting_journal_events" (
  "id" TEXT NOT NULL,"institutionId" TEXT NOT NULL,"journalEntryId" TEXT NOT NULL,
  "fromStatus" TEXT,"toStatus" TEXT NOT NULL,"changedById" TEXT NOT NULL,"note" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "accounting_journal_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "accounting_journal_events_institution_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "accounting_journal_events_entry_tenant_fkey" FOREIGN KEY ("institutionId","journalEntryId") REFERENCES "accounting_journal_entries"("institutionId","id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "accounting_journal_events_actor_tenant_fkey" FOREIGN KEY ("institutionId","changedById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "accounting_journal_events_institution_id_key" ON "accounting_journal_events"("institutionId","id");
CREATE INDEX "accounting_journal_events_entry_created_idx" ON "accounting_journal_events"("institutionId","journalEntryId","createdAt");
