import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../utils/asyncHandler";
import { authenticate } from "../middleware/authenticate";
import { authorize } from "../middleware/authorize";
import { requireFeature } from "../middleware/requireFeature";
import { requireAuthenticatedUser, requireInstitution } from "../utils/requireInstitution";
import * as placement from "../services/placement.service";

const router = Router();
router.use(authenticate, requireFeature("placements"));

const idParams = z.object({ id: z.string().uuid() });
const positiveQueryInt = (value: unknown, fallback: number, maximum: number): number => {
  if (typeof value !== "string" || !value.trim()) return fallback;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 1 ? Math.min(parsed, maximum) : fallback;
};
const opportunityCreate = z.object({
  title: z.string().trim().min(2).max(200),
  organization: z.string().trim().min(2).max(200),
  description: z.string().max(5000).optional(),
  deadline: z.string().datetime().nullable().optional(),
  targetRoleId: z.string().uuid().nullable().optional(),
});
const opportunityUpdate = opportunityCreate.partial().extend({ isActive: z.boolean().optional() });
const transitionBody = z.object({ status: z.string().trim().min(3).max(32) });
const bulkApplicationTransitionBody = z.object({
  ids: z.array(z.string().uuid()).min(1).max(100),
  status: z.string().trim().min(3).max(32),
});
const applicationWithdrawalBody = z.object({
  reason: z.string().trim().min(5).max(1000),
});
const companyCreate = z.object({ name: z.string().trim().min(2).max(200), logoUrl: z.string().url().optional(), industry: z.string().max(120).optional(), companyType: z.string().max(120).optional(), website: z.string().url().optional(), description: z.string().max(5000).optional(), headquarters: z.string().max(200).optional() });
const seasonDates = {
  startsAt: z.string().datetime().nullable().optional(),
  endsAt: z.string().datetime().nullable().optional(),
  registrationOpensAt: z.string().datetime().nullable().optional(),
  registrationDeadline: z.string().datetime().nullable().optional(),
  applicationDeadline: z.string().datetime().nullable().optional(),
};
const seasonCreate = z.object({
  name: z.string().trim().min(2).max(160),
  code: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{1,39}$/),
  academicYearId: z.string().uuid().optional(),
  batchIds: z.array(z.string().uuid()).min(1).max(100),
  tpoUserId: z.string().uuid().nullable().optional(),
  policy: z.record(z.string(), z.unknown()).optional(),
  ...seasonDates,
});
const seasonUpdate = z.object({
  name: z.string().trim().min(2).max(160).optional(),
  code: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{1,39}$/).optional(),
  academicYearId: z.string().uuid().nullable().optional(),
  batchIds: z.array(z.string().uuid()).min(1).max(100).optional(),
  tpoUserId: z.string().uuid().nullable().optional(),
  ...seasonDates,
});
const seasonCoordinatorCreate = z.object({
  userId: z.string().uuid(),
  role: z.enum(["DEPARTMENT_COORDINATOR", "CAMPUS_COORDINATOR"]),
  campusId: z.string().uuid().optional(),
  departmentId: z.string().uuid().optional(),
});
const seasonPolicyCreate = z.object({
  policy: z.record(z.string(), z.unknown()),
  changeReason: z.string().trim().min(8).max(2000),
  effectiveAt: z.string().datetime().optional(),
});
const seasonStudentRegistration = z.object({
  consentAccepted: z.literal(true),
  undertakingAccepted: z.boolean().optional(),
});
const seasonRegistrationReview = z.object({
  status: z.enum(["VERIFIED", "REJECTED"]),
  reason: z.string().trim().min(10).max(2000),
});
const eligibilityOverrideCreate = z.object({
  reason: z.string().trim().min(10).max(2000),
});
const eligibilityOverrideRevoke = z.object({
  reason: z.string().trim().min(10).max(2000),
});
const joiningVerification = z.object({ actualJoiningDate:z.string().datetime().optional(), status:z.enum(["VERIFIED","REJECTED"]), proofUrl:z.string().url().optional(), notes:z.string().max(3000).optional() });
const offerCreate = z.object({ applicationId:z.string().uuid(), role:z.string().trim().min(2).max(200), offerDate:z.string().datetime(), responseDeadline:z.string().datetime().optional(), joiningDate:z.string().datetime().optional(), totalCtc:z.number().nonnegative().optional(), fixedCtc:z.number().nonnegative().optional(), variableCtc:z.number().nonnegative().optional(), bonus:z.number().nonnegative().optional(), currency:z.string().regex(/^[A-Za-z]{3}$/).optional(), offerDocumentUrl:z.string().url().optional() });
const offerUpdate = z.object({
  role: z.string().trim().min(2).max(200).optional(),
  offerDate: z.string().datetime().optional(),
  responseDeadline: z.string().datetime().nullable().optional(),
  joiningDate: z.string().datetime().nullable().optional(),
  totalCtc: z.number().nonnegative().nullable().optional(),
  fixedCtc: z.number().nonnegative().nullable().optional(),
  variableCtc: z.number().nonnegative().nullable().optional(),
  bonus: z.number().nonnegative().nullable().optional(),
  currency: z.string().regex(/^[A-Za-z]{3}$/).optional(),
  offerDocumentUrl: z.string().url().nullable().optional(),
  notes: z.string().max(5000).nullable().optional(),
});
const openingCreate = z.object({ companyId:z.string().uuid(), role:z.string().trim().min(2).max(200), description:z.string().max(5000).optional(), employmentType:z.string().max(80).optional(), location:z.string().max(200).optional(), totalCtc:z.number().nonnegative().optional(), fixedCtc:z.number().nonnegative().optional(), variableCtc:z.number().nonnegative().optional(), bonus:z.number().nonnegative().optional(), stipend:z.number().nonnegative().optional(), currency:z.string().regex(/^[A-Za-z]{3}$/).optional(), packagePeriod:z.string().max(40).optional(), requiredSkills:z.array(z.string().uuid()).optional(), eligibility:z.record(z.string(),z.unknown()).optional(), hiringBatchIds:z.array(z.string().uuid()).optional(), deadline:z.string().datetime().optional(), applicationProcess:z.string().max(5000).optional() });
const driveCreate = z.object({
  companyId: z.string().uuid(), title: z.string().trim().min(2).max(200), seasonId: z.string().uuid().optional(), openingId: z.string().uuid().optional(), campusId: z.string().uuid().optional(),
  applicationDeadline: z.string().datetime().optional(), driveDate: z.string().datetime().optional(), venue: z.string().max(300).optional(), onlineLink: z.string().url().optional(),
  cgpaRequirement: z.number().min(0).max(10).optional(), maxBacklogs: z.number().int().min(0).max(100).optional(), vacancies: z.number().int().min(1).max(100000).optional(),
  eligiblePrograms: z.array(z.string().uuid()).optional(), eligibleDepartments: z.array(z.string().uuid()).optional(), eligibleBatches: z.array(z.string().uuid()).optional(),
  eligibleSemesters: z.array(z.string().uuid()).optional(), requiredSkills: z.array(z.string().uuid()).optional(),
  academicRequirements: z.record(z.string(), z.unknown()).optional(),
});
const statusBody = z.object({ status: z.string().trim().min(3).max(32) });
const contactCreate = z.object({ name: z.string().trim().min(2).max(160), designation: z.string().max(160).optional(), email: z.string().email().optional(), phone: z.string().max(40).optional(), isPrimary: z.boolean().optional(), notes: z.string().max(2000).optional() });
const profileUpdate = z.object({ portfolioUrl: z.string().url().nullable().optional(), githubUrl: z.string().url().nullable().optional(), linkedInUrl: z.string().url().nullable().optional(), bio: z.string().max(2000).nullable().optional() });
const placementCohortTargeting = z.object({
  campusIds: z.array(z.string().uuid()).max(100).optional(),
  programIds: z.array(z.string().uuid()).max(100).optional(),
  departmentIds: z.array(z.string().uuid()).max(100).optional(),
  batchIds: z.array(z.string().uuid()).max(100).optional(),
  semesterIds: z.array(z.string().uuid()).max(100).optional(),
  sectionIds: z.array(z.string().uuid()).max(500).optional(),
  graduatingYears: z.array(z.number().int().min(2000).max(2200)).max(30).optional(),
});
const audiencePreview = z.object({
  targeting: placementCohortTargeting.optional(),
  studentIds: z.array(z.string().uuid()).max(10000).optional(),
  driveId: z.string().uuid().optional(),
  applicationStatuses: z.array(z.enum(["APPLICATION_SUBMITTED", "SHORTLISTED", "TEST", "INTERVIEW", "SELECTED", "OFFERED", "ACCEPTED", "JOINED"])).max(8).optional(),
  candidateOnly: z.boolean().optional(),
});
const interviewCreate = z.object({
  driveId: z.string().uuid(),
  roundNumber: z.number().int().min(1).max(50),
  roundType: z.string().trim().min(2).max(80),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime().optional(),
  venue: z.string().max(300).optional(),
  onlineLink: z.string().url().optional(),
  interviewer: z.string().max(200).optional(),
  status: z.enum(["DRAFT", "SCHEDULED"]).optional(),
  evaluationCriteria: roundRubric,
  studentIds: z.array(z.string().uuid()).max(10000).optional(),
  targeting: placementCohortTargeting.optional(),
});
const interviewParticipant = z.object({ studentId: z.string().uuid() });
const roundRubric = z.array(z.object({
  criterion: z.string().trim().min(2).max(120),
  maxScore: z.number().positive(),
  description: z.string().max(1000).optional(),
})).max(50).optional();
const scorecardCriteria = z.array(z.object({
  criterion: z.string().trim().min(2).max(120),
  score: z.number().nonnegative(),
  maxScore: z.number().positive(),
  comments: z.string().max(1000).optional(),
})).max(50).optional();
const interviewParticipantUpdate = z.object({
  attendanceStatus: z.enum(["PENDING", "PRESENT", "ABSENT", "LATE", "EXCUSED"]).optional(),
  resultStatus: z.enum(["PENDING", "PASS", "FAIL", "WAITLISTED"]).optional(),
  score: z.number().nonnegative().nullable().optional(),
  rating: z.number().min(0).max(5).nullable().optional(),
  evaluationCriteria: scorecardCriteria,
  feedback: z.string().max(5000).nullable().optional(),
});
const studentListQuery = z.object({ search: z.string().trim().max(120).optional(), page: z.coerce.number().int().min(1).optional(), pageSize: z.coerce.number().int().min(1).max(100).optional(), campusId: z.string().uuid().optional(), departmentId: z.string().uuid().optional(), programId: z.string().uuid().optional(), batchId: z.string().uuid().optional(), semesterId: z.string().uuid().optional(), academicYearId: z.string().uuid().optional() });
const certificationCreate = z.object({ name: z.string().trim().min(2).max(200), issuer: z.string().max(200).optional(), issuedAt: z.string().datetime().optional(), credentialUrl: z.string().url().optional() });
const projectCreate = z.object({ title: z.string().trim().min(2).max(200), description: z.string().max(5000).optional(), technologies: z.array(z.string().trim().min(1).max(80)).max(50).optional(), projectUrl: z.string().url().optional() });
const resumeCreate = z.object({ fileAssetId: z.string().uuid(), fileName: z.string().trim().max(255).optional() });
const skillUpdate = z.object({ proficiency: z.number().int().min(0).max(100), evidence: z.string().max(2000).nullable().optional() });
const testCreate = z.object({ driveId: z.string().uuid(), title: z.string().trim().min(2).max(200), mode: z.string().max(40).optional(), scheduledAt: z.string().datetime(), durationMinutes: z.number().int().positive().max(1440).optional(), maxScore: z.number().positive().optional(), evaluationCriteria: roundRubric, testLink: z.string().url().optional(), instructions: z.string().max(5000).optional(), status: z.enum(["DRAFT", "SCHEDULED"]).optional(), studentIds: z.array(z.string().uuid()).max(10000).optional(), targeting: placementCohortTargeting.optional() });
const testParticipantUpdate = z.object({
  attendanceStatus: z.enum(["PENDING", "PRESENT", "ABSENT", "LATE", "EXCUSED"]).optional(),
  resultStatus: z.enum(["PENDING", "PASS", "FAIL", "WAITLISTED"]).optional(),
  score: z.number().nonnegative().nullable().optional(),
  evaluationCriteria: scorecardCriteria,
  feedback: z.string().max(5000).nullable().optional(),
});
const interviewUpdate = z.object({
  evaluationCriteria: roundRubric,
  startsAt: z.string().datetime().optional(),
  endsAt: z.string().datetime().nullable().optional(),
  venue: z.string().max(300).nullable().optional(),
  onlineLink: z.string().url().nullable().optional(),
  status: z.enum(["DRAFT", "SCHEDULED", "CANCELLED"]).optional(),
});
const testUpdate = z.object({
  scheduledAt: z.string().datetime().optional(),
  evaluationCriteria: roundRubric,
  testLink: z.string().url().nullable().optional(),
  instructions: z.string().max(5000).nullable().optional(),
  status: z.enum(["DRAFT", "SCHEDULED", "CANCELLED"]).optional(),
});
const visitUpdate = z.object({
  type: z.string().trim().min(2).max(80).optional(),
  startsAt: z.string().datetime().optional(),
  endsAt: z.string().datetime().nullable().optional(),
  venue: z.string().max(300).nullable().optional(),
  purpose: z.string().max(1000).nullable().optional(),
  participatingStudentIds: z.array(z.string().uuid()).max(10000).optional(),
  targeting: placementCohortTargeting.optional(),
  status: z.enum(["DRAFT", "PUBLISHED", "CANCELLED"]).optional(),
});
const visitCreate = z.object({
  companyId: z.string().uuid(),
  driveId: z.string().uuid().optional(),
  type: z.string().trim().min(2).max(80),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime().optional(),
  venue: z.string().max(300).optional(),
  purpose: z.string().max(1000).optional(),
  representatives: z.unknown().optional(),
  participatingStudentIds: z.array(z.string().uuid()).max(10000).optional(),
  targeting: placementCohortTargeting.optional(),
  status: z.enum(["DRAFT", "PUBLISHED"]).optional(),
  notes: z.string().max(5000).optional(),
  followUp: z.string().max(5000).optional(),
});



router.get("/seasons/open", authorize("placements.read"), asyncHandler(async (req, res) => {
  const data = await placement.listOpenPlacementSeasonsForStudent(requireInstitution(req), requireAuthenticatedUser(req));
  res.json({ success: true, data });
}));
router.get("/seasons/my-registrations", authorize("placements.read"), asyncHandler(async (req, res) => {
  const data = await placement.listMyPlacementSeasonRegistrations(requireInstitution(req), requireAuthenticatedUser(req));
  res.json({ success: true, data });
}));
router.post("/seasons/:id/register", authorize("placements.apply"), asyncHandler(async (req, res) => {
  const { id } = idParams.parse(req.params);
  const data = await placement.registerStudentForPlacementSeason(
    requireInstitution(req), requireAuthenticatedUser(req), id, seasonStudentRegistration.parse(req.body),
  );
  res.status(201).json({ success: true, data });
}));
router.get("/seasons/:id/registrations", authorize("placements.read"), asyncHandler(async (req, res) => {
  const { id } = idParams.parse(req.params);
  const data = await placement.listPlacementSeasonRegistrations(
    requireInstitution(req), requireAuthenticatedUser(req), id,
    {
      status: typeof req.query.status === "string" ? req.query.status : undefined,
      search: typeof req.query.search === "string" ? req.query.search.trim().slice(0, 120) : undefined,
    },
  );
  res.json({ success: true, data });
}));
router.post("/seasons/:id/registrations/:studentId/review", authorize("placements.read"), asyncHandler(async (req, res) => {
  const { id, studentId } = z.object({ id: z.string().uuid(), studentId: z.string().uuid() }).parse(req.params);
  const data = await placement.reviewPlacementSeasonRegistration(
    requireInstitution(req), requireAuthenticatedUser(req), id, studentId, seasonRegistrationReview.parse(req.body),
  );
  res.json({ success: true, data });
}));

router.get("/seasons", authorize("placements.read"), asyncHandler(async (req, res) => {
  const data = await placement.listPlacementSeasons(requireInstitution(req), requireAuthenticatedUser(req), {
    status: typeof req.query.status === "string" ? req.query.status : undefined,
    search: typeof req.query.search === "string" ? req.query.search.trim().slice(0, 120) : undefined,
  });
  res.json({ success: true, data });
}));
router.post("/seasons", authorize("placements.manage"), asyncHandler(async (req, res) => {
  const item = await placement.createPlacementSeason(requireInstitution(req), requireAuthenticatedUser(req), seasonCreate.parse(req.body));
  res.status(201).json({ success: true, data: item });
}));
router.patch("/seasons/:id", authorize("placements.manage"), asyncHandler(async (req, res) => {
  const { id } = idParams.parse(req.params);
  const item = await placement.updatePlacementSeason(requireInstitution(req), requireAuthenticatedUser(req), id, seasonUpdate.parse(req.body));
  res.json({ success: true, data: item });
}));
router.post("/seasons/:id/status", authorize("placements.manage"), asyncHandler(async (req, res) => {
  const { id } = idParams.parse(req.params);
  const { status } = transitionBody.parse(req.body);
  const item = await placement.transitionPlacementSeason(requireInstitution(req), requireAuthenticatedUser(req), id, status);
  res.json({ success: true, data: item });
}));
router.post("/seasons/:id/coordinators", authorize("placements.manage"), asyncHandler(async (req, res) => {
  const { id } = idParams.parse(req.params);
  const item = await placement.assignPlacementSeasonCoordinator(requireInstitution(req), requireAuthenticatedUser(req), id, seasonCoordinatorCreate.parse(req.body));
  res.status(201).json({ success: true, data: item });
}));
router.get("/seasons/:id/policies", authorize("placements.read"), asyncHandler(async (req, res) => {
  const { id } = idParams.parse(req.params);
  const data = await placement.listPlacementSeasonPolicies(requireInstitution(req), requireAuthenticatedUser(req), id);
  res.json({ success: true, data });
}));
router.post("/seasons/:id/policies", authorize("placements.manage"), asyncHandler(async (req, res) => {
  const { id } = idParams.parse(req.params);
  const item = await placement.createPlacementSeasonPolicyRevision(requireInstitution(req), requireAuthenticatedUser(req), id, seasonPolicyCreate.parse(req.body));
  res.status(201).json({ success: true, data: item });
}));

router.get(
  "/opportunities",
  authorize("placements.read"),
  asyncHandler(async (req, res) => {
    const actor = requireAuthenticatedUser(req);
    const items = await placement.listOpportunities(requireInstitution(req), actor, {
      search: typeof req.query.search === "string" ? req.query.search : undefined,
      activeOnly: req.query.activeOnly !== "false",
    });
    res.json({ success: true, data: items });
  }),
);

router.post(
  "/opportunities",
  authorize("placements.manage"),
  asyncHandler(async (req, res) => {
    const input = opportunityCreate.parse(req.body);
    const item = await placement.createOpportunity(requireInstitution(req), requireAuthenticatedUser(req), input);
    res.status(201).json({ success: true, data: item });
  }),
);

router.patch(
  "/opportunities/:id",
  authorize("placements.manage"),
  asyncHandler(async (req, res) => {
    const { id } = idParams.parse(req.params);
    const input = opportunityUpdate.parse(req.body);
    const item = await placement.updateOpportunity(requireInstitution(req), requireAuthenticatedUser(req), id, input);
    res.json({ success: true, data: item });
  }),
);

router.post(
  "/opportunities/:id/apply",
  authorize("placements.apply"),
  asyncHandler(async (req, res) => {
    const { id } = idParams.parse(req.params);
    const item = await placement.applyToOpportunity(requireInstitution(req), requireAuthenticatedUser(req), id);
    res.status(201).json({ success: true, data: item });
  }),
);

router.get(
  "/applications",
  authorize("placements.read"),
  asyncHandler(async (req, res) => {
    const actor = requireAuthenticatedUser(req);
    const items = await placement.listApplications(requireInstitution(req), actor, {
      opportunityId: typeof req.query.opportunityId === "string" ? req.query.opportunityId : undefined,
      studentId: typeof req.query.studentId === "string" ? req.query.studentId : undefined,
      seasonId: typeof req.query.seasonId === "string" ? z.string().uuid().parse(req.query.seasonId) : undefined,
    });
    res.json({ success: true, data: items });
  }),
);

router.get(
  "/applications/:id/timeline",
  authorize("placements.read"),
  asyncHandler(async (req, res) => {
    const { id } = idParams.parse(req.params);
    const data = await placement.listPlacementApplicationTimeline(
      requireInstitution(req), requireAuthenticatedUser(req), id,
    );
    res.json({ success: true, data });
  }),
);

router.post(
  "/applications/:id/withdraw",
  authorize("placements.apply"),
  asyncHandler(async (req, res) => {
    const { id } = idParams.parse(req.params);
    const body = applicationWithdrawalBody.parse(req.body);
    const data = await placement.withdrawOwnPlacementApplication(
      requireInstitution(req), requireAuthenticatedUser(req), id, body.reason,
    );
    res.json({ success: true, data });
  }),
);

router.post(
  "/applications/:id/status",
  authorize("placements.manage"),
  asyncHandler(async (req, res) => {
    const { id } = idParams.parse(req.params);
    const { status } = transitionBody.parse(req.body);
    const item = await placement.transitionApplication(requireInstitution(req), requireAuthenticatedUser(req), id, status);
    res.json({ success: true, data: item });
  }),
);

router.post(
  "/applications/bulk-status",
  authorize("placements.manage"),
  asyncHandler(async (req, res) => {
    const body = bulkApplicationTransitionBody.parse(req.body);
    const result = await placement.bulkTransitionApplications(
      requireInstitution(req), requireAuthenticatedUser(req), body.ids, body.status,
    );
    res.json({ success: true, data: result });
  }),
);

router.get(
  "/metrics",
  authorize("placements.read"),
  asyncHandler(async (req, res) => {
    const seasonId = typeof req.query.seasonId === "string"
      ? z.string().uuid().parse(req.query.seasonId)
      : undefined;
    const data = await placement.placementMetrics(
      requireInstitution(req), requireAuthenticatedUser(req), { seasonId },
    );
    res.json({ success: true, data });
  }),
);


router.get("/openings", authorize("placements.read"), asyncHandler(async (req,res) => {
  const data=await placement.listPlacementOpenings(requireInstitution(req),requireAuthenticatedUser(req));
  res.json({success:true,data});
}));
router.post("/openings", authorize("placements.manage"), asyncHandler(async (req,res) => {
  const item=await placement.createPlacementOpening(requireInstitution(req),requireAuthenticatedUser(req),openingCreate.parse(req.body));
  res.status(201).json({success:true,data:item});
}));
router.patch("/openings/:id", authorize("placements.manage"), asyncHandler(async (req,res) => {
  const { id } = idParams.parse(req.params);
  const body = openingCreate.partial().extend({ deadline: z.string().datetime().nullable().optional() }).parse(req.body);
  const item = await placement.updatePlacementOpening(requireInstitution(req), requireAuthenticatedUser(req), id, body);
  res.json({ success: true, data: item });
}));
router.get("/companies", authorize("placements.read"), asyncHandler(async (req,res) => {
  const actor=requireAuthenticatedUser(req);
  const data=await placement.listPlacementCompanies(requireInstitution(req),actor,typeof req.query.search==="string"?req.query.search:undefined);
  res.json({success:true,data});
}));
router.patch("/companies/:id", authorize("placements.manage"), asyncHandler(async (req,res) => {
  const { id } = idParams.parse(req.params);
  const body = companyCreate.partial().extend({
    logoUrl: z.string().url().nullable().optional(), website: z.string().url().nullable().optional(),
    industry: z.string().max(120).nullable().optional(), companyType: z.string().max(120).nullable().optional(),
    description: z.string().max(5000).nullable().optional(), headquarters: z.string().max(200).nullable().optional(),
  }).parse(req.body);
  const item = await placement.updatePlacementCompany(requireInstitution(req), requireAuthenticatedUser(req), id, body);
  res.json({ success: true, data: item });
}));
router.post("/companies", authorize("placements.manage"), asyncHandler(async (req,res) => {
  const item=await placement.createPlacementCompany(requireInstitution(req),requireAuthenticatedUser(req),companyCreate.parse(req.body));
  res.status(201).json({success:true,data:item});
}));
router.post("/companies/:id/contacts", authorize("placements.manage"), asyncHandler(async (req,res) => {
  const {id}=idParams.parse(req.params);
  const item=await placement.createPlacementCompanyContact(requireInstitution(req),requireAuthenticatedUser(req),id,contactCreate.parse(req.body));
  res.status(201).json({success:true,data:item});
}));
router.get("/criteria-options", authorize("placements.read"), asyncHandler(async (req,res) => {
  const data = await placement.listPlacementCriteriaOptions(requireInstitution(req), requireAuthenticatedUser(req));
  res.json({ success: true, data });
}));

router.post("/audience/preview", authorize("placements.manage"), asyncHandler(async (req,res) => {
  const body = audiencePreview.parse(req.body);
  const data = await placement.previewPlacementCohortAudience(
    requireInstitution(req), requireAuthenticatedUser(req), body.targeting, body.studentIds, body.driveId, body.applicationStatuses, body.candidateOnly,
  );
  res.json({ success: true, data });
}));
router.get("/my-calendar", authorize("placements.read"), asyncHandler(async (req,res) => {
  const data = await placement.getMyPlacementCalendar(requireInstitution(req), requireAuthenticatedUser(req));
  res.json({ success: true, data });
}));
router.get("/automation/failures", authorize("placements.manage"), asyncHandler(async (req,res) => {
  const data = await placement.listPlacementAutomationFailures(requireInstitution(req), requireAuthenticatedUser(req));
  res.json({ success: true, data });
}));
router.post("/automation/failures/:id/retry", authorize("placements.manage"), asyncHandler(async (req,res) => {
  const { id } = idParams.parse(req.params);
  const data = await placement.retryPlacementAutomationFailure(requireInstitution(req), requireAuthenticatedUser(req), id);
  res.json({ success: true, data });
}));

router.get("/drives", authorize("placements.read"), asyncHandler(async (req,res) => {
  const actor=requireAuthenticatedUser(req);
  const data=await placement.listPlacementDrives(requireInstitution(req),actor,{status:typeof req.query.status==="string"?req.query.status:undefined,seasonId:typeof req.query.seasonId==="string"?req.query.seasonId:undefined,search:typeof req.query.search==="string"?req.query.search.trim().slice(0,120):undefined,page:positiveQueryInt(req.query.page,1,1000000),pageSize:positiveQueryInt(req.query.pageSize,50,100)});
  res.json({success:true,data});
}));
router.post("/drives", authorize("placements.manage"), asyncHandler(async (req,res) => {
  const item=await placement.createPlacementDrive(requireInstitution(req),requireAuthenticatedUser(req),driveCreate.parse(req.body));
  res.status(201).json({success:true,data:item});
}));
router.patch("/drives/:id", authorize("placements.manage"), asyncHandler(async (req,res) => {
  const { id } = idParams.parse(req.params);
  const body = driveCreate.partial().extend({
    seasonId: z.string().uuid().nullable().optional(), openingId: z.string().uuid().nullable().optional(), campusId: z.string().uuid().nullable().optional(),
    applicationDeadline: z.string().datetime().nullable().optional(), driveDate: z.string().datetime().nullable().optional(),
    venue: z.string().max(300).nullable().optional(), onlineLink: z.string().url().nullable().optional(),
    cgpaRequirement: z.number().min(0).max(10).nullable().optional(), maxBacklogs: z.number().int().min(0).max(100).nullable().optional(),
    vacancies: z.number().int().min(1).max(100000).nullable().optional(),
  }).parse(req.body);
  const item = await placement.updatePlacementDrive(requireInstitution(req), requireAuthenticatedUser(req), id, body);
  res.json({ success: true, data: item });
}));
router.post("/drives/:id/status", authorize("placements.manage"), asyncHandler(async (req,res) => {
  const {id}=idParams.parse(req.params);
  const item=await placement.transitionPlacementDrive(requireInstitution(req),requireAuthenticatedUser(req),id,statusBody.parse(req.body).status);
  res.json({success:true,data:item});
}));
router.delete("/drives/:id", authorize("placements.manage"), asyncHandler(async (req,res) => {
  const { id } = idParams.parse(req.params);
  const item = await placement.deletePlacementDrive(requireInstitution(req), requireAuthenticatedUser(req), id);
  res.json({ success: true, data: item });
}));
router.get("/drives/:id/eligibility", authorize("placements.read"), asyncHandler(async (req,res) => {
  const {id}=idParams.parse(req.params);
  const data=await placement.checkDriveEligibility(requireInstitution(req),requireAuthenticatedUser(req),id,typeof req.query.studentId==="string"?req.query.studentId:undefined);
  res.json({success:true,data});
}));
router.get("/drives/:id/eligibility/:studentId/history", authorize("placements.read"), asyncHandler(async (req,res) => {
  const { id, studentId } = z.object({ id: z.string().uuid(), studentId: z.string().uuid() }).parse(req.params);
  const data = await placement.listPlacementEligibilityDecisions(
    requireInstitution(req), requireAuthenticatedUser(req), id, studentId,
  );
  res.json({ success: true, data });
}));
router.post("/drives/:id/eligibility/:studentId/override", authorize("placements.manage"), asyncHandler(async (req,res) => {
  const { id, studentId } = z.object({ id: z.string().uuid(), studentId: z.string().uuid() }).parse(req.params);
  const body = eligibilityOverrideCreate.parse(req.body);
  const data = await placement.createPlacementEligibilityOverride(
    requireInstitution(req), requireAuthenticatedUser(req), id, studentId, body.reason,
  );
  res.status(201).json({ success: true, data });
}));
router.post("/eligibility-overrides/:id/revoke", authorize("placements.manage"), asyncHandler(async (req,res) => {
  const { id } = idParams.parse(req.params);
  const body = eligibilityOverrideRevoke.parse(req.body);
  const data = await placement.revokePlacementEligibilityOverride(
    requireInstitution(req), requireAuthenticatedUser(req), id, body.reason,
  );
  res.json({ success: true, data });
}));

router.post("/drives/:id/apply", authorize("placements.apply"), asyncHandler(async (req,res) => {
  const {id}=idParams.parse(req.params);
  const item=await placement.applyToDrive(requireInstitution(req),requireAuthenticatedUser(req),id);
  res.status(201).json({success:true,data:item});
}));
router.post("/offers", authorize("placements.manage"), asyncHandler(async (req,res) => {
  const item=await placement.createPlacementOffer(requireInstitution(req),requireAuthenticatedUser(req),offerCreate.parse(req.body));
  res.status(201).json({success:true,data:item});
}));
router.patch("/offers/:id", authorize("placements.manage"), asyncHandler(async (req,res) => {
  const { id } = idParams.parse(req.params);
  const item = await placement.updatePlacementOffer(requireInstitution(req), requireAuthenticatedUser(req), id, offerUpdate.parse(req.body));
  res.json({ success: true, data: item });
}));
router.post("/offers/:id/joining-verification", authorize("placements.manage"), asyncHandler(async (req,res) => {
  const {id}=idParams.parse(req.params);
  const item=await placement.verifyPlacementJoining(requireInstitution(req),requireAuthenticatedUser(req),id,joiningVerification.parse(req.body));
  res.json({success:true,data:item});
}));
router.post("/offers/:id/status", authorize("placements.manage"), asyncHandler(async (req,res) => {
  const {id}=idParams.parse(req.params);
  const item=await placement.transitionPlacementOffer(requireInstitution(req),requireAuthenticatedUser(req),id,statusBody.parse(req.body).status);
  res.json({success:true,data:item});
}));

router.post("/offers/:id/respond", authorize("placements.apply"), asyncHandler(async (req,res) => {
  const { id } = idParams.parse(req.params);
  const item = await placement.transitionPlacementOffer(requireInstitution(req), requireAuthenticatedUser(req), id, statusBody.parse(req.body).status);
  res.json({success:true,data:item});
}));

router.get("/offers", authorize("placements.read"), asyncHandler(async (req,res) => {
  const data=await placement.listPlacementOffers(requireInstitution(req),requireAuthenticatedUser(req),typeof req.query.studentId==="string"?req.query.studentId:undefined);
  res.json({success:true,data});
}));
router.get("/interviews", authorize("placements.read"), asyncHandler(async (req,res) => {
  const data=await placement.listPlacementInterviews(requireInstitution(req),requireAuthenticatedUser(req),{
    studentId:typeof req.query.studentId==="string"?req.query.studentId:undefined,
    driveId:typeof req.query.driveId==="string"?req.query.driveId:undefined,
    seasonId:typeof req.query.seasonId==="string"?z.string().uuid().parse(req.query.seasonId):undefined,
  });
  res.json({success:true,data});
}));
router.post("/interviews", authorize("placements.manage"), asyncHandler(async (req,res) => {
  const item=await placement.createPlacementInterview(requireInstitution(req),requireAuthenticatedUser(req),interviewCreate.parse(req.body));
  res.status(201).json({success:true,data:item});
}));
router.patch("/interviews/:id", authorize("placements.manage"), asyncHandler(async (req,res) => {
  const { id } = idParams.parse(req.params);
  const item = await placement.updatePlacementInterview(requireInstitution(req), requireAuthenticatedUser(req), id, interviewUpdate.parse(req.body));
  res.json({ success: true, data: item });
}));
router.delete("/interviews/:id", authorize("placements.manage"), asyncHandler(async (req,res) => {
  const { id } = idParams.parse(req.params);
  const item = await placement.deletePlacementInterview(requireInstitution(req), requireAuthenticatedUser(req), id);
  res.json({ success: true, data: item });
}));
router.post("/interviews/:id/participants", authorize("placements.manage"), asyncHandler(async (req,res) => {
  const {id}=idParams.parse(req.params);
  const item=await placement.addPlacementInterviewParticipant(requireInstitution(req),requireAuthenticatedUser(req),id,interviewParticipant.parse(req.body).studentId);
  res.status(201).json({success:true,data:item});
}));
router.patch("/interviews/:id/participants/:studentId", authorize("placements.manage"), asyncHandler(async (req,res) => {
  const {id,studentId}=z.object({id:z.string().uuid(),studentId:z.string().uuid()}).parse(req.params);
  const item=await placement.updatePlacementInterviewParticipant(requireInstitution(req),requireAuthenticatedUser(req),id,studentId,interviewParticipantUpdate.parse(req.body));
  res.json({success:true,data:item});
}));
router.get("/visits", authorize("placements.read"), asyncHandler(async (req,res) => {
  const data=await placement.listPlacementVisits(requireInstitution(req),requireAuthenticatedUser(req));
  res.json({success:true,data});
}));
router.post("/visits", authorize("placements.manage"), asyncHandler(async (req,res) => {
  const item=await placement.createPlacementVisit(requireInstitution(req),requireAuthenticatedUser(req),visitCreate.parse(req.body));
  res.status(201).json({success:true,data:item});
}));
router.patch("/visits/:id", authorize("placements.manage"), asyncHandler(async (req,res) => {
  const { id } = idParams.parse(req.params);
  const item = await placement.updatePlacementVisit(requireInstitution(req), requireAuthenticatedUser(req), id, visitUpdate.parse(req.body));
  res.json({ success: true, data: item });
}));
router.delete("/visits/:id", authorize("placements.manage"), asyncHandler(async (req,res) => {
  const { id } = idParams.parse(req.params);
  const item = await placement.deletePlacementVisit(requireInstitution(req), requireAuthenticatedUser(req), id);
  res.json({ success: true, data: item });
}));

router.get("/students", authorize("placements.read"), asyncHandler(async (req,res) => {
  const data = await placement.listPlacementStudents(requireInstitution(req), requireAuthenticatedUser(req), studentListQuery.parse(req.query));
  res.json({ success:true, data });
}));

router.put("/profile/skills/:skillId", authorize("placements.apply"), asyncHandler(async (req,res) => {
  const { skillId } = z.object({ skillId: z.string().uuid() }).parse(req.params);
  const item = await placement.upsertPlacementSkill(requireInstitution(req), requireAuthenticatedUser(req), skillId, skillUpdate.parse(req.body));
  res.json({ success:true, data:item });
}));
router.delete("/profile/skills/:skillId", authorize("placements.apply"), asyncHandler(async (req,res) => {
  const { skillId } = z.object({ skillId: z.string().uuid() }).parse(req.params);
  await placement.deletePlacementSkill(requireInstitution(req), requireAuthenticatedUser(req), skillId);
  res.status(204).send();
}));
router.post("/profile/certifications", authorize("placements.apply"), asyncHandler(async (req,res) => {
  const item = await placement.createPlacementCertification(requireInstitution(req), requireAuthenticatedUser(req), certificationCreate.parse(req.body));
  res.status(201).json({success:true,data:item});
}));
router.delete("/profile/certifications/:id", authorize("placements.apply"), asyncHandler(async (req,res) => {
  const { id } = idParams.parse(req.params);
  await placement.deletePlacementCertification(requireInstitution(req), requireAuthenticatedUser(req), id);
  res.status(204).send();
}));
router.post("/profile/projects", authorize("placements.apply"), asyncHandler(async (req,res) => {
  const item = await placement.createPlacementProject(requireInstitution(req), requireAuthenticatedUser(req), projectCreate.parse(req.body));
  res.status(201).json({success:true,data:item});
}));
router.delete("/profile/projects/:id", authorize("placements.apply"), asyncHandler(async (req,res) => {
  const { id } = idParams.parse(req.params);
  await placement.deletePlacementProject(requireInstitution(req), requireAuthenticatedUser(req), id);
  res.status(204).send();
}));
router.post("/profile/resumes", authorize("placements.apply"), asyncHandler(async (req,res) => {
  const item = await placement.createPlacementResume(requireInstitution(req), requireAuthenticatedUser(req), resumeCreate.parse(req.body));
  res.status(201).json({success:true,data:item});
}));

router.get("/tests", authorize("placements.read"), asyncHandler(async (req,res) => {
  const data = await placement.listPlacementTests(requireInstitution(req), requireAuthenticatedUser(req), {
    studentId: typeof req.query.studentId === "string" ? req.query.studentId : undefined,
    driveId: typeof req.query.driveId === "string" ? req.query.driveId : undefined,
    seasonId: typeof req.query.seasonId === "string" ? z.string().uuid().parse(req.query.seasonId) : undefined,
  });
  res.json({success:true,data});
}));
router.post("/tests", authorize("placements.manage"), asyncHandler(async (req,res) => {
  const item = await placement.createPlacementTest(requireInstitution(req), requireAuthenticatedUser(req), testCreate.parse(req.body));
  res.status(201).json({success:true,data:item});
}));
router.patch("/tests/:id", authorize("placements.manage"), asyncHandler(async (req,res) => {
  const { id } = idParams.parse(req.params);
  const item = await placement.updatePlacementTest(requireInstitution(req), requireAuthenticatedUser(req), id, testUpdate.parse(req.body));
  res.json({ success: true, data: item });
}));
router.delete("/tests/:id", authorize("placements.manage"), asyncHandler(async (req,res) => {
  const { id } = idParams.parse(req.params);
  const item = await placement.deletePlacementTest(requireInstitution(req), requireAuthenticatedUser(req), id);
  res.json({ success: true, data: item });
}));
router.post("/tests/:id/participants", authorize("placements.manage"), asyncHandler(async (req,res) => {
  const { id } = idParams.parse(req.params);
  const { studentId } = interviewParticipant.parse(req.body);
  const item = await placement.addPlacementTestParticipant(requireInstitution(req), requireAuthenticatedUser(req), id, studentId);
  res.status(201).json({success:true,data:item});
}));
router.patch("/tests/:id/participants/:studentId", authorize("placements.manage"), asyncHandler(async (req,res) => {
  const { id, studentId } = z.object({id:z.string().uuid(),studentId:z.string().uuid()}).parse(req.params);
  const item = await placement.updatePlacementTestParticipant(requireInstitution(req), requireAuthenticatedUser(req), id, studentId, testParticipantUpdate.parse(req.body));
  res.json({success:true,data:item});
}));

router.patch("/profile", authorize("placements.apply"), asyncHandler(async (req,res) => {
  const item=await placement.updatePlacementProfile(requireInstitution(req),requireAuthenticatedUser(req),profileUpdate.parse(req.body));
  res.json({success:true,data:item});
}));
router.get("/profile", authorize("placements.read"), asyncHandler(async (req,res) => {
  const data=await placement.placementProfile(requireInstitution(req),requireAuthenticatedUser(req),typeof req.query.studentId==="string"?req.query.studentId:undefined);
  res.json({success:true,data});
}));
export default router;
