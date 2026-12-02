ALTER TABLE "placement_resumes"
ADD COLUMN "file_asset_id" TEXT;

CREATE UNIQUE INDEX "placement_resumes_file_asset_id_key"
ON "placement_resumes"("file_asset_id");

ALTER TABLE "placement_resumes"
ADD CONSTRAINT "placement_resumes_file_asset_id_fkey"
FOREIGN KEY ("file_asset_id") REFERENCES "file_assets"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

-- Preserve every historical resume while normalising any legacy duplicate
-- current flags before enforcing one current resume per student.
WITH ranked_current_resumes AS (
  SELECT "id",
         ROW_NUMBER() OVER (
           PARTITION BY "institutionId", "studentId"
           ORDER BY "createdAt" DESC, "id" DESC
         ) AS position
  FROM "placement_resumes"
  WHERE "isCurrent" = TRUE
)
UPDATE "placement_resumes" AS resume
SET "isCurrent" = FALSE
FROM ranked_current_resumes AS ranked
WHERE resume."id" = ranked."id"
  AND ranked.position > 1;

CREATE UNIQUE INDEX "placement_resumes_one_current_per_student"
ON "placement_resumes"("institutionId", "studentId")
WHERE "isCurrent" = TRUE;

-- Retain all historical contacts while reconciling any legacy duplicate
-- primary markers to the most recently updated contact per company.
WITH ranked_primary_contacts AS (
  SELECT "id",
         ROW_NUMBER() OVER (
           PARTITION BY "institutionId", "companyId"
           ORDER BY "updatedAt" DESC, "createdAt" DESC, "id" DESC
         ) AS position
  FROM "placement_company_contacts"
  WHERE "isPrimary" = TRUE
)
UPDATE "placement_company_contacts" AS contact
SET "isPrimary" = FALSE
FROM ranked_primary_contacts AS ranked
WHERE contact."id" = ranked."id"
  AND ranked.position > 1;

CREATE UNIQUE INDEX "placement_company_contacts_one_primary_per_company"
ON "placement_company_contacts"("institutionId", "companyId")
WHERE "isPrimary" = TRUE;
