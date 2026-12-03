/**
 * ACADLYX — canonical RBAC configuration.
 *
 * This file is the single source of truth for:
 *
 *   1. System roles
 *   2. Permission catalogue
 *   3. Default role -> permission assignments
 *   4. Authority rank
 *   5. Legacy role aliases
 *
 * IMPORTANT:
 *
 * Role != permission != scope != workflow authority.
 *
 * A permission only says that a role may perform a class of operation.
 * Services/controllers must still enforce institution, department,
 * program, course, student, ownership and workflow scope.
 *
 * Frontend navigation is never a security boundary.
 */

/**
 * Workflow dependency catalogue.
 *
 * These are runtime capabilities required to complete an action safely.
 * They are NOT role grants and never expand write authority.
 */
export type PermissionDependencyAccess = "READ" | "WRITE" | "VERIFY";

export type PermissionDependency = {
  permission: string;
  dependencies: Array<{
    permission: string;
    access: PermissionDependencyAccess;
  }>;
};

export const PERMISSION_DEPENDENCIES: PermissionDependency[] = [
  { permission: "library.borrow", dependencies: [
    // Self-service circulation is scoped to the authenticated borrower by the
    // service; it must not require staff-only student-directory access.
    { permission: "library.read", access: "READ" },
  ]},
  { permission: "library.manage", dependencies: [
    { permission: "students.read", access: "READ" },
    { permission: "library.read", access: "READ" },
  ]},
  { permission: "exams.manage", dependencies: [
    { permission: "students.read", access: "READ" },
    { permission: "programs.read", access: "READ" },
    { permission: "departments.read", access: "READ" },
    { permission: "semesters.read", access: "READ" },
    { permission: "sections.read", access: "READ" },
    { permission: "courses.read", access: "READ" },
  ]},
  { permission: "exams.invigilate", dependencies: [
    { permission: "students.read", access: "READ" },
    { permission: "sections.read", access: "READ" },
  ]},
  { permission: "exams.approve", dependencies: [
    { permission: "marks.read", access: "READ" },
    { permission: "students.read", access: "READ" },
    { permission: "courses.read", access: "READ" },
  ]},
  { permission: "attendance.mark", dependencies: [
    { permission: "students.read", access: "READ" },
    { permission: "course-offerings.read", access: "READ" },
    { permission: "sections.read", access: "READ" },
  ]},
  { permission: "marks.enter", dependencies: [
    { permission: "students.read", access: "READ" },
    { permission: "course-offerings.read", access: "READ" },
  ]},
  { permission: "fees.assign", dependencies: [
    { permission: "students.read", access: "READ" },
    { permission: "programs.read", access: "READ" },
  ]},
  { permission: "fees.payment.record", dependencies: [
    { permission: "students.read", access: "READ" },
    { permission: "fees.invoice.read", access: "READ" },
  ]},
  { permission: "fees.concession.apply", dependencies: [
    { permission: "students.read", access: "READ" },
  ]},
  { permission: "admissions.manage", dependencies: [
    { permission: "programs.read", access: "READ" },
    { permission: "departments.read", access: "READ" },
    { permission: "documents.read", access: "READ" },
  ]},
  { permission: "obe.mapping.manage", dependencies: [
    { permission: "programs.read", access: "READ" },
    { permission: "courses.read", access: "READ" },
  ]},
  { permission: "obe.assessment.manage", dependencies: [
    { permission: "courses.read", access: "READ" },
    { permission: "course-offerings.read", access: "READ" },
  ]},
];

export const PERMISSIONS = [
  // Institutional procurement, inventory and scholarships
  { key: "procurement.read", module: "procurement", description: "View vendors, requisitions, purchase orders and goods receipts" },
  { key: "procurement.manage", module: "procurement", description: "Manage vendors and draft purchase requisitions" },
  { key: "procurement.submit", module: "procurement", description: "Submit purchase requisitions for review" },
  { key: "procurement.approve", module: "procurement", description: "Approve or return purchase requisitions and purchase orders" },
  { key: "procurement.issue", module: "procurement", description: "Issue approved purchase orders to vendors" },
  { key: "procurement.receive", module: "procurement", description: "Record goods received against approved purchase orders" },
  { key: "inventory.read", module: "inventory", description: "View stores, item catalogue and stock balances" },
  { key: "inventory.manage", module: "inventory", description: "Manage inventory item and store masters" },
  { key: "inventory.move", module: "inventory", description: "Record inventory receipts, issues and controlled adjustments" },
  { key: "scholarships.read", module: "scholarships", description: "View scholarship schemes, applications and awards within scope" },
  { key: "scholarships.manage", module: "scholarships", description: "Manage scholarship schemes and application windows" },
  { key: "scholarships.apply", module: "scholarships", description: "Apply for scholarships as the authenticated student" },
  { key: "scholarships.review", module: "scholarships", description: "Review and recommend scholarship applications" },
  { key: "scholarships.award", module: "scholarships", description: "Approve scholarship awards and fee concessions" },

  // Campus operations
  { key: "hostel.read", module: "hostel", description: "View hostel buildings, rooms and allocations within scope" },
  { key: "hostel.manage", module: "hostel", description: "Manage hostel buildings and room capacity" },
  { key: "hostel.allocate", module: "hostel", description: "Allocate and release hostel beds" },
  { key: "transport.read", module: "transport", description: "View routes, vehicles and student transport allocations" },
  { key: "transport.manage", module: "transport", description: "Manage fleet, route and transport records" },
  { key: "transport.assign", module: "transport", description: "Assign students to active routes and vehicles" },
  { key: "visitors.read", module: "visitors", description: "View visitor passes and campus entry status" },
  { key: "visitors.manage", module: "visitors", description: "Issue visitor passes and record check-in/check-out" },
  { key: "facilities.read", module: "facilities", description: "View institutional assets and maintenance work orders" },
  { key: "facilities.manage", module: "facilities", description: "Manage facility assets and work order assignments" },
  { key: "facilities.close", module: "facilities", description: "Resolve and close facility work orders" },

  // Research, internships and alumni
  { key: "research.read", module: "research", description: "View research projects and institutional research outputs" },
  { key: "research.manage", module: "research", description: "Manage research projects, grants and research output evidence" },
  { key: "internships.read", module: "internships", description: "View internship opportunities and applications" },
  { key: "internships.manage", module: "internships", description: "Manage internship opportunities and placement lifecycle" },
  { key: "internships.apply", module: "internships", description: "Apply to eligible internship opportunities as the student" },
  { key: "alumni.read", module: "alumni", description: "View consented alumni profiles and engagement records" },
  { key: "alumni.manage", module: "alumni", description: "Manage alumni profiles and engagement records" },

  // Integration governance
  { key: "integrations.read", module: "integrations", description: "View institutional integration connections and event history" },
  { key: "integrations.manage", module: "integrations", description: "Configure and activate institution-owned integration connections" },
  { key: "integrations.replay", module: "integrations", description: "Retry failed or delayed integration events" },
  { key: "api-keys.manage", module: "integrations", description: "Issue and revoke scoped institutional API client keys" },

  { key: "users.read", module: "users", description: "View users" },
  { key: "users.create", module: "users", description: "Create users" },
  { key: "users.update", module: "users", description: "Update users" },
  { key: "users.delete", module: "users", description: "Delete or deactivate users" },

  { key: "students.read", module: "students", description: "View students within scope" },
  { key: "students.create", module: "students", description: "Create students through institutional student administration" },
  { key: "students.update", module: "students", description: "Update student master records within scope" },

  { key: "attendance.read", module: "attendance", description: "View attendance within scope" },
  { key: "attendance.mark", module: "attendance", description: "Mark attendance for assigned classes" },
  { key: "attendance.correct", module: "attendance", description: "Raise attendance correction requests" },
  { key: "attendance.approve", module: "attendance", description: "Approve attendance corrections within authority" },
  { key: "attendance.lock", module: "attendance", description: "Finalise and lock attendance" },
  { key: "attendance.policy", module: "attendance", description: "Configure attendance policy" },

  { key: "assignments.read", module: "assignments", description: "View assignments within scope" },
  { key: "assignments.create", module: "assignments", description: "Create assignments" },
  { key: "assignments.update", module: "assignments", description: "Edit or publish assignments" },
  { key: "assignments.review", module: "assignments", description: "Review or grade assignments" },
  { key: "assignments.submit", module: "assignments", description: "Submit assignment work" },

  { key: "marks.read", module: "marks", description: "View academic marks within scope" },
  { key: "marks.enter", module: "marks", description: "Enter academic marks for assigned courses" },

  {
    key: "site.manage",
    module: "site",
    description: "Manage public institutional website content",
  },
  {
    key: "site.approve",
    module: "site",
    description: "Approve or reject submitted institutional website changes",
  },

  { key: "imports.manage", module: "imports", description: "Import institutional data" },
  { key: "people.import", module: "people", description: "Bulk import students, faculty and staff within authorized scope" },
  { key: "reports.read", module: "reports", description: "View reports within scope" },
  { key: "intelligence.read", module: "intelligence", description: "View institutional intelligence" },

  {
    key: "institutions.manage",
    module: "institutions",
    description: "Manage institutions at platform level",
  },

  { key: "departments.read", module: "academics", description: "View departments" },
  { key: "departments.create", module: "academics", description: "Create departments" },
  { key: "departments.update", module: "academics", description: "Update departments" },
  { key: "departments.delete", module: "academics", description: "Deactivate departments" },

  { key: "programs.read", module: "academics", description: "View programs" },
  { key: "programs.create", module: "academics", description: "Create programs" },
  { key: "programs.update", module: "academics", description: "Update programs" },
  { key: "programs.delete", module: "academics", description: "Deactivate programs" },

  { key: "batches.read", module: "academics", description: "View student batches" },
  { key: "batches.create", module: "academics", description: "Create student batches" },
  { key: "batches.update", module: "academics", description: "Update student batches" },
  { key: "batches.delete", module: "academics", description: "Deactivate student batches" },

  { key: "academic-years.read", module: "academics", description: "View academic years" },
  { key: "academic-years.create", module: "academics", description: "Create academic years" },
  { key: "academic-years.update", module: "academics", description: "Update academic years" },

  { key: "semesters.read", module: "academics", description: "View semesters" },
  { key: "semesters.create", module: "academics", description: "Create semesters" },
  { key: "semesters.update", module: "academics", description: "Update semesters" },
  { key: "semesters.delete", module: "academics", description: "Deactivate semesters" },

  { key: "sections.read", module: "academics", description: "View sections" },
  { key: "sections.create", module: "academics", description: "Create sections" },
  { key: "sections.update", module: "academics", description: "Update sections" },
  { key: "sections.delete", module: "academics", description: "Deactivate sections" },

  { key: "courses.read", module: "academics", description: "View courses" },
  { key: "courses.create", module: "academics", description: "Create courses" },
  { key: "courses.update", module: "academics", description: "Update courses" },
  { key: "courses.delete", module: "academics", description: "Deactivate courses" },

  { key: "course-offerings.read", module: "academics", description: "View course offerings" },
  { key: "course-offerings.create", module: "academics", description: "Create course offerings" },
  { key: "course-offerings.update", module: "academics", description: "Update course offerings" },
  { key: "course-offerings.delete", module: "academics", description: "Close course offerings" },

  { key: "obe.read", module: "obe", description: "View outcome based education data" },
  { key: "obe.manage", module: "obe", description: "Manage OBE configuration and records within scope" },
  { key: "obe.programme-outcomes.manage", module: "obe", description: "Create and update programme outcomes and PSOs within scope" },
  { key: "obe.mapping.manage", module: "obe", description: "Create and update CO-PO/PSO mappings" },
  { key: "obe.mapping.submit", module: "obe", description: "Submit CO-PO/PSO mappings for review" },
  { key: "obe.assessment.manage", module: "obe", description: "Manage OBE assessments and CO question mapping" },
  { key: "obe.attainment.calculate", module: "obe", description: "Calculate CO and PO/PSO attainment" },
  { key: "obe.attainment.approve", module: "obe", description: "Approve OBE mappings and attainment runs" },
  { key: "obe.policy.manage", module: "obe", description: "Configure OBE attainment policies" },
  { key: "obe.indirect.manage", module: "obe", description: "Manage indirect OBE evidence" },
  { key: "obe.reports.read", module: "obe", description: "View OBE reports and analytics" },

  { key: "timetable.read", module: "timetable", description: "View timetables" },
  { key: "timetable.manage", module: "timetable", description: "Manage timetables" },


  { key: "exams.read", module: "exams", description: "View examinations" },
  { key: "exams.manage", module: "exams", description: "Manage examination operations" },
  { key: "exams.approve", module: "exams", description: "Approve, lock and publish examination marks" },
  { key: "exams.invigilate", module: "exams", description: "Record examination attendance and incidents" },
  { key: "exams.revaluate", module: "exams", description: "Handle examination revaluation authority" },

  { key: "results.read", module: "exams", description: "View examination results within scope" },

  { key: "fees.read", module: "fees", description: "View fee records within scope" },
  { key: "fees.collection.read", module: "fees", description: "View authorized fee collection summaries" },
  { key: "fees.structure.read", module: "fees", description: "View fee structures and heads" },
  { key: "fees.structure.manage", module: "fees", description: "Create and update fee structures and heads" },
  { key: "fees.structure.approve", module: "fees", description: "Approve fee structures for institutional billing" },
  { key: "fees.structure.publish", module: "fees", description: "Publish institution fee structures directly as Chairman" },
  { key: "fees.assign", module: "fees", description: "Assign fees and generate invoices" },
  { key: "fees.invoice.read", module: "fees", description: "View authorized invoices" },
  { key: "fees.invoice.manage", module: "fees", description: "Create, update and cancel invoices" },
  { key: "fees.payment.read", module: "fees", description: "View authorized payments" },
  { key: "fees.payment.record", module: "fees", description: "Record and reconcile payments" },
  { key: "fees.receipt.read", module: "fees", description: "View authorized receipts" },
  { key: "fees.receipt.generate", module: "fees", description: "Generate receipts for valid payments" },
  { key: "fees.concession.read", module: "fees", description: "View concessions" },
  { key: "fees.concession.manage", module: "fees", description: "Create concession requests" },
  { key: "fees.concession.approve", module: "fees", description: "Approve concessions" },
  { key: "fees.refund.read", module: "fees", description: "View refunds" },
  { key: "fees.refund.request", module: "fees", description: "Request refunds" },
  { key: "fees.refund.approve", module: "fees", description: "Approve refunds" },
  { key: "fees.refund.process", module: "fees", description: "Process approved refunds" },
  { key: "fees.reports.read", module: "fees", description: "View financial reports" },
  { key: "fees.reports.export", module: "fees", description: "Export authorized financial reports" },

  { key: "fees.manage", module: "fees", description: "Manage fee heads, structures and invoices" },
  { key: "fees.pay", module: "fees", description: "Record fee payments and issue receipts" },
  { key: "fees.refund", module: "fees", description: "Process or request fee refunds" },
  { key: "fees.approve", module: "fees", description: "Approve fee concessions and refunds" },
  { key: "fees.reconcile", module: "fees", description: "Reconcile financial payments" },

  { key: "parent-links.read", module: "parent-portal", description: "View parent-student links" },
  { key: "parent-links.manage", module: "parent-portal", description: "Manage parent-student links" },
  { key: "parent-portal.read", module: "parent-portal", description: "Use linked-student portal views" },

  { key: "notifications.manage", module: "notifications", description: "Send notifications within scope" },

  { key: "documents.read", module: "documents", description: "View documents within scope" },
  { key: "documents.manage", module: "documents", description: "Manage documents within scope" },

  { key: "admissions.read", module: "admissions", description: "View admission applications" },
  { key: "admissions.manage", module: "admissions", description: "Process admission applications" },

  { key: "placements.read", module: "placements", description: "View placement opportunities, applications and placement intelligence" },
  { key: "placements.manage", module: "placements", description: "Manage placement opportunities and application workflow" },
  { key: "placements.apply", module: "placements", description: "Apply to eligible placement opportunities" },

  { key: "hr.read", module: "hr", description: "View employee records" },
  { key: "hr.manage", module: "hr", description: "Manage employee records" },
  { key: "hr.recruitment.read", module: "hr", description: "View recruitment requisitions and applicants" },
  { key: "hr.recruitment.manage", module: "hr", description: "Create requisitions and manage applicant stages" },
  { key: "hr.documents.read", module: "hr", description: "View employee personnel files" },
  { key: "hr.documents.manage", module: "hr", description: "Upload and verify employee personnel files" },
  { key: "hr.onboarding.read", module: "hr", description: "View employee onboarding tasks" },
  { key: "hr.onboarding.manage", module: "hr", description: "Manage employee onboarding tasks" },
  { key: "hr.attendance.read", module: "hr", description: "View employee attendance records" },
  { key: "hr.attendance.manage", module: "hr", description: "Manage shifts, assignments and attendance review" },
  { key: "hr.shifts.manage", module: "hr", description: "Create and manage employee work shifts" },
  { key: "hr.overtime.read", module: "hr", description: "View employee overtime requests" },
  { key: "hr.overtime.approve", module: "hr", description: "Approve or reject employee overtime" },
  { key: "hr.payroll.read", module: "hr", description: "View salary structures, payroll runs and payslips" },
  { key: "hr.payroll.self.read", module: "hr", description: "View only the signed-in employee’s approved payslips" },
  { key: "hr.payroll.manage", module: "hr", description: "Manage salary components, structures and payroll runs" },
  { key: "hr.payroll.verify", module: "hr", description: "Verify configured statutory payroll rules" },
  { key: "hr.payroll.approve", module: "hr", description: "Approve or reject payroll runs" },
  { key: "hr.payroll.pay", module: "hr", description: "Record payroll disbursement after independent approval" },
  { key: "hr.expenses.self", module: "hr", description: "Submit and view personal expense claims" },
  { key: "hr.expenses.read", module: "hr", description: "View institutional employee expense claims" },
  { key: "hr.expenses.approve", module: "hr", description: "Approve or reject employee expense claims" },
  { key: "hr.expenses.pay", module: "hr", description: "Record reimbursement payment references" },
  { key: "hr.advances.self", module: "hr", description: "Request and view personal employee advances" },
  { key: "hr.advances.read", module: "hr", description: "View institutional employee advance records" },
  { key: "hr.advances.approve", module: "hr", description: "Approve or reject employee advance requests" },
  { key: "hr.advances.disburse", module: "hr", description: "Record approved employee advance disbursements" },
  { key: "hr.advances.repay", module: "hr", description: "Record employee advance repayments" },
  { key: "hr.training.read", module: "hr", description: "View employee training, FDP and certification records" },
  { key: "hr.training.self", module: "hr", description: "View and enroll in personal training programs" },
  { key: "hr.training.manage", module: "hr", description: "Create training programs and verify completion" },
  { key: "hr.appraisal.read", module: "hr", description: "View employee appraisal cycles and reviews" },
  { key: "hr.appraisal.self", module: "hr", description: "View personal appraisal records" },
  { key: "hr.appraisal.manage", module: "hr", description: "Create appraisal cycles and employee reviews" },
  { key: "hr.appraisal.submit", module: "hr", description: "Submit personal self-assessment" },
  { key: "hr.appraisal.review", module: "hr", description: "Review assigned employee appraisals" },
  { key: "hr.appraisal.acknowledge", module: "hr", description: "Acknowledge completed appraisal" },
  { key: "hr.workload.read", module: "hr", description: "View faculty workload plans" },
  { key: "hr.workload.self", module: "hr", description: "View personal workload plan" },
  { key: "hr.workload.manage", module: "hr", description: "Create faculty workload plans" },
  { key: "hr.workload.approve", module: "hr", description: "Approve faculty workload plans" },
  { key: "hr.benefits.read", module: "hr", description: "View employee benefit and insurance records" },
  { key: "hr.benefits.self", module: "hr", description: "View personal benefit and insurance records" },
  { key: "hr.benefits.manage", module: "hr", description: "Manage employee benefit enrollments" },
  { key: "hr.exit.self", module: "hr", description: "Submit and view personal exit requests" },
  { key: "hr.exit.read", module: "hr", description: "View institutional employee exit cases" },
  { key: "hr.exit.manage", module: "hr", description: "Review exit requests and manage clearances" },
  { key: "hr.exit.settle", module: "hr", description: "Prepare final settlement breakdowns and certificates" },
  { key: "hr.exit.pay", module: "hr", description: "Record final settlement payment references" },
  { key: "accreditation.read", module: "accreditation", description: "View accreditation frameworks, criteria and readiness" },
  { key: "accreditation.manage", module: "accreditation", description: "Manage frameworks, criteria and deadlines" },
  { key: "accreditation.evidence.read", module: "accreditation", description: "View accreditation evidence repository" },
  { key: "accreditation.evidence.manage", module: "accreditation", description: "Upload and version accreditation evidence" },
  { key: "accreditation.review", module: "accreditation", description: "Verify accreditation evidence and indicators" },
  { key: "accreditation.atr.manage", module: "accreditation", description: "Manage Action Taken Reports" },
  { key: "accreditation.reports.manage", module: "accreditation", description: "Prepare and manage AQAR, SSR and NBA reports" },
  { key: "regulatory.read", module: "regulatory", description: "View AISHE and NIRF reporting workspaces" },
  { key: "regulatory.manage", module: "regulatory", description: "Create and revise statutory reporting datasets" },
  { key: "regulatory.validate", module: "regulatory", description: "Validate regulatory report data and template mapping" },
  { key: "regulatory.submit", module: "regulatory", description: "Record external regulatory report submissions" },
  { key: "compliance.read", module: "compliance", description: "View institutional compliance obligations and evidence" },
  { key: "compliance.manage", module: "compliance", description: "Create and maintain institutional compliance register items" },
  { key: "compliance.review", module: "compliance", description: "Review submitted compliance obligations" },
  { key: "compliance.approve", module: "compliance", description: "Approve, waive and close compliance obligations" },
  { key: "compliance.submit", module: "compliance", description: "Submit assigned compliance obligations and attest completion" },
  { key: "communication.read", module: "communications", description: "View consent records and communication delivery history" },
  { key: "communication.send", module: "communications", description: "Send consent-checked institutional communications" },
  { key: "accounting.read", module: "accounting", description: "View the chart of accounts, posted journals and trial balance" },
  { key: "accounting.accounts.manage", module: "accounting", description: "Create and maintain the institutional chart of accounts" },
  { key: "accounting.journals.manage", module: "accounting", description: "Create and revise draft accounting journal entries" },
  { key: "accounting.journals.submit", module: "accounting", description: "Submit balanced journal entries for approval" },
  { key: "accounting.journals.approve", module: "accounting", description: "Approve submitted accounting journal entries" },
  { key: "accounting.journals.post", module: "accounting", description: "Post approved journal entries to the general ledger" },
  { key: "accounting.journals.reverse", module: "accounting", description: "Create controlled reversing journal entries" },
  { key: "budgets.read", module: "budgets", description: "View institutional budget plans and actuals" },
  { key: "budgets.manage", module: "budgets", description: "Create and revise draft institutional budgets" },
  { key: "budgets.submit", module: "budgets", description: "Submit institutional budgets for approval" },
  { key: "budgets.approve", module: "budgets", description: "Approve or return submitted budgets" },
  { key: "budgets.activate", module: "budgets", description: "Activate approved budgets for institutional monitoring" },

  { key: "leave.apply", module: "leave", description: "Apply for leave" },
  { key: "leave.read", module: "leave", description: "View leave requests within scope" },
  { key: "leave.approve", module: "leave", description: "Approve or reject leave within configured authority" },
  { key: "leave.manage", module: "leave", description: "Manage leave types and leave administration" },

  { key: "library.read", module: "library", description: "Browse library catalogue" },
  { key: "library.borrow", module: "library", description: "Use personal library services" },
  { key: "library.manage", module: "library", description: "Manage library catalogue and circulation" },
  { key: "library.fines.waive.request", module: "library", description: "Request library fine waivers" },
  { key: "library.fines.waive.approve", module: "library", description: "Approve library fine waivers" },

  { key: "calendar.read", module: "calendar", description: "View academic calendar" },
  { key: "calendar.manage", module: "calendar", description: "Manage academic calendar" },
  { key: "events.read", module: "events", description: "View institutional events" },
  { key: "events.manage", module: "events", description: "Manage institutional events" },
  { key: "club.read", module: "clubs", description: "View assigned club within scope" },
  { key: "club.manage", module: "clubs", description: "Manage assigned club within scope" },

  { key: "enrollment.submit", module: "enrollment", description: "Submit own academic enrollment requests" },
  { key: "enrollment.read", module: "enrollment", description: "View academic enrollment requests within scope" },
  { key: "enrollment.approve", module: "enrollment", description: "Approve or reject academic enrollment requests within scope" },

  { key: "registration.submit", module: "registration", description: "Submit course registration" },
  { key: "registration.read", module: "registration", description: "View registrations within scope" },
  { key: "registration.approve", module: "registration", description: "Approve course registrations" },
  { key: "registration.withdrawal.request", module: "registration", description: "Request withdrawal from an approved course" },
  { key: "registration.withdrawal.approve", module: "registration", description: "Approve or reject course withdrawal requests within scope" },
  { key: "registration.withdrawal.override", module: "registration", description: "Perform an exceptional administrative course withdrawal with a recorded reason" },

  { key: "promotions.read", module: "promotions", description: "View student movement requests" },
  { key: "promotions.manage", module: "promotions", description: "Create student movement requests" },
  { key: "promotions.approve", module: "promotions", description: "Approve student movement requests" },

  { key: "certificates.request", module: "certificates", description: "Request certificates" },
  { key: "certificates.read", module: "certificates", description: "View certificate requests" },
  { key: "certificates.issue", module: "certificates", description: "Issue certificates" },

  { key: "audit.read", module: "audit", description: "View audit trail" },

  { key: "lms.read", module: "lms", description: "View LMS content" },
  { key: "lms.manage", module: "lms", description: "Manage LMS content" },
  { key: "lms.attempt", module: "lms", description: "Attempt LMS assessments" },
  { key: "lms.grade", module: "lms", description: "Grade LMS assessments" },

  { key: "operations.read", module: "operations", description: "View operational records" },
  { key: "operations.manage", module: "operations", description: "Manage operational records" },
  { key: "maintenance.raise", module: "operations", description: "Raise maintenance requests" },

  { key: "campuses.read", module: "campuses", description: "View campuses" },
  { key: "campuses.create", module: "campuses", description: "Create campuses" },
  { key: "campuses.update", module: "campuses", description: "Update campuses" },
  { key: "campuses.delete", module: "campuses", description: "Remove campuses" },

  { key: "plans.manage", module: "saas", description: "Manage platform subscription plans" },

  { key: "accounting.cost-centres.read", module: "accounting", description: "View cost centres and department/programme accounting" },
  { key: "accounting.cost-centres.manage", module: "accounting", description: "Create and manage cost centres" },
  { key: "accounting.bank.read", module: "accounting", description: "View bank accounts, statements and reconciliations" },
  { key: "accounting.bank.manage", module: "accounting", description: "Manage bank accounts and statement imports" },
  { key: "accounting.reconcile", module: "accounting", description: "Match and approve bank reconciliations" },
  { key: "accounting.payables.read", module: "accounting", description: "View accounts payable and vendor payment liabilities" },
  { key: "accounting.payables.manage", module: "accounting", description: "Create and settle vendor payables" },
  { key: "accounting.receivables.read", module: "accounting", description: "View accounts receivable" },
  { key: "accounting.receivables.manage", module: "accounting", description: "Create and reconcile receivables" },
  { key: "accounting.assets.read", module: "accounting", description: "View fixed assets and depreciation schedules" },
  { key: "accounting.assets.manage", module: "accounting", description: "Manage fixed assets and post depreciation" },
  { key: "procurement.rfq.manage", module: "procurement", description: "Create RFQs and compare vendor quotations" },
  { key: "procurement.committee.manage", module: "procurement", description: "Manage purchase committees and decisions" },
  { key: "procurement.invoice.manage", module: "procurement", description: "Manage purchase invoices and returns" },
  { key: "procurement.vendor.verify", module: "procurement", description: "Verify vendor credentials and statutory documents" },
  { key: "procurement.vendor.review", module: "procurement", description: "Record vendor performance reviews" },
  { key: "inventory.transfers.manage", module: "inventory", description: "Manage department-wise store transfers" },
  { key: "inventory.batches.manage", module: "inventory", description: "Manage barcode, batch and expiry tracking" },
  { key: "inventory.stocktake.manage", module: "inventory", description: "Run physical inventory verification and valuation" },
  { key: "scholarships.disburse", module: "scholarships", description: "Approve and process scholarship disbursements" },
  { key: "student-grievances.read", module: "students", description: "View grievance and anti-ragging cases within authority" },
  { key: "student-grievances.manage", module: "students", description: "Assign, investigate and resolve student grievances" },
  { key: "student-grievances.submit", module: "students", description: "Submit a confidential student grievance" },
  { key: "student-welfare.read", module: "students", description: "View student mentorship, counselling and welfare cases" },
  { key: "student-welfare.manage", module: "students", description: "Manage student welfare and disciplinary cases" },
  { key: "mentorship.manage", module: "students", description: "Assign and manage faculty mentors" },
  { key: "feedback.read", module: "students", description: "View feedback and institutional surveys" },
  { key: "feedback.submit", module: "students", description: "Submit student and parent feedback" },
  { key: "ptm.manage", module: "students", description: "Schedule parent-teacher meetings and follow-ups" },
  { key: "hostel.applications.read", module: "hostel", description: "View hostel applications and waiting lists" },
  { key: "hostel.applications.manage", module: "hostel", description: "Review and allocate hostel applications" },
  { key: "hostel.mess.manage", module: "hostel", description: "Manage mess subscriptions, menus and meal attendance" },
  { key: "hostel.complaints.manage", module: "hostel", description: "Manage hostel complaints and warden dashboard" },
  { key: "hostel.movement.approve", module: "hostel", description: "Approve student outings and late-entry requests" },
  { key: "hostel.movement.request", module: "hostel", description: "Request hostel outings and late-entry permissions" },
  { key: "hostel.application.submit", module: "hostel", description: "Apply for hostel accommodation" },
  { key: "transport.staff.manage", module: "transport", description: "Manage drivers, conductors and verification" },
  { key: "transport.tracking.read", module: "transport", description: "View live fleet location and route telemetry" },
  { key: "transport.maintenance.manage", module: "transport", description: "Manage fuel, insurance, fleet and maintenance records" },
  { key: "security.incidents.read", module: "operations", description: "View security incidents and response timelines" },
  { key: "security.incidents.manage", module: "operations", description: "Manage emergency response and incident resolution" },
  { key: "facilities.bookings.read", module: "facilities", description: "View classroom, lab and auditorium bookings" },
  { key: "facilities.bookings.manage", module: "facilities", description: "Request and approve facility bookings" },
  { key: "facilities.maintenance.manage", module: "facilities", description: "Manage preventive maintenance plans and tasks" },
  { key: "integrations.sso.manage", module: "integrations", description: "Configure Google Workspace, Microsoft Entra and institutional SSO" },
  { key: "integrations.mappings.manage", module: "integrations", description: "Manage external API and field mappings" },
  { key: "integrations.webhooks.manage", module: "integrations", description: "Manage API webhooks and delivery retries" },
  { key: "analytics.read", module: "analytics", description: "View institutional analytics and reporting snapshots" },
  { key: "analytics.manage", module: "analytics", description: "Generate and manage institutional analytics snapshots" },
  { key: "ai.assistants.manage", module: "intelligence", description: "Configure AI assistants and permitted tools" },
  { key: "documents.extract", module: "documents", description: "Run and review document extraction and validation" },
  { key: "workflow.definitions.manage", module: "operations", description: "Build and publish no-code workflows" },
  { key: "workflow.tasks.read", module: "operations", description: "View assigned workflow tasks and SLA status" },
  { key: "workflow.tasks.act", module: "operations", description: "Complete conditional approval and escalation tasks" },
  { key: "workflow.sla.manage", module: "operations", description: "Configure workflow SLA and escalation policies" },
  { key: "data.migration.manage", module: "import_export", description: "Manage validated data migration jobs" },
  { key: "data.warehouse.manage", module: "analytics", description: "Manage centralized warehouse and campus consolidation" },
  { key: "tenants.branding.manage", module: "cms", description: "Manage tenant white-label branding" },
  { key: "tenants.analytics.read", module: "analytics", description: "View tenant usage and adoption analytics" },
  { key: "backup.read", module: "audit", description: "View backup and disaster-recovery status" },
  { key: "backup.manage", module: "audit", description: "Manage backup verification and restore tests" },
  { key: "security.access-review.manage", module: "audit", description: "Run periodic user access and permission reviews" },

  { key: "hr.payroll.accounting.post", module: "accounting", description: "Post approved payroll runs to the general ledger" },

  // Typed capabilities granted by getRolePermissions() for scoped communications.
  { key: "notices.read", module: "notices", description: "View notices within the user's authorized scope" },
  { key: "notices.manage", module: "notices", description: "Create and manage notices within the user's authorized scope" },
  { key: "notifications.read", module: "notifications", description: "View notifications available to the authenticated user" },
] as const;

export type PermissionKey =
  (typeof PERMISSIONS)[number]["key"];

/**
 * Canonical application roles. Legacy MANAGEMENT/STAFF values are accepted
 * only as database/input compatibility aliases and are never canonical roles.
 */
export const SYSTEM_ROLE_NAMES = [
  "SUPER_ADMIN",
  "INSTITUTION_ADMIN",
  "CHAIRMAN",
  "MANAGEMENT",
  "DIRECTOR",
  "DEAN",
  "REGISTRAR",
  "HOD",
  "FACULTY",
  "ACCOUNTS",
  "HR",
  "ADMISSIONS",
  "EXAMINATION",
  "LIBRARIAN",
  "PLACEMENT",
  "IT",
  "CMS",
  "STUDENT",
  "PARENT",
  "CLUB_PRESIDENT",

] as const;

export type SystemRoleName =
  (typeof SYSTEM_ROLE_NAMES)[number];

/**
 * Roles that may exist only at platform level.
 */
export const PLATFORM_ROLES = [
  "SUPER_ADMIN",
  "CMS",
] as const;

/**
 * Roles that are institution scoped.
 */
export const INSTITUTION_ROLES = SYSTEM_ROLE_NAMES.filter(
  (role) => !PLATFORM_ROLES.includes(role as (typeof PLATFORM_ROLES)[number])
) as readonly SystemRoleName[];

/**
 * Legacy aliases.
 *
 * Existing production records are not silently destroyed.
 * New application logic should use the canonical role names.
 */
export const LEGACY_ROLE_ALIASES: Record<string, SystemRoleName> = {};

export function normalizeRoleName(
  role: string
): SystemRoleName | null {
  const normalized = role.trim().toUpperCase();
  const canonicalAlias = LEGACY_ROLE_ALIASES[normalized];
  if (canonicalAlias) return canonicalAlias;

  if (SYSTEM_ROLE_NAMES.includes(normalized as SystemRoleName)) {
    return normalized as SystemRoleName;
  }

  return null;
}

export function isSupportedRole(
  role: string
): boolean {
  return (
    normalizeRoleName(
      role
    ) !== null
  );
}

export function isPlatformRole(
  role: string
): boolean {
  const normalized = normalizeRoleName(role);
  return Boolean(
    normalized && PLATFORM_ROLES.includes(normalized as (typeof PLATFORM_ROLES)[number])
  );
}

export function isInstitutionRole(
  role: string
): boolean {
  const normalized =
    normalizeRoleName(
      role
    );

  return Boolean(
    normalized &&
      normalized !== "SUPER_ADMIN"
  );
}

export function getCanonicalRoleNames(
  roles: readonly string[]
): SystemRoleName[] {
  const result =
    new Set<SystemRoleName>();

  for (
    const role of roles
  ) {
    const normalized =
      normalizeRoleName(
        role
      );

    if (normalized) {
      result.add(
        normalized
      );
    }
  }

  return [
    ...result,
  ];
}


const ACADEMIC_READ: PermissionKey[] = [
  "departments.read",
  "programs.read",
  "batches.read",
  "academic-years.read",
  "semesters.read",
  "sections.read",
  "courses.read",
  "course-offerings.read",
];

const LEADERSHIP_READ: PermissionKey[] = [
  "students.read",
  "attendance.read",
  "assignments.read",
  "marks.read",
  "reports.read",
  "intelligence.read",
  "users.read",

  ...ACADEMIC_READ,

  "timetable.read",
  "notices.read",
  "exams.read",
  "results.read",
  "fees.read",
  "parent-links.read",
  "parent-portal.read",
  "notifications.read",
  "documents.read",
  "admissions.read",
  "hr.read",
  "leave.read",
  "library.read",
  "calendar.read",
  "registration.read",
  "promotions.read",
  "certificates.read",
  "operations.read",
  "campuses.read",
];

/**
 * Default permissions by role.
 *
 * IMPORTANT:
 *
 * SUPER_ADMIN deliberately does NOT receive every institutional permission.
 *
 * Platform administration and institution administration are separate
 * authority domains.
 *
 * Super Admin can provision institutions, manage platform security and
 * designate institution administrators/CMS users, but does not become the
 * operational Accounts/HR/Faculty/Student/etc. operator merely by virtue
 * of being Super Admin.
 */
const EVENTS_READ: PermissionKey[] = ["events.read"];


const ENTERPRISE_PROCUREMENT_ADMIN: PermissionKey[] = [
  "procurement.read","procurement.manage","procurement.submit","procurement.approve","procurement.issue","procurement.receive",
];
const ENTERPRISE_INVENTORY_ADMIN: PermissionKey[] = ["inventory.read","inventory.manage","inventory.move"];
const ENTERPRISE_SCHOLARSHIP_ADMIN: PermissionKey[] = ["scholarships.read","scholarships.manage","scholarships.review","scholarships.award"];
const ENTERPRISE_CAMPUS_ADMIN: PermissionKey[] = [
  "hostel.read","hostel.manage","hostel.allocate","transport.read","transport.manage","transport.assign",
  "visitors.read","visitors.manage","facilities.read","facilities.manage","facilities.close",
];

const ENTERPRISE_FINANCE_ADMIN: PermissionKey[] = [
 "accounting.read","accounting.cost-centres.read","accounting.cost-centres.manage","accounting.bank.read","accounting.bank.manage","accounting.reconcile",
 "accounting.payables.read","accounting.payables.manage","accounting.receivables.read","accounting.receivables.manage","accounting.assets.read","accounting.assets.manage",
];
const ENTERPRISE_PROCUREMENT_ADVANCED: PermissionKey[] = [
 "procurement.rfq.manage","procurement.committee.manage","procurement.invoice.manage","procurement.vendor.verify","procurement.vendor.review",
 "inventory.transfers.manage","inventory.batches.manage","inventory.stocktake.manage","scholarships.disburse",
];
const ENTERPRISE_STUDENT_SERVICES: PermissionKey[] = [
 "student-grievances.read","student-grievances.manage","student-welfare.read","student-welfare.manage","mentorship.manage","feedback.read","ptm.manage",
];
const ENTERPRISE_HOSTEL_SERVICES: PermissionKey[] = [
 "hostel.applications.read","hostel.applications.manage","hostel.mess.manage","hostel.complaints.manage","hostel.movement.approve",
];
const ENTERPRISE_TRANSPORT_SERVICES: PermissionKey[] = [
 "transport.staff.manage","transport.tracking.read","transport.maintenance.manage",
];
const ENTERPRISE_FACILITY_SERVICES: PermissionKey[] = [
 "security.incidents.read","security.incidents.manage","facilities.bookings.read","facilities.bookings.manage","facilities.maintenance.manage",
];
const ENTERPRISE_GOVERNANCE_ADMIN: PermissionKey[] = [
 "integrations.sso.manage","integrations.mappings.manage","integrations.webhooks.manage","analytics.manage","ai.assistants.manage","documents.extract",
 "workflow.definitions.manage","workflow.tasks.read","workflow.tasks.act","workflow.sla.manage","data.migration.manage","data.warehouse.manage",
 "tenants.branding.manage","tenants.analytics.read","backup.read","backup.manage","security.access-review.manage",
];
const ENTERPRISE_GOVERNANCE_READ: PermissionKey[] = [
 "analytics.read","intelligence.read","student-grievances.read","student-welfare.read","feedback.read",
 "facilities.bookings.read","security.incidents.read","hostel.applications.read","transport.tracking.read",
];

const ENTERPRISE_STUDENT_SELF_SERVICE_V2: PermissionKey[] = [
 "student-grievances.submit","feedback.submit","hostel.application.submit","hostel.movement.request",
];

const ENTERPRISE_RESEARCH_ADMIN: PermissionKey[] = ["research.read","research.manage"];
const ENTERPRISE_INTERNSHIP_ADMIN: PermissionKey[] = ["internships.read","internships.manage"];
const ENTERPRISE_ALUMNI_ADMIN: PermissionKey[] = ["alumni.read","alumni.manage"];
const ENTERPRISE_INTEGRATION_ADMIN: PermissionKey[] = ["integrations.read","integrations.manage","integrations.replay","api-keys.manage"];
const ENTERPRISE_STUDENT_SELF_SERVICE: PermissionKey[] = ["scholarships.read","scholarships.apply","hostel.read","transport.read","internships.read","internships.apply"];
const ENTERPRISE_FACULTY_RESEARCH: PermissionKey[] = ["research.read","research.manage","internships.read"];

export const ROLE_PERMISSIONS: Record<
  SystemRoleName,
  PermissionKey[]
> = {
  SUPER_ADMIN: [
    "users.read",
    "users.create",
    "users.update",
    "users.delete",

    "institutions.manage",
    "plans.manage",

    "site.manage",

    "reports.read",
    "audit.read",
  ],

    INSTITUTION_ADMIN: [
    ...ENTERPRISE_PROCUREMENT_ADMIN,
    ...ENTERPRISE_INVENTORY_ADMIN,
    ...ENTERPRISE_SCHOLARSHIP_ADMIN,
    ...ENTERPRISE_CAMPUS_ADMIN,
    ...ENTERPRISE_FINANCE_ADMIN,
    ...ENTERPRISE_PROCUREMENT_ADVANCED,
    ...ENTERPRISE_STUDENT_SERVICES,
    ...ENTERPRISE_HOSTEL_SERVICES,
    ...ENTERPRISE_TRANSPORT_SERVICES,
    ...ENTERPRISE_FACILITY_SERVICES,
    ...ENTERPRISE_GOVERNANCE_ADMIN,
    ...ENTERPRISE_RESEARCH_ADMIN,
    ...ENTERPRISE_INTERNSHIP_ADMIN,
    ...ENTERPRISE_ALUMNI_ADMIN,
    ...ENTERPRISE_INTEGRATION_ADMIN,
    "placements.read",
    ...EVENTS_READ,
    "events.manage",
    "fees.structure.read",
    "fees.structure.manage",
    /*
     * Institution-wide administrative role.
     *
     * Institution Admin manages the institution's people,
     * academic structure, institutional configuration and
     * examination operations.
     *
     * Platform-only permissions remain excluded.
     */

    "users.read",
    "users.create",
    "users.update",
    "users.delete",

    "students.read",
    "students.create",
    "students.update",
    "people.import",
    "imports.manage",

    ...ACADEMIC_READ,

    "departments.create",
    "departments.update",
    "departments.delete",

    "programs.create",
    "programs.update",
    "programs.delete",

    "batches.create",
    "batches.update",
    "batches.delete",

    "academic-years.create",
    "academic-years.update",

    "semesters.create",
    "semesters.update",
    "semesters.delete",

    "sections.create",
    "sections.update",
    "sections.delete",

    "courses.create",
    "courses.update",
    "courses.delete",

    "course-offerings.create",
    "course-offerings.update",
    "course-offerings.delete",

    "notices.read",
    "notices.manage",

    "notifications.read",
    "notifications.manage",

    "documents.read",
    "documents.manage",

    "calendar.read",
    "calendar.manage",

    "parent-links.read",
    "parent-links.manage",

    /*
     * Examination oversight (read-only).
     *
     * Institution Admin needs to *see* the examination lifecycle
     * for institutional governance, which is what backs the
     * "Examinations" navigation entry and the read endpoints
     * (GET /examinations/sessions, /rooms, /schedules/:id,
     * /sessions/:id/hall-ticket, /students/:studentId).
     *
     * Deliberately NOT granted — these are specialist operations
     * owned by the EXAMINATION role (and approval by DIRECTOR):
     *
     *   exams.manage    create/patch sessions, rooms, schedules,
     *                   seating, invigilator and hall-ticket
     *                   allocation
     *   exams.approve   session status, marks approval, schedule
     *                   lock and result publication
     *   exams.invigilate  invigilation duty / incident reporting
     *   exams.revaluate  revaluation requests and decisions
     *   marks.enter     entering student marks
     *   results.read    result processing
     *
     * Granting these would let an institution administrator
     * authorise and publish the same results they oversee, so the
     * backend keeps the real security boundary here. The frontend
     * /examinations workspace renders read-only for this role.
     */
    "operations.read",
    "operations.manage",
    "maintenance.raise",

    "campuses.read",
    "campuses.create",
    "campuses.update",
    "campuses.delete",
    "lms.read",
    "hr.payroll.self.read",
    "hr.expenses.self",
    "hr.advances.self",
    "hr.expenses.read",
    "hr.expenses.approve",
    "hr.expenses.pay",
    "hr.advances.read",
    "hr.advances.approve",
    "hr.advances.disburse",
    "hr.advances.repay",
    "hr.training.read",
    "hr.training.manage",
    "hr.appraisal.read",
    "hr.appraisal.manage",
    "hr.appraisal.review",
    "hr.workload.read",
    "hr.workload.manage",
    "hr.workload.approve",
    "hr.benefits.read",
    "hr.benefits.manage",
    "hr.training.self",
    "hr.appraisal.self",
    "hr.appraisal.acknowledge",
    "hr.workload.self",
    "hr.benefits.self",
    "hr.exit.self",
    "hr.exit.read",
    "hr.exit.manage",
    "hr.exit.settle",
    "hr.exit.pay",
    "accreditation.read",
    "accreditation.manage",
    "accreditation.evidence.read",
    "accreditation.evidence.manage",
    "accreditation.review",
    "accreditation.atr.manage",
    "accreditation.reports.manage",
    "regulatory.read",
    "regulatory.manage",
    "regulatory.validate",
    "regulatory.submit",
    "compliance.read",
    "compliance.manage",
    "compliance.review",
    "compliance.approve",
    "compliance.submit",
    "communication.read",
    "communication.send",
    "accounting.read",
    "accounting.accounts.manage",
    "accounting.journals.manage",
    "accounting.journals.submit",
    "accounting.journals.approve",
    "accounting.journals.post",
    "accounting.journals.reverse",
    "budgets.read",
    "budgets.manage",
    "budgets.submit",
    "budgets.approve",
    "budgets.activate",
  ],

  CHAIRMAN: [
    ...ENTERPRISE_FINANCE_ADMIN,
    ...ENTERPRISE_PROCUREMENT_ADVANCED,
    ...ENTERPRISE_GOVERNANCE_READ,
    ...ENTERPRISE_PROCUREMENT_ADMIN,
    ...ENTERPRISE_INVENTORY_ADMIN,
    ...ENTERPRISE_SCHOLARSHIP_ADMIN,
    ...ENTERPRISE_CAMPUS_ADMIN,
    ...ENTERPRISE_RESEARCH_ADMIN,
    ...ENTERPRISE_INTERNSHIP_ADMIN,
    ...ENTERPRISE_ALUMNI_ADMIN,
    ...ENTERPRISE_INTEGRATION_ADMIN,
    "site.approve",
    "placements.read",
    ...EVENTS_READ,
    "fees.collection.read",
    "fees.reports.read",
    "fees.reports.export",
    "fees.structure.read",
    "fees.structure.manage",
    "fees.structure.approve",
    "fees.structure.publish",
    "notices.manage",
    "events.manage",
    "obe.read", "obe.reports.read",
    ...LEADERSHIP_READ,

    // Leadership may approve examination decisions institution-wide without
    // gaining Examination Cell scheduling/marks-entry management privileges.
    "exams.approve",
    "exams.revaluate",

    "audit.read",
    "lms.read",
    "hr.payroll.self.read",
    "hr.expenses.self",
    "hr.advances.self",
    "hr.expenses.read",
    "hr.expenses.approve",
    "hr.advances.read",
    "hr.advances.approve",
    "hr.training.read",
    "hr.appraisal.read",
    "hr.appraisal.review",
    "hr.workload.read",
    "hr.workload.approve",
    "hr.benefits.read",
    "hr.exit.read",
    "hr.exit.manage",
    "hr.exit.settle",
    "accreditation.read",
    "accreditation.evidence.read",
    "accreditation.reports.manage",
    "regulatory.read",
    "compliance.read",
    "communication.read",
    "accounting.read",
    "budgets.read",
  ],

  MANAGEMENT: [
    ...ENTERPRISE_FINANCE_ADMIN,
    ...ENTERPRISE_PROCUREMENT_ADVANCED,
    ...ENTERPRISE_STUDENT_SERVICES,
    ...ENTERPRISE_GOVERNANCE_READ,
    ...ENTERPRISE_PROCUREMENT_ADMIN,
    ...ENTERPRISE_INVENTORY_ADMIN,
    ...ENTERPRISE_SCHOLARSHIP_ADMIN,
    ...ENTERPRISE_CAMPUS_ADMIN,
    ...ENTERPRISE_RESEARCH_ADMIN,
    ...ENTERPRISE_INTERNSHIP_ADMIN,
    ...ENTERPRISE_ALUMNI_ADMIN,
    "site.approve",
    "placements.read",
    ...EVENTS_READ,
    "fees.collection.read",
    "fees.reports.read",
    "fees.reports.export",
    "fees.structure.read",
    "fees.structure.manage",
    "fees.structure.approve",
    "obe.read", "obe.reports.read",
    ...LEADERSHIP_READ,

    "audit.read",
    "lms.read",
    "hr.payroll.self.read",
    "hr.expenses.self",
    "hr.advances.self",
    "hr.expenses.read",
    "hr.expenses.approve",
    "hr.advances.read",
    "hr.advances.approve",
    "hr.training.read",
    "hr.appraisal.read",
    "hr.appraisal.review",
    "hr.workload.read",
    "hr.workload.approve",
    "hr.benefits.read",
    "hr.exit.read",
    "hr.exit.manage",
    "hr.exit.settle",
    "accreditation.read",
    "accreditation.evidence.read",
    "accreditation.reports.manage",
    "regulatory.read",
    "compliance.read",
    "communication.read",
    "accounting.read",
    "accounting.journals.approve",
    "budgets.read",
    "budgets.approve",
    "budgets.activate",
  ],

  DIRECTOR: [
    ...ENTERPRISE_FINANCE_ADMIN,
    ...ENTERPRISE_PROCUREMENT_ADVANCED,
    ...ENTERPRISE_STUDENT_SERVICES,
    ...ENTERPRISE_GOVERNANCE_READ,
    ...ENTERPRISE_PROCUREMENT_ADMIN,
    ...ENTERPRISE_INVENTORY_ADMIN,
    ...ENTERPRISE_SCHOLARSHIP_ADMIN,
    ...ENTERPRISE_CAMPUS_ADMIN,
    ...ENTERPRISE_RESEARCH_ADMIN,
    ...ENTERPRISE_INTERNSHIP_ADMIN,
    ...ENTERPRISE_ALUMNI_ADMIN,
    "site.approve",
    "placements.read",
    ...EVENTS_READ,
    "events.manage",
    "fees.collection.read",
    "fees.reports.read",
    "fees.reports.export",
    "obe.read", "obe.programme-outcomes.manage", "obe.reports.read", "obe.attainment.approve",
    ...LEADERSHIP_READ,

    "registration.approve",
    "enrollment.read",
    "enrollment.approve",
    "promotions.approve",
    "certificates.issue",

    "exams.approve",
    "exams.revaluate",

    "attendance.approve",
    "attendance.lock",

    "fees.approve",
    "fees.structure.read",
    "fees.structure.approve",
    "notices.manage",
    "library.fines.waive.approve",

    "audit.read",
    "lms.read",
    "registration.withdrawal.approve",
    "registration.withdrawal.override",
    "hr.payroll.self.read",
    "hr.expenses.self",
    "hr.advances.self",
    "hr.expenses.read",
    "hr.expenses.approve",
    "hr.advances.read",
    "hr.advances.approve",
    "hr.training.read",
    "hr.appraisal.read",
    "hr.appraisal.review",
    "hr.workload.read",
    "hr.workload.approve",
    "hr.benefits.read",
    "hr.exit.read",
    "hr.exit.manage",
    "hr.exit.settle",
    "accreditation.read",
    "accreditation.manage",
    "accreditation.evidence.read",
    "accreditation.evidence.manage",
    "accreditation.review",
    "accreditation.atr.manage",
    "accreditation.reports.manage",
    "regulatory.read",
    "regulatory.manage",
    "regulatory.validate",
    "regulatory.submit",
    "compliance.read",
    "compliance.manage",
    "compliance.review",
    "compliance.approve",
    "compliance.submit",
    "communication.read",
    "communication.send",
    "accounting.read",
    "accounting.journals.approve",
    "accounting.journals.reverse",
    "budgets.read",
    "budgets.approve",
    "budgets.activate",
  ],

  DEAN: [
    ...ENTERPRISE_GOVERNANCE_READ,
    "placements.read",
    ...EVENTS_READ,
    "fees.collection.read",
    "fees.reports.read",
    "fees.read",
    "obe.read", "obe.reports.read", "obe.attainment.approve",
    "students.read",
    "attendance.read",
    "assignments.read",
    "assignments.review",
    "marks.read",
    "reports.read",
    "intelligence.read",

    ...ACADEMIC_READ,

    "timetable.read",

    "notices.read",
    "notices.manage",

    "exams.read",
    "results.read",

    "parent-portal.read",

    "notifications.read",
    "documents.read",

    "leave.read",

    "calendar.read",

    "registration.read",
    "registration.approve",
    "enrollment.read",
    "enrollment.approve",

    "promotions.read",
    "promotions.approve",

    "certificates.read",

    "attendance.approve",
    "attendance.lock",

    "operations.read",
    "lms.read",
    "registration.withdrawal.approve",
    "hr.payroll.self.read",
    "hr.expenses.self",
    "hr.advances.self",
    "hr.training.read",
    "hr.appraisal.read",
    "hr.appraisal.review",
    "hr.workload.read",
    "hr.workload.approve",
    "hr.exit.self",
    "hr.exit.read",
    "hr.exit.manage",
    "accreditation.read",
    "accreditation.evidence.read",
    "accreditation.evidence.manage",
    "accreditation.review",
    "accreditation.atr.manage",
    "regulatory.read",
    "regulatory.manage",
    "regulatory.validate",
    "compliance.read",
    "compliance.review",
    "compliance.submit",
    "communication.read",
    "accounting.read",
    "budgets.read",
  ],


  REGISTRAR: [
    ...ENTERPRISE_GOVERNANCE_READ,
    "student-grievances.manage",
    "student-welfare.manage",
    "ptm.manage",
    "placements.read",
    ...EVENTS_READ,
    "events.manage",
    "obe.read", "obe.programme-outcomes.manage", "obe.reports.read",
    "students.read",
    "students.update",

    "users.read",

    ...ACADEMIC_READ,

    "departments.create",
    "departments.update",

    "programs.create",
    "programs.update",

    "academic-years.create",
    "academic-years.update",

    "semesters.create",
    "semesters.update",

    "sections.create",
    "sections.update",

    "courses.create",
    "courses.update",

    "course-offerings.create",
    "course-offerings.update",

    "registration.read",
    "registration.approve",
    "enrollment.read",
    "enrollment.approve",

    "promotions.read",
    "promotions.manage",
    "promotions.approve",

    "certificates.read",
    "certificates.issue",

    "results.read",

    "exams.read",

    "reports.read",

    "notifications.read",
    "notifications.manage",

    "documents.read",
    "documents.manage",

    "calendar.read",
    "calendar.manage",

    "audit.read",
    "lms.read",
    "registration.withdrawal.approve",
    "registration.withdrawal.override",
    "hr.payroll.self.read",
    "hr.expenses.self",
    "hr.advances.self",
    "hr.training.read",
    "hr.appraisal.read",
    "hr.workload.read",
    "hr.exit.self",
    "hr.exit.read",
    "hr.exit.manage",
    "accreditation.read",
    "accreditation.evidence.read",
    "accreditation.evidence.manage",
    "accreditation.review",
    "accreditation.atr.manage",
    "regulatory.read",
    "regulatory.manage",
    "regulatory.validate",
    "regulatory.submit",
    "compliance.read",
    "compliance.manage",
    "compliance.review",
    "compliance.submit",
    "communication.read",
    "communication.send",
    "accounting.read",
    "budgets.read",
  ],

  HOD: [
    ...ENTERPRISE_GOVERNANCE_READ,
    "mentorship.manage",
    "placements.read",
    ...EVENTS_READ,
    "fees.collection.read",
    "fees.reports.read",
    "fees.read",
    "obe.read", "obe.attainment.calculate", "obe.indirect.manage", "obe.attainment.approve", "obe.reports.read",
    "students.read",
    "people.import",

    "attendance.read",
    "attendance.approve",
    "attendance.lock",

    "assignments.read",
    "assignments.review",

    "marks.read",

    "reports.read",
    "intelligence.read",

    "departments.read",
    "programs.read",
    "academic-years.read",
    "semesters.read",
    "sections.read",
    "sections.update",
    "courses.read",
    "course-offerings.read",
    "course-offerings.update",

    "timetable.read",
    "timetable.manage",

    "notices.read",
    "notices.manage",

    "exams.read",
    "results.read",

    "notifications.read",
    "notifications.manage",

    "documents.read",

    "leave.read",

    "library.read",
    "library.borrow",

    "calendar.read",

    "registration.read",
    "registration.approve",
    "enrollment.read",
    "enrollment.approve",

    "promotions.read",
    "promotions.manage",

    "lms.read",
    "lms.manage",
    "lms.grade",

    "operations.read",
    "maintenance.raise",
    "registration.withdrawal.approve",
    "hr.payroll.self.read",
    "hr.expenses.self",
    "hr.advances.self",
    "hr.training.read",
    "hr.appraisal.read",
    "hr.appraisal.review",
    "hr.workload.read",
    "hr.workload.manage",
    "hr.workload.approve",
    "hr.exit.self",
    "hr.exit.read",
    "accreditation.read",
    "accreditation.evidence.read",
    "accreditation.evidence.manage",
    "accreditation.review",
    "accreditation.atr.manage",
    "regulatory.read",
    "compliance.read",
    "compliance.review",
    "compliance.submit",
  ],

  FACULTY: [
    ...ENTERPRISE_FACULTY_RESEARCH,
    "placements.read",
    ...EVENTS_READ,
    "obe.read", "obe.mapping.manage", "obe.mapping.submit", "obe.assessment.manage", "obe.attainment.calculate", "obe.indirect.manage", "obe.reports.read",
    "students.read",

    "attendance.read",
    "attendance.mark",
    "attendance.correct",

    "assignments.read",
    "assignments.create",
    "assignments.update",
    "assignments.review",

    "marks.read",
    "marks.enter",

    "courses.read",
    "course-offerings.read",
    "sections.read",
    "programs.read",
    "academic-years.read",
    "semesters.read",

    "timetable.read",

    "exams.read",
    "exams.invigilate",

    "results.read",

    "notifications.read",
    "documents.read",

    "leave.apply",

    "library.read",
    "library.borrow",

    "calendar.read",

    "lms.read",
    "lms.manage",
    "lms.grade",

    "maintenance.raise",
    "hr.payroll.self.read",
    "hr.expenses.self",
    "hr.advances.self",
    "hr.training.self",
    "hr.appraisal.self",
    "hr.appraisal.submit",
    "hr.appraisal.acknowledge",
    "hr.workload.self",
    "hr.benefits.self",
    "hr.exit.self",
  ],

  ACCOUNTS: [
    "hr.payroll.accounting.post",
    ...ENTERPRISE_FINANCE_ADMIN,
    ...ENTERPRISE_PROCUREMENT_ADVANCED,
    ...ENTERPRISE_PROCUREMENT_ADMIN,
    ...ENTERPRISE_INVENTORY_ADMIN,
    ...ENTERPRISE_SCHOLARSHIP_ADMIN,
    ...EVENTS_READ,
    "students.read",
    "programs.read",
    "academic-years.read",
    "semesters.read",
    "fees.collection.read",
    "fees.structure.read",
    "fees.structure.manage",
    "fees.assign",
    "fees.invoice.read",
    "fees.invoice.manage",
    "fees.payment.read",
    "fees.payment.record",
    "fees.receipt.read",
    "fees.receipt.generate",
    "fees.concession.read",
    "fees.concession.manage",
    "fees.concession.approve",
    "fees.refund.read",
    "fees.refund.request",
    "fees.refund.approve",
    "fees.refund.process",
    "fees.reports.read",
    "fees.reports.export",

    "fees.read",
    "fees.manage",
    "fees.pay",
    "fees.refund",
    "fees.approve",
    "fees.reconcile",

    "reports.read",

    "users.read",

    "notifications.read",

    "documents.read",

    "calendar.read",

    "operations.read",
    "hr.payroll.self.read",
    "hr.expenses.self",
    "hr.advances.self",
    "hr.expenses.read",
    "hr.expenses.approve",
    "hr.expenses.pay",
    "hr.advances.read",
    "hr.advances.approve",
    "hr.advances.disburse",
    "hr.advances.repay",
    "hr.benefits.read",
    "hr.exit.read",
    "hr.exit.settle",
    "hr.exit.pay",
    "compliance.read",
    "accounting.read",
    "accounting.accounts.manage",
    "accounting.journals.manage",
    "accounting.journals.submit",
    "accounting.journals.post",
    "accounting.journals.reverse",
    "budgets.read",
    "budgets.manage",
    "budgets.submit",
  ],

  HR: [
    ...EVENTS_READ,
    "users.read",
    "users.create",
    "users.update",
    "departments.read",

    "hr.read",
    "hr.manage",
    "hr.recruitment.read",
    "hr.recruitment.manage",
    "hr.documents.read",
    "hr.documents.manage",
    "hr.onboarding.read",
    "hr.onboarding.manage",
    "hr.attendance.read",
    "hr.attendance.manage",
    "hr.shifts.manage",
    "hr.overtime.read",
    "hr.overtime.approve",
    "hr.payroll.read",
    "hr.payroll.manage",
    "hr.payroll.verify",
    "hr.payroll.approve",
    "hr.payroll.pay",

    "leave.read",
    "leave.approve",
    "leave.manage",

    "reports.read",

    "notifications.read",
    "notifications.manage",

    "documents.read",
    "documents.manage",

    "audit.read",
    "hr.payroll.self.read",
    "hr.expenses.self",
    "hr.advances.self",
    "hr.expenses.read",
    "hr.expenses.approve",
    "hr.expenses.pay",
    "hr.advances.read",
    "hr.advances.approve",
    "hr.advances.disburse",
    "hr.advances.repay",
    "hr.training.read",
    "hr.training.manage",
    "hr.appraisal.read",
    "hr.appraisal.manage",
    "hr.appraisal.review",
    "hr.workload.read",
    "hr.workload.manage",
    "hr.workload.approve",
    "hr.benefits.read",
    "hr.benefits.manage",
    "hr.exit.self",
    "hr.exit.read",
    "hr.exit.manage",
    "hr.exit.settle",
    "hr.exit.pay",
    "compliance.read",
    "compliance.manage",
    "compliance.review",
    "compliance.submit",
    "communication.read",
    "communication.send",
  ],

  ADMISSIONS: [
    ...EVENTS_READ,
    "admissions.read",
    "admissions.manage",

    "students.read",

    "documents.read",
    "documents.manage",

    "notifications.read",
    "notifications.manage",

    "reports.read",

    "calendar.read",
    "hr.payroll.self.read",
    "hr.expenses.self",
    "hr.advances.self",
    "hr.training.self",
    "hr.appraisal.self",
    "hr.appraisal.submit",
    "hr.appraisal.acknowledge",
    "hr.workload.self",
    "hr.benefits.self",
    "hr.exit.self",
  ],

  EXAMINATION: [
    ...EVENTS_READ,
    "obe.read", "obe.assessment.manage", "obe.reports.read",

    // Examination workspace needs read access to the people and
    // academic context it operates on (students, faculty/invigilators,
    // programmes, semesters, sections and course offerings).
    "users.read",
    "students.read",
    ...ACADEMIC_READ,
    // Campus is a read-only examination scope selector; it does not grant campus management authority.
    "campuses.read",
    "timetable.read",
    "attendance.read",
    "registration.read",
    "calendar.read",

    "exams.read",
    "exams.manage",
    "exams.approve",
    "exams.invigilate",
    "exams.revaluate",

    /*
     * Exam-paper mark entry.
     *
     * `PUT /examinations/schedules/:id/marks` is gated by
     * `marks.enter`, which is the only gate on that route (the
     * service records enteredById and enforces workflow state:
     * APPROVED/PUBLISHED marks are immutable, 409).
     *
     * Without this permission the Examination Cell could open the
     * marks sheet but every save returned 403, so the
     * marks -> approval -> publication lifecycle could never
     * complete. Entering exam-paper marks is examination-cell
     * work, which is why it is granted here and not to
     * INSTITUTION_ADMIN.
     */
    "marks.read",
    "marks.enter",

    "results.read",

    "reports.read",

    "notifications.read",
    "notifications.manage",

    "documents.read",

    "audit.read",
    "lms.read",
    "hr.payroll.self.read",
    "hr.expenses.self",
    "hr.advances.self",
    "hr.training.self",
    "hr.appraisal.self",
    "hr.appraisal.submit",
    "hr.appraisal.acknowledge",
    "hr.workload.self",
    "hr.benefits.self",
    "hr.exit.self",
  ],

  LIBRARIAN: [
    ...EVENTS_READ,
    // Borrower details are resolved through institution-scoped library workflows.
    // Do not silently grant the user directory, student directory, or full academic catalog.
    "registration.read",
    "calendar.read",
    "operations.read",

    "library.read",
    "library.borrow",
    "library.manage",
    "library.fines.waive.request",

    "notifications.read",

    "reports.read",

    "documents.read",

    "maintenance.raise",
    "hr.payroll.self.read",
    "hr.expenses.self",
    "hr.advances.self",
    "hr.training.self",
    "hr.appraisal.self",
    "hr.appraisal.submit",
    "hr.appraisal.acknowledge",
    "hr.workload.self",
    "hr.benefits.self",
    "hr.exit.self",
  ],

  PLACEMENT: [
    ...ENTERPRISE_INTERNSHIP_ADMIN,
    ...ENTERPRISE_ALUMNI_ADMIN,
    ...EVENTS_READ,
    "students.read",
    "placements.read",
    "placements.manage",

    "reports.read",

    "notifications.read",
    "notifications.manage",

    "documents.read",
    "documents.manage",

    "calendar.read",
    "hr.payroll.self.read",
    "hr.expenses.self",
    "hr.advances.self",
    "hr.training.self",
    "hr.appraisal.self",
    "hr.appraisal.submit",
    "hr.appraisal.acknowledge",
    "hr.workload.self",
    "hr.benefits.self",
    "hr.exit.self",
  ],

  IT: [
    ...ENTERPRISE_GOVERNANCE_ADMIN,
    ...ENTERPRISE_INTEGRATION_ADMIN,
    ...EVENTS_READ,
    "users.read",
    "users.update",

    "reports.read",
    "audit.read",

    "operations.read",
    "operations.manage",

    "notifications.read",
    "notifications.manage",

    "documents.read",
    "hr.payroll.self.read",
    "hr.expenses.self",
    "hr.advances.self",
    "hr.training.self",
    "hr.appraisal.self",
    "hr.appraisal.submit",
    "hr.appraisal.acknowledge",
    "hr.workload.self",
    "hr.benefits.self",
    "hr.exit.self",
    "compliance.read",
    "compliance.review",
    "communication.read",
    "communication.send",
  ],

  CMS: [
    "site.manage",
  ],

  STUDENT: [
    ...ENTERPRISE_STUDENT_SELF_SERVICE_V2,
    ...ENTERPRISE_STUDENT_SELF_SERVICE,
    ...EVENTS_READ,
    "placements.read",
    "placements.apply",
    "obe.read",
    "attendance.read",

    "assignments.read",
    "assignments.submit",

    "marks.read",

    "courses.read",
    "course-offerings.read",
    "sections.read",
    "programs.read",
    "academic-years.read",
    "semesters.read",

    "timetable.read",

    "exams.read",
    "results.read",

    "fees.read",

    "notifications.read",

    "documents.read",

    "leave.apply",

    "library.read",
    "library.borrow",

    "calendar.read",

    "registration.submit",
    "registration.withdrawal.request",
    "enrollment.submit",
    "enrollment.read",

    "certificates.request",

    "attendance.correct",

    "lms.read",
    "lms.attempt",

    "maintenance.raise",
  ],

  PARENT: [
    "feedback.submit",
    "placements.read",
    ...EVENTS_READ,
    "attendance.read",

    "assignments.read",

    "marks.read",

    "courses.read",
    "course-offerings.read",
    "sections.read",
    "programs.read",
    "academic-years.read",
    "semesters.read",

    "timetable.read",

    "fees.read",

    "results.read",

    "parent-portal.read",

    "notifications.read",

    "documents.read",

    "calendar.read",

    "lms.read",
  ],

  CLUB_PRESIDENT: [
    ...EVENTS_READ,
    "club.read",
    "club.manage",
    "calendar.read",
  ],
};

export const ROLE_RANK: Record<
  SystemRoleName,
  number
> = {
  SUPER_ADMIN: 100,

  INSTITUTION_ADMIN: 90,

  CHAIRMAN: 80,

  MANAGEMENT: 80,

  DIRECTOR: 75,

  DEAN: 65,

  REGISTRAR: 65,

  HOD: 55,

  ACCOUNTS: 45,
  HR: 45,
  ADMISSIONS: 45,
  EXAMINATION: 45,
  LIBRARIAN: 45,
  PLACEMENT: 45,
  IT: 45,

  FACULTY: 40,

  CMS: 20,

  CLUB_PRESIDENT: 20,

  STUDENT: 10,
  PARENT: 10,

};

export function highestRoleRank(
  roles: readonly string[]
): number {
  return roles.reduce(
    (highest, role) => {
      const normalized =
        normalizeRoleName(
          role
        );

      if (!normalized) {
        return highest;
      }

      return Math.max(
        highest,
        ROLE_RANK[
          normalized
        ] ?? 0
      );
    },
    0
  );
}

export function outranks(
  approverRoles: readonly string[],
  applicantRoles: readonly string[]
): boolean {
  return (
    highestRoleRank(
      approverRoles
    ) >
    highestRoleRank(
      applicantRoles
    )
  );
}

export function getRolePermissions(
  roleName: string
): PermissionKey[] {
  const normalized =
    normalizeRoleName(
      roleName
    );

  if (!normalized) {
    return [];
  }

  const basePermissions = ROLE_PERMISSIONS[normalized] ?? [];
  // Notices are a scoped communication capability for every non-student role.
  // Services must still constrain create/update operations to the actor's scope.
  if (normalized === "STUDENT") return [...basePermissions, "notices.read", "notifications.read"];
  if (normalized === "CMS") return [...basePermissions];
  return [...new Set<PermissionKey>([...basePermissions, "notices.read", "notices.manage", "notifications.read"])];
}

export function getEffectivePermissions(
  roles: readonly string[]
): PermissionKey[] {
  const permissions =
    new Set<PermissionKey>();

  for (
    const role of roles
  ) {
    for (
      const permission of
        getRolePermissions(
          role
        )
    ) {
      permissions.add(
        permission
      );
    }
  }

  return [
    ...permissions,
  ];
}

export function hasRole(
  roles: readonly string[],
  role: SystemRoleName
): boolean {
  return roles.some(
    (candidate) =>
      normalizeRoleName(
        candidate
      ) === role
  );
}

export function hasPermission(
  roles: readonly string[],
  permission: PermissionKey
): boolean {
  return getEffectivePermissions(
    roles
  ).includes(
    permission
  );
}

/**
 * Platform-only permissions.
 *
 * These must never be inherited by institution roles.
 */
export const PLATFORM_PERMISSIONS: PermissionKey[] = [
  "institutions.manage",
  "plans.manage",
];

export function isPlatformPermission(
  permission: PermissionKey
): boolean {
  return PLATFORM_PERMISSIONS.includes(
    permission
  );
}

/**
 * Institution permissions that must never be granted merely because
 * somebody has the Super Admin role.
 *
 * This is intentionally separate from platform permissions.
 */
export const INSTITUTION_OPERATION_PERMISSIONS: PermissionKey[] = [
  "students.create",
  "students.update",

  "fees.manage",
  "fees.pay",
  "fees.refund",
  "fees.approve",
  "fees.reconcile",

  "hr.manage",

  "leave.approve",
  "leave.manage",

  "admissions.manage",

  "exams.manage",
  "exams.approve",
  "exams.invigilate",
  "exams.revaluate",

  "library.manage",

  "registration.approve",

  "promotions.approve",

  "certificates.issue",

  "operations.manage",
];

/**
 * Returns only canonical roles.
 */
export function getCanonicalRoles(
  roles: readonly string[]
): SystemRoleName[] {
  return getCanonicalRoleNames(
    roles
  );
}
