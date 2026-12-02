import { createHash } from "crypto";
import { prisma } from "../lib/prisma";
import { AppError } from "../middleware/errorHandler";
import { AuthenticatedUser } from "../types/auth";
import { PaginationParams } from "../utils/pagination";
import { recordAuditLog } from "./audit.service";
import { hasPermission } from "../config/rbac";
import { assertTenantFeature } from "./entitlement.service";

type Meta = { ipAddress?: string; userAgent?: string };
type Definition = { delegate: string; feature: string; read: string; write: string; fields: string[]; required: string[]; filters: string[]; transitions?: Record<string,string[]> };
const fields = (value: string) => value.split(" ").filter(Boolean);
const definitions: Record<string,Definition> = {
"cost-centres":{delegate:"costCenter",feature:"accounting",read:"accounting.cost-centres.read",write:"accounting.cost-centres.manage",fields:fields("code name departmentId parentId isActive"),required:fields("code name"),filters:fields("departmentId isActive")},
"bank-accounts":{delegate:"bankAccount",feature:"accounting",read:"accounting.bank.read",write:"accounting.bank.manage",fields:fields("code bankName branchName accountName accountNumberEncrypted accountNumberLast4 ifscCode currency ledgerAccountId openingBalance openingDate status"),required:fields("code bankName accountName accountNumberEncrypted accountNumberLast4 openingDate"),filters:fields("status code")},
"bank-statement-lines":{delegate:"bankStatementLine",feature:"accounting",read:"accounting.bank.read",write:"accounting.bank.manage",fields:fields("bankAccountId externalLineId transactionDate valueDate description reference debit credit balance sourceHash importBatchId status"),required:fields("bankAccountId transactionDate description sourceHash"),filters:fields("bankAccountId status")},
"bank-reconciliation-matches":{delegate:"bankReconciliationMatch",feature:"accounting",read:"accounting.bank.read",write:"accounting.reconcile",fields:fields("reconciliationId statementLineId journalLineId matchType matchedAmount note"),required:fields("reconciliationId statementLineId matchType matchedAmount"),filters:fields("reconciliationId statementLineId")},
"bank-reconciliations":{delegate:"bankReconciliation",feature:"accounting",read:"accounting.bank.read",write:"accounting.reconcile",fields:fields("bankAccountId periodStart periodEnd statementBalance ledgerBalance difference reviewNote"),required:fields("bankAccountId periodStart periodEnd statementBalance ledgerBalance difference"),filters:fields("bankAccountId status"),transitions:{DRAFT:["IN_REVIEW"],IN_REVIEW:["RECONCILED","RETURNED"],RETURNED:["IN_REVIEW"]}},
"accounts-payable":{delegate:"accountsPayableItem",feature:"accounting",read:"accounting.payables.read",write:"accounting.payables.manage",fields:fields("vendorId invoiceId referenceNumber description invoiceDate dueDate amount taxAmount paidAmount ledgerAccountId status"),required:fields("vendorId referenceNumber description invoiceDate dueDate amount"),filters:fields("vendorId status")},
"accounts-receivable":{delegate:"accountsReceivableItem",feature:"accounting",read:"accounting.receivables.read",write:"accounting.receivables.manage",fields:fields("customerType customerId referenceNumber description invoiceDate dueDate amount ledgerAccountId sourceModule sourceEntityId status"),required:fields("customerType referenceNumber description invoiceDate dueDate amount"),filters:fields("customerType customerId status")},
"vendor-invoices":{delegate:"vendorInvoice",feature:"accounting",read:"accounting.payables.read",write:"accounting.payables.manage",fields:fields("vendorId purchaseOrderId invoiceNumber invoiceDate dueDate currency subtotal taxAmount totalAmount fileAssetId reviewNote"),required:fields("vendorId invoiceNumber invoiceDate subtotal totalAmount"),filters:fields("vendorId status"),transitions:{DRAFT:["SUBMITTED","CANCELLED"],SUBMITTED:["APPROVED","RETURNED"],RETURNED:["SUBMITTED"],APPROVED:["PAID","CANCELLED"]}},
"vendor-payments":{delegate:"vendorPayment",feature:"accounting",read:"accounting.payables.read",write:"accounting.payables.manage",fields:fields("vendorInvoiceId paymentNumber paymentDate amount mode bankAccountId transactionReference"),required:fields("vendorInvoiceId paymentNumber paymentDate amount mode"),filters:fields("vendorInvoiceId status"),transitions:{DRAFT:["APPROVED","CANCELLED"],APPROVED:["PAID","FAILED"],FAILED:["APPROVED"]}},
"fixed-assets":{delegate:"fixedAsset",feature:"accounting",read:"accounting.assets.read",write:"accounting.assets.manage",fields:fields("assetCode name category departmentId costCenterId location vendorId purchaseDate capitalizationDate acquisitionCost salvageValue usefulLifeMonths depreciationMethod serialNumber barcode fileAssetId"),required:fields("assetCode name category purchaseDate capitalizationDate acquisitionCost usefulLifeMonths"),filters:fields("departmentId costCenterId status")},
"depreciation-entries":{delegate:"assetDepreciationEntry",feature:"accounting",read:"accounting.assets.read",write:"accounting.assets.manage",fields:fields("assetId periodStart periodEnd depreciation openingBookValue closingBookValue journalEntryId"),required:fields("assetId periodStart periodEnd depreciation openingBookValue closingBookValue"),filters:fields("assetId status"),transitions:{DRAFT:["APPROVED","VOID"],APPROVED:["POSTED"]}},
"rfqs":{delegate:"requestForQuotation",feature:"procurement",read:"procurement.read",write:"procurement.rfq.manage",fields:fields("rfqNumber requisitionId title description issueDate closingDate"),required:fields("rfqNumber title description issueDate closingDate"),filters:fields("status"),transitions:{DRAFT:["PUBLISHED","CANCELLED"],PUBLISHED:["CLOSED","CANCELLED"]}},
"vendor-quotations":{delegate:"vendorQuotation",feature:"procurement",read:"procurement.read",write:"procurement.rfq.manage",fields:fields("rfqId vendorId quotationNumber quotedAt validUntil currency subtotal taxAmount totalAmount deliveryDays warrantyMonths terms attachmentFileId"),required:fields("rfqId vendorId quotationNumber quotedAt totalAmount"),filters:fields("rfqId vendorId status")},
"purchase-committees":{delegate:"purchaseCommittee",feature:"procurement",read:"procurement.read",write:"procurement.committee.manage",fields:fields("code name charter chairpersonId"),required:fields("code name"),filters:fields("status")},
"purchase-committee-members":{delegate:"purchaseCommitteeMember",feature:"procurement",read:"procurement.read",write:"procurement.committee.manage",fields:fields("committeeId userId role effectiveFrom effectiveTo"),required:fields("committeeId userId role effectiveFrom"),filters:fields("committeeId userId")},
"purchase-invoices":{delegate:"purchaseInvoice",feature:"procurement",read:"procurement.read",write:"procurement.invoice.manage",fields:fields("purchaseOrderId vendorInvoiceId invoiceNumber invoiceDate subtotal taxAmount totalAmount varianceNote"),required:fields("purchaseOrderId invoiceNumber invoiceDate subtotal totalAmount"),filters:fields("purchaseOrderId status"),transitions:{PENDING_MATCH:["MATCHED","VARIANCE"],VARIANCE:["MATCHED","RETURNED"],MATCHED:["APPROVED"],APPROVED:["PAID"]}},
"purchase-returns":{delegate:"purchaseReturn",feature:"procurement",read:"procurement.read",write:"procurement.invoice.manage",fields:fields("purchaseInvoiceId purchaseOrderId returnNumber returnDate reason amount vendorCreditNote"),required:fields("purchaseOrderId returnNumber returnDate reason"),filters:fields("purchaseOrderId status"),transitions:{DRAFT:["SUBMITTED","CANCELLED"],SUBMITTED:["APPROVED","RETURNED"],APPROVED:["CREDITED"]}},
"vendor-verifications":{delegate:"vendorVerification",feature:"procurement",read:"procurement.read",write:"procurement.vendor.verify",fields:fields("vendorId verificationType documentReference validUntil reviewNote"),required:fields("vendorId verificationType"),filters:fields("vendorId status"),transitions:{PENDING:["VERIFIED","REJECTED"],REJECTED:["PENDING"],VERIFIED:["EXPIRED"]}},
"vendor-performance-reviews":{delegate:"vendorPerformanceReview",feature:"procurement",read:"procurement.read",write:"procurement.vendor.review",fields:fields("vendorId purchaseOrderId qualityScore deliveryScore complianceScore comments"),required:fields("vendorId qualityScore deliveryScore complianceScore"),filters:fields("vendorId")},
"inventory-transfers":{delegate:"inventoryTransfer",feature:"inventory",read:"inventory.read",write:"inventory.transfers.manage",fields:fields("transferNumber fromStoreId toStoreId note"),required:fields("transferNumber fromStoreId toStoreId"),filters:fields("status fromStoreId toStoreId"),transitions:{DRAFT:["SUBMITTED","CANCELLED"],SUBMITTED:["APPROVED","REJECTED"],APPROVED:["SHIPPED"],SHIPPED:["RECEIVED","DISCREPANCY"]}},
"inventory-transfer-lines":{delegate:"inventoryTransferLine",feature:"inventory",read:"inventory.read",write:"inventory.transfers.manage",fields:fields("transferId itemId quantity receivedQuantity unitCost"),required:fields("transferId itemId quantity"),filters:fields("transferId itemId")},
"inventory-batches":{delegate:"inventoryBatch",feature:"inventory",read:"inventory.read",write:"inventory.batches.manage",fields:fields("itemId storeId batchNumber barcode quantityOnHand unitCost receivedAt expiryDate status"),required:fields("itemId storeId batchNumber unitCost receivedAt"),filters:fields("itemId storeId status")},
"inventory-stocktakes":{delegate:"inventoryStocktake",feature:"inventory",read:"inventory.read",write:"inventory.stocktake.manage",fields:fields("countNumber storeId countDate note"),required:fields("countNumber storeId countDate"),filters:fields("storeId status"),transitions:{DRAFT:["SUBMITTED","CANCELLED"],SUBMITTED:["APPROVED","RECOUNT"],RECOUNT:["SUBMITTED"]}},
"inventory-stocktake-lines":{delegate:"inventoryStocktakeLine",feature:"inventory",read:"inventory.read",write:"inventory.stocktake.manage",fields:fields("stocktakeId itemId systemQuantity countedQuantity variance reason"),required:fields("stocktakeId itemId systemQuantity countedQuantity variance"),filters:fields("stocktakeId itemId")},
"scholarship-disbursements":{delegate:"scholarshipDisbursement",feature:"scholarships",read:"scholarships.read",write:"scholarships.disburse",fields:fields("scholarshipAwardId disbursementNumber installment amount disbursementDate paymentReference"),required:fields("scholarshipAwardId disbursementNumber amount"),filters:fields("scholarshipAwardId status"),transitions:{PENDING:["APPROVED","REJECTED"],APPROVED:["DISBURSED","FAILED"],FAILED:["APPROVED"]}},
"student-grievances":{delegate:"studentGrievance",feature:"students",read:"student-grievances.read",write:"student-grievances.manage",fields:fields("caseNumber studentId submittedById category subject description isAnonymous confidentiality severity assignedToId committeeName dueAt resolutionSummary"),required:fields("caseNumber category subject description"),filters:fields("category severity status studentId"),transitions:{SUBMITTED:["ACKNOWLEDGED","REJECTED"],ACKNOWLEDGED:["UNDER_REVIEW","ESCALATED"],UNDER_REVIEW:["RESOLVED","ESCALATED"],ESCALATED:["UNDER_REVIEW","RESOLVED"],RESOLVED:["CLOSED","REOPENED"],REOPENED:["UNDER_REVIEW"]}},
"student-welfare-cases":{delegate:"studentWelfareCase",feature:"students",read:"student-welfare.read",write:"student-welfare.manage",fields:fields("caseNumber studentId caseType riskLevel privacyLevel summary actionPlan assignedCounsellorId assignedMentorId nextReviewAt closureNote"),required:fields("caseNumber studentId caseType summary"),filters:fields("studentId caseType riskLevel status"),transitions:{OPEN:["IN_PROGRESS","ON_HOLD","CLOSED"],IN_PROGRESS:["ON_HOLD","CLOSED"],ON_HOLD:["IN_PROGRESS","CLOSED"]}},
"mentorship-assignments":{delegate:"studentMentorshipAssignment",feature:"students",read:"student-welfare.read",write:"mentorship.manage",fields:fields("studentId mentorId academicYearId effectiveFrom effectiveTo meetingFrequency"),required:fields("studentId mentorId effectiveFrom"),filters:fields("studentId mentorId status")},
"student-feedback":{delegate:"studentFeedback",feature:"students",read:"feedback.read",write:"feedback.submit",fields:fields("surveyCode surveyTitle respondentType respondentId studentId courseOfferingId facultyId rating responses comments isAnonymous"),required:fields("surveyCode surveyTitle respondentType responses"),filters:fields("surveyCode studentId courseOfferingId facultyId")},
"parent-teacher-meetings":{delegate:"parentTeacherMeeting",feature:"students",read:"feedback.read",write:"ptm.manage",fields:fields("meetingNumber title academicYearId scheduledAt endsAt mode venueOrLink"),required:fields("meetingNumber title scheduledAt"),filters:fields("status"),transitions:{SCHEDULED:["PUBLISHED","CANCELLED"],PUBLISHED:["COMPLETED","CANCELLED"]}},
"parent-teacher-meeting-attendees":{delegate:"parentTeacherMeetingAttendee",feature:"students",read:"feedback.read",write:"ptm.manage",fields:fields("meetingId studentId parentUserId facultyId scheduledSlot status discussionNotes followUpRequired followUpDueAt"),required:fields("meetingId studentId"),filters:fields("meetingId studentId facultyId")},
"hostel-applications":{delegate:"hostelApplication",feature:"hostel",read:"hostel.applications.read",write:"hostel.applications.manage",fields:fields("applicationNumber studentId academicYearId preferredBuildingId roomType reason priorityScore waitingListNumber reviewNote allocatedRoomId"),required:fields("applicationNumber studentId"),filters:fields("studentId status waitingListNumber"),transitions:{SUBMITTED:["WAITLISTED","APPROVED","REJECTED"],WAITLISTED:["APPROVED","REJECTED"],APPROVED:["ALLOCATED","CANCELLED"]}},
"mess-plans":{delegate:"messPlan",feature:"hostel",read:"hostel.read",write:"hostel.mess.manage",fields:fields("code name mealTypes pricePerMonth isActive"),required:fields("code name mealTypes pricePerMonth"),filters:fields("isActive")},
"mess-subscriptions":{delegate:"messSubscription",feature:"hostel",read:"hostel.read",write:"hostel.mess.manage",fields:fields("studentId hostelAllocationId planId startsAt endsAt paymentReference"),required:fields("studentId planId startsAt"),filters:fields("studentId planId status")},
"mess-menus":{delegate:"messMenu",feature:"hostel",read:"hostel.read",write:"hostel.mess.manage",fields:fields("serviceDate mealType menuItems allergens isPublished"),required:fields("serviceDate mealType menuItems"),filters:fields("serviceDate mealType isPublished")},
"mess-attendance":{delegate:"messAttendance",feature:"hostel",read:"hostel.read",write:"hostel.mess.manage",fields:fields("subscriptionId studentId attendanceAt mealType source deviceIdentifier idempotencyKey"),required:fields("subscriptionId studentId mealType"),filters:fields("studentId subscriptionId mealType")},
"hostel-complaints":{delegate:"hostelComplaint",feature:"hostel",read:"hostel.read",write:"hostel.complaints.manage",fields:fields("ticketNumber studentId roomId category subject description priority assignedWardenId resolutionNote"),required:fields("ticketNumber studentId category subject description"),filters:fields("studentId status priority assignedWardenId"),transitions:{OPEN:["ASSIGNED","IN_PROGRESS","CLOSED"],ASSIGNED:["IN_PROGRESS","CLOSED"],IN_PROGRESS:["RESOLVED","CLOSED"],RESOLVED:["CLOSED","REOPENED"]}},
"hostel-movement-requests":{delegate:"hostelMovementRequest",feature:"hostel",read:"hostel.read",write:"hostel.movement.approve",fields:fields("requestNumber studentId movementType reason destination departureAt expectedReturnAt actualReturnAt approvalNote recordedEntryById"),required:fields("requestNumber studentId movementType reason departureAt"),filters:fields("studentId movementType status"),transitions:{PENDING:["APPROVED","REJECTED"],APPROVED:["RETURNED","OVERDUE"],OVERDUE:["RETURNED"]}},
"transport-staff":{delegate:"transportStaff",feature:"transport",read:"transport.read",write:"transport.staff.manage",fields:fields("userId staffCode firstName lastName staffType phone licenceNumber licenceExpiry policeVerificationStatus medicalFitnessExpiry status"),required:fields("staffCode firstName lastName staffType phone"),filters:fields("staffType status")},
"vehicle-locations":{delegate:"vehicleLocation",feature:"transport",read:"transport.tracking.read",write:"transport.manage",fields:fields("vehicleId deviceIdentifier latitude longitude speedKph heading recordedAt source"),required:fields("vehicleId latitude longitude recordedAt"),filters:fields("vehicleId")},
"vehicle-trips":{delegate:"vehicleTrip",feature:"transport",read:"transport.read",write:"transport.manage",fields:fields("tripNumber vehicleId routeId driverId conductorId scheduledStart actualStart actualEnd startOdometer endOdometer"),required:fields("tripNumber vehicleId routeId"),filters:fields("vehicleId routeId status"),transitions:{SCHEDULED:["STARTED","CANCELLED"],STARTED:["COMPLETED","INCIDENT"],INCIDENT:["STARTED","COMPLETED"]}},
"vehicle-fuel-logs":{delegate:"vehicleFuelLog",feature:"transport",read:"transport.read",write:"transport.maintenance.manage",fields:fields("vehicleId filledAt quantityLitres unitPrice totalCost odometer vendorName invoiceReference"),required:fields("vehicleId filledAt quantityLitres unitPrice totalCost"),filters:fields("vehicleId")},
"vehicle-maintenance-logs":{delegate:"vehicleMaintenanceLog",feature:"transport",read:"transport.read",write:"transport.maintenance.manage",fields:fields("vehicleId maintenanceType description serviceDate nextServiceDate odometer cost vendorName invoiceReference status"),required:fields("vehicleId maintenanceType description serviceDate"),filters:fields("vehicleId status")},
"digital-gate-passes":{delegate:"digitalGatePass",feature:"visitors",read:"visitors.read",write:"visitors.manage",fields:fields("passNumber passType personType personId visitorPassId purpose destination validFrom validUntil approvedById qrTokenHash"),required:fields("passNumber passType personType purpose validFrom validUntil qrTokenHash"),filters:fields("personType status"),transitions:{ISSUED:["CHECKED_OUT","CANCELLED"],CHECKED_OUT:["CHECKED_IN","EXPIRED"]}},
"security-incidents":{delegate:"securityIncident",feature:"operations",read:"security.incidents.read",write:"security.incidents.manage",fields:fields("incidentNumber incidentType severity location description assignedResponderId emergencyServicesContacted externalReference resolutionSummary"),required:fields("incidentNumber incidentType severity location description"),filters:fields("severity responseStatus incidentType"),transitions:{REPORTED:["ACKNOWLEDGED","CLOSED"],ACKNOWLEDGED:["IN_PROGRESS","CONTAINED"],IN_PROGRESS:["CONTAINED","RESOLVED"],CONTAINED:["RESOLVED"],RESOLVED:["CLOSED"]}},
"facility-spaces":{delegate:"facilitySpace",feature:"facilities",read:"facilities.read",write:"facilities.manage",fields:fields("spaceCode name spaceType campusId buildingId capacity equipment isBookable"),required:fields("spaceCode name spaceType"),filters:fields("spaceType campusId status")},
"facility-bookings":{delegate:"facilityBooking",feature:"facilities",read:"facilities.bookings.read",write:"facilities.bookings.manage",fields:fields("bookingNumber spaceId purpose startAt endAt attendeeCount cancellationNote"),required:fields("bookingNumber spaceId purpose startAt endAt"),filters:fields("spaceId status"),transitions:{PENDING:["APPROVED","REJECTED"],APPROVED:["COMPLETED","CANCELLED"]}},
"facility-maintenance-plans":{delegate:"facilityMaintenancePlan",feature:"facilities",read:"facilities.read",write:"facilities.maintenance.manage",fields:fields("assetId title maintenanceType frequencyDays nextDueAt assignedToId"),required:fields("assetId title maintenanceType frequencyDays nextDueAt"),filters:fields("assetId status")},
"facility-maintenance-tasks":{delegate:"facilityMaintenanceTask",feature:"facilities",read:"facilities.read",write:"facilities.maintenance.manage",fields:fields("planId assetId workOrderId title dueAt assignedToId completionNote"),required:fields("title dueAt"),filters:fields("status assignedToId"),transitions:{SCHEDULED:["IN_PROGRESS","CANCELLED"],IN_PROGRESS:["COMPLETED","BLOCKED"],BLOCKED:["IN_PROGRESS","COMPLETED"]}},
"identity-providers":{delegate:"institutionIdentityProvider",feature:"integrations",read:"integrations.read",write:"integrations.sso.manage",fields:fields("provider protocol displayName issuerUrl authorizationUrl tokenUrl jwksUrl clientId clientSecretReference metadataUrl entityId certificateFingerprint allowedDomains defaultRole autoProvision"),required:fields("provider protocol displayName allowedDomains"),filters:fields("provider status isEnforced"),transitions:{DRAFT:["VALIDATING","DISABLED"],VALIDATING:["ACTIVE","ERROR"],ERROR:["VALIDATING"],ACTIVE:["DISABLED"],DISABLED:["VALIDATING"]}},
"integration-runs":{delegate:"integrationRun",feature:"integrations",read:"integrations.read",write:"integrations.manage",fields:fields("connectionId runType direction cursorBefore cursorAfter idempotencyKey recordsRead recordsCreated recordsUpdated recordsSkipped recordsFailed lastError"),required:fields("connectionId runType direction"),filters:fields("connectionId status"),transitions:{QUEUED:["RUNNING","CANCELLED"],RUNNING:["COMPLETED","FAILED"],FAILED:["QUEUED"]}},
"integration-field-mappings":{delegate:"integrationFieldMapping",feature:"integrations",read:"integrations.read",write:"integrations.mappings.manage",fields:fields("connectionId entityType sourceField targetField transformRule isRequired isEnabled"),required:fields("connectionId entityType sourceField targetField"),filters:fields("connectionId entityType")},
"api-webhook-endpoints":{delegate:"apiWebhookEndpoint",feature:"integrations",read:"integrations.read",write:"integrations.webhooks.manage",fields:fields("code url description subscribedEvents signingSecretReference retryLimit timeoutSeconds isActive"),required:fields("code url subscribedEvents"),filters:fields("isActive")},
"api-webhook-deliveries":{delegate:"apiWebhookDelivery",feature:"integrations",read:"integrations.read",write:"integrations.replay",fields:fields("endpointId eventId eventName payload status attempts nextAttemptAt responseStatus responseSummary deliveredAt deadLetteredAt"),required:fields("endpointId eventId eventName payload"),filters:fields("endpointId status"),transitions:{PENDING:["DELIVERING","CANCELLED"],DELIVERING:["DELIVERED","RETRY","DEAD_LETTER"],RETRY:["DELIVERING","DEAD_LETTER"]}},
"data-migration-jobs":{delegate:"dataMigrationJob",feature:"import_export",read:"imports.manage",write:"data.migration.manage",fields:fields("jobNumber sourceSystem targetModule sourceFormat fileAssetId mappingDefinition validationSummary"),required:fields("jobNumber sourceSystem targetModule sourceFormat mappingDefinition"),filters:fields("targetModule status"),transitions:{DRAFT:["VALIDATING","CANCELLED"],VALIDATING:["READY","INVALID"],INVALID:["VALIDATING"],READY:["IMPORTING"],IMPORTING:["COMPLETED","FAILED"],FAILED:["READY"]}},
"data-migration-row-errors":{delegate:"dataMigrationRowError",feature:"import_export",read:"imports.manage",write:"data.migration.manage",fields:fields("jobId rowNumber fieldName errorCode message sourceRow resolvedAt resolvedById"),required:fields("jobId rowNumber errorCode message sourceRow"),filters:fields("jobId rowNumber")},
"data-warehouse-syncs":{delegate:"dataWarehouseSync",feature:"analytics",read:"analytics.read",write:"data.warehouse.manage",fields:fields("snapshotDate scope campusId sourceWatermark status rowCount checksum startedAt completedAt errorSummary"),required:fields("snapshotDate scope"),filters:fields("status scope campusId")},
"institutional-analytics-snapshots":{delegate:"institutionalAnalyticsSnapshot",feature:"analytics",read:"analytics.read",write:"analytics.manage",fields:fields("campusId periodStart periodEnd snapshotType metrics sourceWatermark"),required:fields("periodStart periodEnd snapshotType metrics"),filters:fields("campusId snapshotType")},
"tenant-usage-snapshots":{delegate:"tenantUsageSnapshot",feature:"analytics",read:"tenants.analytics.read",write:"analytics.manage",fields:fields("snapshotDate activeUsers apiRequests storageBytes backgroundJobs featureUsage"),required:fields("snapshotDate featureUsage"),filters:fields("snapshotDate")},
"dropout-risk-predictions":{delegate:"dropoutRiskPrediction",feature:"intelligence",read:"intelligence.read",write:"analytics.manage",fields:fields("studentId academicYearId semesterId modelVersion probability riskBand topFactors explanation reviewedById reviewedAt interventionStatus interventionNote"),required:fields("studentId modelVersion probability riskBand topFactors"),filters:fields("studentId riskBand interventionStatus")},
"attendance-predictions":{delegate:"attendancePrediction",feature:"intelligence",read:"intelligence.read",write:"analytics.manage",fields:fields("studentId courseOfferingId predictedAttendance riskBand modelVersion predictionWindowEnd features"),required:fields("studentId predictedAttendance riskBand modelVersion features"),filters:fields("studentId riskBand courseOfferingId")},
"institutional-benchmarks":{delegate:"institutionalBenchmark",feature:"analytics",read:"analytics.read",write:"analytics.manage",fields:fields("benchmarkCode benchmarkName reportingPeriod metricValue unit cohort sourceReference peerGroup percentile"),required:fields("benchmarkCode benchmarkName reportingPeriod metricValue unit"),filters:fields("benchmarkCode reportingPeriod cohort")},
"ai-assistant-profiles":{delegate:"aiAssistantProfile",feature:"intelligence",read:"intelligence.read",write:"ai.assistants.manage",fields:fields("assistantCode name description allowedTools allowedRoles dataScope systemPromptReference modelRoute requiresHumanApproval isActive"),required:fields("assistantCode name allowedTools allowedRoles"),filters:fields("assistantCode isActive")},
"document-extraction-jobs":{delegate:"documentExtractionJob",feature:"documents",read:"documents.read",write:"documents.extract",fields:fields("fileAssetId documentType extractedFields confidence validationIssues reviewedById reviewedAt appliedToModule appliedEntityId errorSummary"),required:fields("fileAssetId documentType"),filters:fields("status documentType"),transitions:{QUEUED:["PROCESSING","CANCELLED"],PROCESSING:["REVIEW_REQUIRED","FAILED"],REVIEW_REQUIRED:["APPROVED","REJECTED"],FAILED:["QUEUED"]}},
"document-validation-rules":{delegate:"documentValidationRule",feature:"documents",read:"documents.read",write:"documents.extract",fields:fields("code documentType fieldName ruleType ruleConfig severity isActive"),required:fields("code documentType fieldName ruleType ruleConfig"),filters:fields("documentType isActive")},
"workflow-definitions":{delegate:"workflowDefinition",feature:"operations",read:"operations.read",write:"workflow.definitions.manage",fields:fields("workflowCode name description module triggerEvent version"),required:fields("workflowCode name module"),filters:fields("module status"),transitions:{DRAFT:["PUBLISHED","ARCHIVED"],PUBLISHED:["ARCHIVED"]}},
"workflow-step-definitions":{delegate:"workflowStepDefinition",feature:"operations",read:"operations.read",write:"workflow.definitions.manage",fields:fields("workflowId stepOrder stepType name assigneeRule condition approvalPolicy slaMinutes escalationPolicy isRequired"),required:fields("workflowId stepOrder stepType name assigneeRule"),filters:fields("workflowId")},
"workflow-executions":{delegate:"workflowExecution",feature:"operations",read:"workflow.tasks.read",write:"workflow.definitions.manage",fields:fields("workflowId workflowVersion entityType entityId context lastError"),required:fields("workflowId workflowVersion entityType entityId context"),filters:fields("workflowId entityType entityId status"),transitions:{RUNNING:["COMPLETED","FAILED","CANCELLED"],FAILED:["RUNNING"]}},
"workflow-tasks":{delegate:"workflowTask",feature:"operations",read:"workflow.tasks.read",write:"workflow.tasks.act",fields:fields("executionId stepId title description assignedToId assignedRole dueAt decision decisionNote"),required:fields("executionId title"),filters:fields("executionId assignedToId assignedRole status"),transitions:{OPEN:["IN_PROGRESS","APPROVED","REJECTED","ESCALATED"],IN_PROGRESS:["APPROVED","REJECTED","ESCALATED"],ESCALATED:["IN_PROGRESS","APPROVED","REJECTED"]}},
"workflow-sla-policies":{delegate:"workflowSlaPolicy",feature:"operations",read:"operations.read",write:"workflow.sla.manage",fields:fields("workflowCode stepCode targetMinutes warningMinutes escalationAfterMinutes escalationRole isActive"),required:fields("workflowCode stepCode targetMinutes"),filters:fields("workflowCode isActive")},
"tenant-brandings":{delegate:"tenantBranding",feature:"cms",read:"site.manage",write:"tenants.branding.manage",fields:fields("productName tagline logoFileAssetId faviconFileAssetId primaryColor secondaryColor accentColor customDomain supportEmail supportPhone footerText metadata"),required:fields("productName"),filters:fields("publishedAt")},
"campus-consolidation-snapshots":{delegate:"campusConsolidationSnapshot",feature:"analytics",read:"analytics.read",write:"data.warehouse.manage",fields:fields("periodStart periodEnd metricSet campusBreakdown"),required:fields("periodStart periodEnd metricSet campusBreakdown"),filters:fields("periodStart periodEnd")},
"disaster-recovery-runs":{delegate:"disasterRecoveryRun",feature:"audit",read:"backup.read",write:"backup.manage",fields:fields("runType backupProvider backupReference restoreTest status startedAt completedAt verifiedAt verifiedById bytesStored checksum errorSummary"),required:fields("runType"),filters:fields("status runType"),transitions:{SCHEDULED:["RUNNING","CANCELLED"],RUNNING:["COMPLETED","FAILED"],FAILED:["RUNNING"]}},
"security-access-reviews":{delegate:"securityAccessReview",feature:"audit",read:"audit.read",write:"security.access-review.manage",fields:fields("reviewCode periodStart periodEnd summary"),required:fields("reviewCode periodStart periodEnd"),filters:fields("status"),transitions:{OPEN:["IN_REVIEW","CANCELLED"],IN_REVIEW:["COMPLETED","OPEN"]}},
"security-access-review-entries":{delegate:"securityAccessReviewEntry",feature:"audit",read:"audit.read",write:"security.access-review.manage",fields:fields("reviewId userId roleSnapshot permissionSnapshot decision justification reviewedById reviewedAt"),required:fields("reviewId userId roleSnapshot permissionSnapshot"),filters:fields("reviewId userId decision"),transitions:{PENDING:["RETAIN","REVOKE","MODIFY"]}}
};

const referenceDelegates: Record<string,string> = {
 vendor:"vendor", bankAccount:"bankAccount", accountingAccount:"accountingAccount", costCenter:"costCenter", department:"department", campus:"campus",
 purchaseOrder:"purchaseOrder", purchaseRequisition:"purchaseRequisition", fileAsset:"fileAsset", requestForQuotation:"requestForQuotation",
 purchaseCommittee:"purchaseCommittee", inventoryStore:"inventoryStore", inventoryItem:"inventoryItem", inventoryTransfer:"inventoryTransfer",
 inventoryStocktake:"inventoryStocktake", scholarshipAward:"scholarshipAward", fixedAsset:"fixedAsset", vendorInvoice:"vendorInvoice",
 studentProfile:"studentProfile", user:"user", hostelBuilding:"hostelBuilding", hostelRoom:"hostelRoom", hostelAllocation:"hostelAllocation",
 messPlan:"messPlan", transportVehicle:"transportVehicle", transportRoute:"transportRoute", transportStaff:"transportStaff",
 visitorPass:"visitorPass", facilityAsset:"facilityAsset", facilityWorkOrder:"facilityWorkOrder", facilitySpace:"facilitySpace",
 integrationConnection:"integrationConnection", apiWebhookEndpoint:"apiWebhookEndpoint", workflowDefinition:"workflowDefinition",
 workflowExecution:"workflowExecution", dataMigrationJob:"dataMigrationJob", parentTeacherMeeting:"parentTeacherMeeting"
};
const dateFields = new Set(["openingDate","transactionDate","valueDate","periodStart","periodEnd","invoiceDate","dueDate","purchaseDate","capitalizationDate","validUntil","expiryDate","receivedAt","countDate","disbursementDate","issueDate","closingDate","quotedAt","effectiveFrom","effectiveTo","serviceDate","startsAt","endsAt","licenceExpiry","medicalFitnessExpiry","predictionWindowEnd","snapshotDate","scheduledAt"]);
function normalizeValue(key:string,value:unknown):unknown {
 if(typeof value!=="string") return value;
 if(dateFields.has(key)||key.endsWith("At")||key.endsWith("Date")||key.endsWith("Expiry")||key.endsWith("DueAt")) {
  const parsed=new Date(value.length===10?value+"T00:00:00.000Z":value);
  if(Number.isNaN(parsed.getTime())) throw new AppError(key+" must be a valid date/time",422);
  return parsed;
 }
 return value;
}
function assertPermission(actor:AuthenticatedUser,definition:Definition,action:"read"|"write") {
 const permission=action==="read"?definition.read:definition.write;
 if(!hasPermission(actor.roles,permission)) throw new AppError("Insufficient permission for this enterprise operation",403);
}
async function assertFeature(institutionId:string,feature:string) {
 await assertTenantFeature(institutionId,feature as never);
}
async function getDelegate(name:string):Promise<any> {
 const delegate=(prisma as unknown as Record<string,unknown>)[name] as any;
 if(!delegate) throw new AppError("Enterprise resource is unavailable until its database migration is deployed",503);
 return delegate;
}
function sanitize(input:Record<string,unknown>,allowed:string[],required:string[]) {
 const unknown=Object.keys(input).filter(key=>!allowed.includes(key));
 if(unknown.length) throw new AppError("Unsupported fields: "+unknown.join(", "),422);
 const data:Record<string,unknown>={};
 for(const key of allowed) if(input[key]!==undefined) data[key]=normalizeValue(key,input[key]);
 for(const key of required) if(data[key]===undefined||data[key]===null||data[key]==="") throw new AppError(key+" is required",422);
 return data;
}
async function verifyTenantReferences(institutionId:string,data:Record<string,unknown>,resource:string) {
 const referenceMap:Record<string,string>={
  vendorId:"vendor",bankAccountId:"bankAccount",ledgerAccountId:"accountingAccount",costCenterId:"costCenter",departmentId:"department",studentId:"studentProfile",programId:"program",academicYearId:"academicYear",semesterId:"semester",courseOfferingId:"courseOffering",
  campusId:"campus",accountId:"accountingAccount",purchaseOrderId:"purchaseOrder",requisitionId:"purchaseRequisition",rfqId:"requestForQuotation",
  committeeId:"purchaseCommittee",fromStoreId:"inventoryStore",toStoreId:"inventoryStore",storeId:"inventoryStore",itemId:"inventoryItem",
  transferId:"inventoryTransfer",stocktakeId:"inventoryStocktake",scholarshipAwardId:"scholarshipAward",reconciliationId:"bankReconciliation",statementLineId:"bankStatementLine",journalLineId:"accountingJournalLine",purchaseInvoiceId:"purchaseInvoice",vendorInvoiceId:"vendorInvoice",
  roomId:"hostelRoom",buildingId:"hostelBuilding",preferredBuildingId:"hostelBuilding",allocatedRoomId:"hostelRoom",hostelAllocationId:"hostelAllocation",planId:"messPlan",subscriptionId:"messSubscription",vehicleId:"transportVehicle",
  routeId:"transportRoute",driverId:"transportStaff",conductorId:"transportStaff",visitorPassId:"visitorPass",spaceId:"facilitySpace",
  workOrderId:"facilityWorkOrder",connectionId:"integrationConnection",endpointId:"apiWebhookEndpoint",workflowId:"workflowDefinition",
  executionId:"workflowExecution",stepId:"workflowStepDefinition",fileAssetId:"fileAsset",parentUserId:"user",facultyId:"user",meetingId:"parentTeacherMeeting",
  mentorId:"user",assignedToId:"user",assignedCounsellorId:"user",assignedMentorId:"user",assignedWardenId:"user",requestedById:"user",reviewedById:"user",verifiedById:"user",approvedById:"user",createdById:"user",recordedById:"user",
  userId:"user",personId:"user",assignedResponderId:"user",reviewId:"securityAccessReview",jobId:"dataMigrationJob"
 };
 for(const [field,delegateName] of Object.entries(referenceMap)) {
  const value=data[field]; if(value===undefined||value===null||value==="") continue;
  if(field==="studentId") {
   const student=await prisma.studentProfile.findFirst({where:{institutionId,OR:[{id:String(value)},{userId:String(value)}]},select:{id:true}});
   if(!student) throw new AppError(field+" is not a student in this institution",422);
   continue;
  }
  const delegate=await getDelegate(delegateName);
  const row=await delegate.findFirst({where:{id:String(value),institutionId},select:{id:true}});
  if(!row) throw new AppError(field+" is not a record in this institution",422);
 }
 const assetId=data.assetId;
 if(assetId!==undefined&&assetId!==null&&assetId!=="") {
  const assetDelegate=resource==="depreciation-entries"?"fixedAsset":"facilityAsset";
  const delegate=await getDelegate(assetDelegate);
  const row=await delegate.findFirst({where:{id:String(assetId),institutionId},select:{id:true}});
  if(!row) throw new AppError("assetId is not a record in this institution",422);
 }
}
function selfServicePermission(resource:string):string|undefined {
 if(resource==="student-grievances") return "student-grievances.submit";
 if(resource==="hostel-applications") return "hostel.application.submit";
 if(resource==="hostel-movement-requests") return "hostel.movement.request";
 return undefined;
}
function definitionFor(resource:string,actor:AuthenticatedUser,action:"read"|"write",allowSelfService=false) {
 const definition=definitions[resource];
 if(!definition) throw new AppError("Unknown enterprise resource",404);
 const permission=action==="read"?definition.read:definition.write;
 const selfPermission=selfServicePermission(resource);
 if(!hasPermission(actor.roles,permission)&&!(allowSelfService&&selfPermission&&hasPermission(actor.roles,selfPermission))) {
  throw new AppError("Insufficient permission for this enterprise operation",403);
 }
 return definition;
}
async function ownStudentProfile(institutionId:string,actor:AuthenticatedUser) {
 const profile=await prisma.studentProfile.findFirst({where:{institutionId,userId:actor.id,status:"ACTIVE"},select:{id:true}});
 if(!profile) throw new AppError("An active student profile is required for this action",403);
 return profile.id;
}
export async function listEnterpriseResource(institutionId:string,actor:AuthenticatedUser,resource:string,pagination:PaginationParams,filters:Record<string,unknown>={}) {
 const definition=definitionFor(resource,actor,"read",true);
 await assertFeature(institutionId,definition.feature);
 const delegate=await getDelegate(definition.delegate);
 const where:Record<string,unknown>={institutionId};
 const selfPermission=selfServicePermission(resource);
 if(selfPermission&&hasPermission(actor.roles,selfPermission)&&!hasPermission(actor.roles,definition.read)) {
  where.studentId=await ownStudentProfile(institutionId,actor);
 } else {
  for(const key of definition.filters) if(filters[key]!==undefined&&filters[key]!==null&&filters[key]!=="") where[key]=filters[key];
 }
 const [items,total]=await Promise.all([
  delegate.findMany({where,orderBy:{createdAt:"desc"},skip:pagination.skip,take:Math.min(pagination.take,200)}),
  delegate.count({where})
 ]);
 return {items,total};
}
export async function createEnterpriseResource(institutionId:string,actor:AuthenticatedUser,resource:string,input:Record<string,unknown>,meta:Meta) {
 const definition=definitionFor(resource,actor,"write",true);
 await assertFeature(institutionId,definition.feature);
 const data=sanitize(input,definition.fields,definition.required);
 const selfPermission=selfServicePermission(resource);
 if(selfPermission&&hasPermission(actor.roles,selfPermission)&&!hasPermission(actor.roles,definition.write)) {
  data.studentId=await ownStudentProfile(institutionId,actor);
 }
 if(resource==="student-grievances") data.submittedById=input.isAnonymous===true?null:actor.id;
 await verifyTenantReferences(institutionId,data,resource);
 const actorFieldByDelegate:Record<string,string>={
  costCenter:"createdById",bankAccount:"createdById",bankReconciliation:"createdById",bankReconciliationMatch:"matchedById",
  accountsPayableItem:"createdById",accountsReceivableItem:"createdById",vendorInvoice:"createdById",vendorPayment:"createdById",
  fixedAsset:"createdById",assetDepreciationEntry:"createdById",requestForQuotation:"createdById",purchaseCommittee:"createdById",vendorPerformanceReview:"reviewedById",
  purchaseInvoice:"createdById",purchaseReturn:"createdById",inventoryStocktake:"createdById",scholarshipDisbursement:"createdById",
  studentWelfareCase:"createdById",studentMentorshipAssignment:"createdById",parentTeacherMeeting:"createdById",
  messPlan:"createdById",messMenu:"createdById",facilitySpace:"createdById",facilityMaintenancePlan:"createdById",
  institutionIdentityProvider:"createdById",apiWebhookEndpoint:"createdById",dataMigrationJob:"createdById",
  aiAssistantProfile:"createdById",documentValidationRule:"createdById",workflowDefinition:"createdById",workflowStepDefinition:"createdById",
  workflowSlaPolicy:"createdById",tenantBranding:"createdById",securityAccessReview:"openedById",
  inventoryTransfer:"requestedById",workflowExecution:"initiatedById",securityIncident:"reportedById",digitalGatePass:"issuedById",
  facilityBooking:"requestedById",vehicleFuelLog:"createdById",vehicleMaintenanceLog:"createdById",
  campusConsolidationSnapshot:"generatedById",institutionalAnalyticsSnapshot:"generatedById"
 };
 const actorField=actorFieldByDelegate[definition.delegate];
 if(actorField) data[actorField]=actor.id;
 if(definition.fields.includes("submittedById")&&!data.submittedById) data.submittedById=actor.id;
 const delegate=await getDelegate(definition.delegate);
 const row=await delegate.create({data:{institutionId,...data}});
 await recordAuditLog({institutionId,userId:actor.id,action:"enterprise."+resource+".created",entityType:resource,entityId:row.id,metadata:{fields:Object.keys(data)},...meta});
 return row;
}
export async function updateEnterpriseResource(institutionId:string,actor:AuthenticatedUser,resource:string,id:string,input:Record<string,unknown>,meta:Meta) {
 const definition=definitionFor(resource,actor,"write");
 await assertFeature(institutionId,definition.feature);
 const data=sanitize(input,definition.fields,[]);
 await verifyTenantReferences(institutionId,data);
 const delegate=await getDelegate(definition.delegate);
 const changed=await delegate.updateMany({where:{id,institutionId},data});
 if(changed.count!==1) throw new AppError("Enterprise record not found",404);
 const row=await delegate.findFirst({where:{id,institutionId}});
 await recordAuditLog({institutionId,userId:actor.id,action:"enterprise."+resource+".updated",entityType:resource,entityId:id,metadata:{fields:Object.keys(data)},...meta});
 return row;
}
export async function transitionEnterpriseResource(institutionId:string,actor:AuthenticatedUser,resource:string,id:string,nextStatus:string,note:string|undefined,meta:Meta) {
 const definition=definitionFor(resource,actor,"write");
 await assertFeature(institutionId,definition.feature);
 if(!definition.transitions) throw new AppError("This resource has no configured workflow transitions",409);
 const delegate=await getDelegate(definition.delegate);
 const existing=await delegate.findFirst({where:{id,institutionId}});
 if(!existing) throw new AppError("Enterprise record not found",404);
 if(!(definition.transitions[String(existing.status)]??[]).includes(nextStatus)) throw new AppError("Invalid status transition from "+existing.status+" to "+nextStatus,409);
 const now=new Date();
 const extra:Record<string,unknown>={status:nextStatus};
 if(note && "reviewNote" in existing) extra.reviewNote=note;
 if(note && "resolutionNote" in existing) extra.resolutionNote=note;
 if(nextStatus==="APPROVED"||nextStatus==="VERIFIED") {
  if("approvedById" in existing) extra.approvedById=actor.id;
  if("approvedAt" in existing) extra.approvedAt=now;
  if("reviewedById" in existing) extra.reviewedById=actor.id;
  if("reviewedAt" in existing) extra.reviewedAt=now;
 }
 if(nextStatus==="COMPLETED"||nextStatus==="CLOSED"||nextStatus==="RESOLVED"||nextStatus==="RECONCILED") {
  if("completedAt" in existing) extra.completedAt=now;
  if("closedAt" in existing) extra.closedAt=now;
  if("resolvedAt" in existing) extra.resolvedAt=now;
 }
 if(nextStatus==="SUBMITTED"&&"submittedAt" in existing) extra.submittedAt=now;
 if(nextStatus==="FILED") {extra.filedAt=now;extra.filedById=actor.id;}
 if(nextStatus==="PAID"||nextStatus==="DISBURSED") {extra.paidAt=now;extra.processedAt=now;extra.processedById=actor.id;extra.disbursedAt=now;}
 if(nextStatus==="PUBLISHED") {extra.publishedAt=now;extra.publishedById=actor.id;}
 if(nextStatus==="CHECKED_OUT") extra.checkOutAt=now;
 if(nextStatus==="CHECKED_IN"||nextStatus==="RETURNED") {extra.checkInAt=now;extra.actualReturnAt=now;}
 if(nextStatus==="STARTED") extra.actualStart=now;
 if(nextStatus==="COMPLETED"&&"actualEnd" in existing) extra.actualEnd=now;
 const changed=await delegate.updateMany({where:{id,institutionId,status:existing.status},data:extra});
 if(changed.count!==1) throw new AppError("Record changed concurrently; refresh and retry",409);
 const row=await delegate.findFirst({where:{id,institutionId}});
 await recordAuditLog({institutionId,userId:actor.id,action:"enterprise."+resource+".status",entityType:resource,entityId:id,metadata:{from:existing.status,to:nextStatus,note},...meta});
 return row;
}


function requireCustomPermission(actor:AuthenticatedUser,permission:string) {
 if(!hasPermission(actor.roles,permission)) throw new AppError("Insufficient permission",403);
}
export async function importBankStatementLines(institutionId:string,actor:AuthenticatedUser,bankAccountId:string,lines:Array<Record<string,unknown>>,meta:Meta) {
 requireCustomPermission(actor,"accounting.bank.manage");
 await assertFeature(institutionId,"accounting");
 if(!Array.isArray(lines)||lines.length===0||lines.length>10000) throw new AppError("Import must contain 1 to 10,000 statement lines",422);
 const bank=await prisma.bankAccount.findFirst({where:{id:bankAccountId,institutionId,status:"ACTIVE"},select:{id:true}});
 if(!bank) throw new AppError("Active bank account not found",404);
 const rows=lines.map((line,index)=>{
  const dateValue=String(line.transactionDate??"");
  const description=String(line.description??"").trim();
  const debit=Number(line.debit??0),credit=Number(line.credit??0);
  if(!dateValue||!description||!Number.isFinite(debit)||!Number.isFinite(credit)||debit<0||credit<0||(debit>0&&credit>0)) {
   throw new AppError("Invalid bank statement row "+(index+1),422);
  }
  const transactionDate=new Date(dateValue.length===10?dateValue+"T00:00:00.000Z":dateValue);
  const valueDate=line.valueDate?new Date(String(line.valueDate).length===10?String(line.valueDate)+"T00:00:00.000Z":String(line.valueDate)):null;
  if(Number.isNaN(transactionDate.getTime())||(valueDate&&Number.isNaN(valueDate.getTime()))) throw new AppError("Invalid statement date at row "+(index+1),422);
  const stable=[dateValue,description,String(line.reference??""),debit.toFixed(2),credit.toFixed(2),String(line.balance??"")].join("|");
  return {institutionId,bankAccountId,transactionDate,valueDate,description,reference:line.reference?String(line.reference):null,debit,credit,balance:line.balance==null?null:Number(line.balance),sourceHash:createHash("sha256").update(stable).digest("hex"),externalLineId:line.externalLineId?String(line.externalLineId):null};
 });
 const result=await prisma.bankStatementLine.createMany({data:rows,skipDuplicates:true});
 await recordAuditLog({institutionId,userId:actor.id,action:"enterprise.bank-statement.imported",entityType:"BankStatementLine",entityId:bankAccountId,metadata:{received:lines.length,inserted:result.count,duplicates:lines.length-result.count},...meta});
 return {received:lines.length,inserted:result.count,duplicates:lines.length-result.count};
}
export async function compareVendorQuotations(institutionId:string,actor:AuthenticatedUser,rfqId:string) {
 requireCustomPermission(actor,"procurement.rfq.manage");
 await assertFeature(institutionId,"procurement");
 const rfq=await prisma.requestForQuotation.findFirst({where:{id:rfqId,institutionId},select:{id:true}});
 if(!rfq) throw new AppError("RFQ not found",404);
 const quotations=await prisma.vendorQuotation.findMany({
  where:{institutionId,rfqId,status:{not:"REJECTED"}},
  orderBy:[{totalAmount:"asc"},{deliveryDays:"asc"}]
 });
 const vendorIds=[...new Set(quotations.map(item=>item.vendorId))];
 const vendors=await prisma.vendor.findMany({where:{institutionId,id:{in:vendorIds}},select:{id:true,name:true,verificationStatus:true,performanceScore:true}});
 const vendorMap=new Map(vendors.map(vendor=>[vendor.id,vendor]));
 return quotations.map((item,index)=>{
  const vendor=vendorMap.get(item.vendorId);
  return {rank:index+1,quotation:item,vendor,comparison:{
   totalAmount:Number(item.totalAmount),deliveryDays:item.deliveryDays??null,warrantyMonths:item.warrantyMonths??null,
   vendorVerificationStatus:vendor?.verificationStatus??"UNKNOWN",performanceScore:vendor?.performanceScore?Number(vendor.performanceScore):null
  }};
 });
}
export async function getLiveVehicleLocations(institutionId:string,actor:AuthenticatedUser) {
 requireCustomPermission(actor,"transport.tracking.read");
 await assertFeature(institutionId,"transport");
 const since=new Date(Date.now()-24*60*60*1000);
 return prisma.vehicleLocation.findMany({
  where:{institutionId,recordedAt:{gte:since}},
  distinct:["vehicleId"],orderBy:[{vehicleId:"asc"},{recordedAt:"desc"}],
 });
}
export async function listExpiringInventoryBatches(institutionId:string,actor:AuthenticatedUser,days=90) {
 requireCustomPermission(actor,"inventory.read");
 await assertFeature(institutionId,"inventory");
 if(!Number.isInteger(days)||days<1||days>730) throw new AppError("Expiry horizon must be between 1 and 730 days",422);
 const now=new Date(); const end=new Date(now.getTime()+days*86400000);
 const batches=await prisma.inventoryBatch.findMany({
  where:{institutionId,status:"ACTIVE",quantityOnHand:{gt:0},expiryDate:{not:null,lte:end}},
  orderBy:[{expiryDate:"asc"},{itemId:"asc"}],
 });
 const itemIds=[...new Set(batches.map(batch=>batch.itemId))];
 const storeIds=[...new Set(batches.map(batch=>batch.storeId))];
 const [items,stores]=await Promise.all([
  prisma.inventoryItem.findMany({where:{institutionId,id:{in:itemIds}},select:{id:true,sku:true,name:true,unit:true}}),
  prisma.inventoryStore.findMany({where:{institutionId,id:{in:storeIds}},select:{id:true,code:true,name:true}})
 ]);
 const itemMap=new Map(items.map(item=>[item.id,item]));
 const storeMap=new Map(stores.map(store=>[store.id,store]));
 return batches.map(batch=>({...batch,item:itemMap.get(batch.itemId)??null,store:storeMap.get(batch.storeId)??null}));
}
export async function scholarshipDisbursementUtilization(institutionId:string,actor:AuthenticatedUser) {
 requireCustomPermission(actor,"scholarships.read");
 await assertFeature(institutionId,"scholarships");
 const [schemes,disbursements]=await Promise.all([
  prisma.scholarshipScheme.findMany({where:{institutionId},select:{id:true,code:true,name:true,totalBudget:true,awardedAmount:true}}),
  prisma.scholarshipDisbursement.groupBy({by:["status"],where:{institutionId},_sum:{amount:true},_count:{_all:true}})
 ]);
 const stats=disbursements.map(item=>({status:item.status,amount:Number(item._sum.amount??0),count:item._count._all}));
 const totals=stats.reduce((acc,item)=>({count:acc.count+item.count,amount:acc.amount+item.amount}),{count:0,amount:0});
 return {schemes:schemes.map(item=>({id:item.id,code:item.code,name:item.name,budget:Number(item.totalBudget),awarded:Number(item.awardedAmount),utilizationPercent:Number(item.totalBudget)>0?Number((Number(item.awardedAmount)/Number(item.totalBudget)*100).toFixed(2)):0})),disbursements:stats,totalDisbursed:totals};
}

export async function reconcileBankAccount(institutionId:string,actor:AuthenticatedUser,id:string,meta:Meta) {
 requireCustomPermission(actor,"accounting.reconcile");
 await assertFeature(institutionId,"accounting");
 const reconciliation=await prisma.bankReconciliation.findFirst({where:{id,institutionId}});
 if(!reconciliation) throw new AppError("Bank reconciliation not found",404);
 const [lines,matches]=await Promise.all([
  prisma.bankStatementLine.findMany({where:{institutionId,bankAccountId:reconciliation.bankAccountId,transactionDate:{gte:reconciliation.periodStart,lte:reconciliation.periodEnd}}}),
  prisma.bankReconciliationMatch.findMany({where:{institutionId,reconciliationId:id}})
 ]);
 const matchedIds=new Set(matches.map(item=>item.statementLineId));
 const unmatched=lines.filter(line=>!matchedIds.has(line.id)).length;
 const difference=Number(reconciliation.statementBalance)-Number(reconciliation.ledgerBalance);
 const ready=unmatched===0&&Math.abs(difference)<0.01;
 const updated=await prisma.bankReconciliation.update({where:{id},data:{
  difference,status:ready?"RECONCILED":"IN_REVIEW",
  completedAt:ready?new Date():null,completedById:ready?actor.id:null,
  reviewNote:lines.length+" statement rows; "+matches.length+" matched; "+unmatched+" unmatched; difference "+difference.toFixed(2)
 }});
 await recordAuditLog({institutionId,userId:actor.id,action:"enterprise.bank-reconciliation.checked",entityType:"BankReconciliation",entityId:id,metadata:{statementLines:lines.length,matches:matches.length,unmatched,difference},...meta});
 return {reconciliation:updated,statementLines:lines.length,matched:matches.length,unmatched,difference};
}
