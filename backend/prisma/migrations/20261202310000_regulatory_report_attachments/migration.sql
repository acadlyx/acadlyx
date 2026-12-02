CREATE TABLE "regulatory_report_attachments" (
  "id" TEXT NOT NULL,
  "institutionId" TEXT NOT NULL,
  "reportId" TEXT NOT NULL,
  "fileAssetId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "uploadedById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "regulatory_report_attachments_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "regulatory_report_attachments_fileAssetId_key"
  ON "regulatory_report_attachments"("fileAssetId");
CREATE UNIQUE INDEX "regulatory_report_attachments_institutionId_id_key"
  ON "regulatory_report_attachments"("institutionId", "id");
CREATE INDEX "regulatory_report_attachments_institutionId_reportId_createdAt_idx"
  ON "regulatory_report_attachments"("institutionId", "reportId", "createdAt");

ALTER TABLE "regulatory_report_attachments"
  ADD CONSTRAINT "regulatory_report_attachments_institutionId_fkey"
  FOREIGN KEY ("institutionId") REFERENCES "institutions"("id")
  ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "regulatory_report_attachments_institutionId_reportId_fkey"
  FOREIGN KEY ("institutionId", "reportId") REFERENCES "regulatory_reports"("institutionId", "id")
  ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "regulatory_report_attachments_fileAssetId_fkey"
  FOREIGN KEY ("fileAssetId") REFERENCES "file_assets"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "regulatory_report_attachments_institutionId_uploadedById_fkey"
  FOREIGN KEY ("institutionId", "uploadedById") REFERENCES "users"("institutionId", "id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
