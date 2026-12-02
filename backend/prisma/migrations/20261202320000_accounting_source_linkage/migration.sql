ALTER TABLE "accounting_journal_entries"
  ADD COLUMN "sourceModule" TEXT,
  ADD COLUMN "sourceType" TEXT,
  ADD COLUMN "sourceEntityId" TEXT,
  ADD COLUMN "sourceEventKey" TEXT;

CREATE UNIQUE INDEX "accounting_journal_entries_institution_source_event_key"
  ON "accounting_journal_entries"("institutionId","sourceEventKey");

CREATE INDEX "accounting_journal_entries_institution_source_idx"
  ON "accounting_journal_entries"("institutionId","sourceModule","sourceType","sourceEntityId");
