ALTER TABLE "placement_resumes"
ADD COLUMN "file_asset_id" TEXT;

CREATE UNIQUE INDEX "placement_resumes_file_asset_id_key"
ON "placement_resumes"("file_asset_id");

ALTER TABLE "placement_resumes"
ADD CONSTRAINT "placement_resumes_file_asset_id_fkey"
FOREIGN KEY ("file_asset_id") REFERENCES "file_assets"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
