CREATE TABLE "compliance_register_items" (
  "id" TEXT NOT NULL,
  "institutionId" TEXT NOT NULL,
  "referenceCode" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "authority" TEXT NOT NULL,
  "description" TEXT,
  "requirement" TEXT NOT NULL,
  "frequency" TEXT NOT NULL DEFAULT 'ANNUAL',
  "riskLevel" TEXT NOT NULL DEFAULT 'MEDIUM',
  "dueDate" DATE,
  "ownerId" TEXT NOT NULL,
  "evidenceFileAssetId" TEXT,
  "evidenceReference" TEXT,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "submittedAt" TIMESTAMP(3),
  "reviewNote" TEXT,
  "reviewedById" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "approvedById" TEXT,
  "approvedAt" TIMESTAMP(3),
  "attestedAt" TIMESTAMP(3),
  "attestationNote" TEXT,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "compliance_register_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "compliance_register_items_institution_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "compliance_register_items_owner_tenant_fkey" FOREIGN KEY ("institutionId", "ownerId") REFERENCES "users"("institutionId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "compliance_register_items_reviewer_tenant_fkey" FOREIGN KEY ("institutionId", "reviewedById") REFERENCES "users"("institutionId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "compliance_register_items_approver_tenant_fkey" FOREIGN KEY ("institutionId", "approvedById") REFERENCES "users"("institutionId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "compliance_register_items_creator_tenant_fkey" FOREIGN KEY ("institutionId", "createdById") REFERENCES "users"("institutionId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "compliance_register_items_category_check" CHECK ("category" IN ('STATUTORY','REGULATORY','POLICY','ACCREDITATION','SAFETY','DATA_PRIVACY','OTHER')),
  CONSTRAINT "compliance_register_items_risk_check" CHECK ("riskLevel" IN ('LOW','MEDIUM','HIGH','CRITICAL')),
  CONSTRAINT "compliance_register_items_status_check" CHECK ("status" IN ('DRAFT','OPEN','IN_REVIEW','APPROVED','COMPLIANT','RETURNED','WAIVED','CLOSED')),
  CONSTRAINT "compliance_register_items_frequency_check" CHECK ("frequency" IN ('ONE_TIME','MONTHLY','QUARTERLY','HALF_YEARLY','ANNUAL','ONGOING'))
);
CREATE UNIQUE INDEX "compliance_register_items_institution_id_key" ON "compliance_register_items"("institutionId","id");
CREATE UNIQUE INDEX "compliance_register_items_reference_key" ON "compliance_register_items"("institutionId","referenceCode");
CREATE INDEX "compliance_register_items_status_due_idx" ON "compliance_register_items"("institutionId","status","dueDate");
CREATE INDEX "compliance_register_items_owner_status_idx" ON "compliance_register_items"("institutionId","ownerId","status");
CREATE INDEX "compliance_register_items_category_risk_idx" ON "compliance_register_items"("institutionId","category","riskLevel");

CREATE TABLE "compliance_register_events" (
  "id" TEXT NOT NULL,
  "institutionId" TEXT NOT NULL,
  "itemId" TEXT NOT NULL,
  "fromStatus" TEXT,
  "toStatus" TEXT NOT NULL,
  "changedById" TEXT NOT NULL,
  "note" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "compliance_register_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "compliance_register_events_institution_fkey" FOREIGN KEY ("institutionId") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "compliance_register_events_item_tenant_fkey" FOREIGN KEY ("institutionId","itemId") REFERENCES "compliance_register_items"("institutionId","id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "compliance_register_events_actor_tenant_fkey" FOREIGN KEY ("institutionId","changedById") REFERENCES "users"("institutionId","id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "compliance_register_events_institution_id_key" ON "compliance_register_events"("institutionId","id");
CREATE INDEX "compliance_register_events_item_created_idx" ON "compliance_register_events"("institutionId","itemId","createdAt");
