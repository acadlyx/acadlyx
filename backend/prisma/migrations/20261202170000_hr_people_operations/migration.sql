DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM employee_profiles ep
    INNER JOIN users u ON u.id = ep."userId"
    WHERE ep."institutionId" IS DISTINCT FROM u."institutionId"
  ) THEN
    RAISE EXCEPTION 'Cannot enforce employee tenant scope: employee_profiles contain a user from another institution';
  END IF;
  IF EXISTS (
    SELECT 1 FROM employee_profiles ep
    INNER JOIN departments d ON d.id = ep."departmentId"
    WHERE ep."departmentId" IS NOT NULL AND ep."institutionId" IS DISTINCT FROM d."institutionId"
  ) THEN
    RAISE EXCEPTION 'Cannot enforce employee tenant scope: employee_profiles contain a department from another institution';
  END IF;
END $$;

DROP INDEX IF EXISTS "employee_profiles_userId_key";
CREATE UNIQUE INDEX "employee_profiles_institutionId_id_key" ON "employee_profiles"("institutionId", "id");
CREATE UNIQUE INDEX "employee_profiles_institutionId_userId_key" ON "employee_profiles"("institutionId", "userId");

ALTER TABLE "employee_profiles" DROP CONSTRAINT IF EXISTS "employee_profiles_userId_fkey";
ALTER TABLE "employee_profiles" DROP CONSTRAINT IF EXISTS "employee_profiles_departmentId_fkey";
ALTER TABLE "employee_profiles"
  ADD CONSTRAINT "employee_profiles_user_tenant_fkey"
    FOREIGN KEY ("institutionId", "userId") REFERENCES "users"("institutionId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "employee_profiles_department_tenant_fkey"
    FOREIGN KEY ("institutionId", "departmentId") REFERENCES "departments"("institutionId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "employee_documents" (
  "id" TEXT NOT NULL,
  "institutionId" TEXT NOT NULL,
  "employeeProfileId" TEXT NOT NULL,
  "fileAssetId" TEXT NOT NULL,
  "uploadedById" TEXT NOT NULL,
  "verifiedById" TEXT,
  "title" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "issueDate" TIMESTAMP(3),
  "expiryDate" TIMESTAMP(3),
  "status" TEXT NOT NULL DEFAULT 'PENDING_VERIFICATION',
  "verificationNote" TEXT,
  "verifiedAt" TIMESTAMP(3),
  "version" INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "employee_documents_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "employee_documents_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "employee_documents_employee_tenant_fkey" FOREIGN KEY ("institutionId", "employeeProfileId") REFERENCES "employee_profiles"("institutionId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "employee_documents_fileAssetId_fkey" FOREIGN KEY ("fileAssetId") REFERENCES "file_assets"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "employee_documents_uploadedBy_tenant_fkey" FOREIGN KEY ("institutionId", "uploadedById") REFERENCES "users"("institutionId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "employee_documents_verifiedBy_tenant_fkey" FOREIGN KEY ("institutionId", "verifiedById") REFERENCES "users"("institutionId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "employee_documents_fileAssetId_key" ON "employee_documents"("fileAssetId");
CREATE INDEX "employee_documents_institutionId_employeeProfileId_category_status_idx" ON "employee_documents"("institutionId", "employeeProfileId", "category", "status");
CREATE INDEX "employee_documents_institutionId_expiryDate_status_idx" ON "employee_documents"("institutionId", "expiryDate", "status");

CREATE TABLE "employee_onboarding_tasks" (
  "id" TEXT NOT NULL,
  "institutionId" TEXT NOT NULL,
  "employeeProfileId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "isRequired" BOOLEAN NOT NULL DEFAULT TRUE,
  "dueDate" TIMESTAMP(3),
  "assignedToId" TEXT,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "completedAt" TIMESTAMP(3),
  "completedById" TEXT,
  "completionNote" TEXT,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "employee_onboarding_tasks_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "employee_onboarding_tasks_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "employee_onboarding_tasks_employee_tenant_fkey" FOREIGN KEY ("institutionId", "employeeProfileId") REFERENCES "employee_profiles"("institutionId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "employee_onboarding_tasks_assignedTo_tenant_fkey" FOREIGN KEY ("institutionId", "assignedToId") REFERENCES "users"("institutionId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "employee_onboarding_tasks_completedBy_tenant_fkey" FOREIGN KEY ("institutionId", "completedById") REFERENCES "users"("institutionId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "employee_onboarding_tasks_createdBy_tenant_fkey" FOREIGN KEY ("institutionId", "createdById") REFERENCES "users"("institutionId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "employee_onboarding_tasks_institutionId_employeeProfileId_title_key" ON "employee_onboarding_tasks"("institutionId", "employeeProfileId", "title");
CREATE INDEX "employee_onboarding_tasks_institutionId_employeeProfileId_status_dueDate_idx" ON "employee_onboarding_tasks"("institutionId", "employeeProfileId", "status", "dueDate");
CREATE INDEX "employee_onboarding_tasks_institutionId_assignedToId_status_dueDate_idx" ON "employee_onboarding_tasks"("institutionId", "assignedToId", "status", "dueDate");
