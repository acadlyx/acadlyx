import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";

import { prisma } from "../lib/prisma";
import {
  assignPlacementSeasonCoordinator,
  checkDriveEligibility,
  createPlacementEligibilityOverride,
  createPlacementDrive,
  createPlacementSeason,
  createPlacementSeasonPolicyRevision,
  listPlacementSeasons,
  listPlacementSeasonPolicies,
  listOpenPlacementSeasonsForStudent,
  registerStudentForPlacementSeason,
  listMyPlacementSeasonRegistrations,
  reviewPlacementSeasonRegistration,
  listPlacementEligibilityDecisions,
  placementMetrics,
  revokePlacementEligibilityOverride,
  transitionPlacementDrive,
  transitionPlacementSeason,
  withdrawOwnPlacementApplication,
} from "../services/placement.service";

test(
  "placement seasons preserve cohort, coordinator scope, policy revisions and drive eligibility",
  { skip: process.env.RUN_POSTGRES_INTEGRATION !== "1" || !process.env.DATABASE_URL },
  async () => {
    const suffix = randomUUID().replaceAll("-", "");
    const institution = await prisma.institution.create({
      data: { name: `Placement season integration ${suffix}`, slug: `placement-season-${suffix}` },
      select: { id: true },
    });

    try {
      const [tpo, candidate, coordinator] = await Promise.all([
        prisma.user.create({
          data: {
            institutionId: institution.id, email: `season-tpo-${suffix}@example.test`,
            idNumber: `SE-TPO-${suffix}`, passwordHash: "integration-test-only",
            firstName: "Season", lastName: "TPO",
          },
          select: { id: true, email: true },
        }),
        prisma.user.create({
          data: {
            institutionId: institution.id, email: `season-student-${suffix}@example.test`,
            idNumber: `SE-STU-${suffix}`, passwordHash: "integration-test-only",
            firstName: "Season", lastName: "Student",
          },
          select: { id: true, email: true },
        }),
        prisma.user.create({
          data: {
            institutionId: institution.id, email: `season-coordinator-${suffix}@example.test`,
            idNumber: `SE-COORD-${suffix}`, passwordHash: "integration-test-only",
            firstName: "Department", lastName: "Coordinator",
          },
          select: { id: true, email: true },
        }),
      ]);

      const [placementRole, studentRole, facultyRole] = await Promise.all([
        prisma.role.create({ data: { institutionId: institution.id, name: "PLACEMENT", isSystem: true }, select: { id: true } }),
        prisma.role.create({ data: { institutionId: institution.id, name: "STUDENT", isSystem: true }, select: { id: true } }),
        prisma.role.create({ data: { institutionId: institution.id, name: "FACULTY", isSystem: true }, select: { id: true } }),
      ]);
      await Promise.all([
        prisma.userRole.create({ data: { userId: tpo.id, roleId: placementRole.id } }),
        prisma.userRole.create({ data: { userId: candidate.id, roleId: studentRole.id } }),
        prisma.userRole.create({ data: { userId: coordinator.id, roleId: facultyRole.id } }),
      ]);

      const campus = await prisma.campus.create({
        data: { institutionId: institution.id, name: `Season campus ${suffix}`, code: `SC-${suffix.slice(0, 10)}` },
      });
      const department = await prisma.department.create({
        data: { institutionId: institution.id, campusId: campus.id, name: `Season department ${suffix}`, code: `SD-${suffix.slice(0, 10)}` },
      });
      const program = await prisma.program.create({
        data: { institutionId: institution.id, departmentId: department.id, name: `Season programme ${suffix}`, code: `SP-${suffix.slice(0, 10)}`, level: "UG", durationYears: 4 },
      });
      const academicYear = await prisma.academicYear.create({
        data: {
          institutionId: institution.id, name: `Season year ${suffix}`,
          startDate: new Date("2026-04-01T00:00:00.000Z"),
          endDate: new Date("2027-03-31T00:00:00.000Z"),
        },
      });
      const batch = await prisma.batch.create({
        data: {
          institutionId: institution.id, programId: program.id,
          name: `Season batch ${suffix}`, code: `SB-${suffix.slice(0, 10)}`,
          admissionYear: 2023, completionYear: 2027,
        },
      });
      await Promise.all([
        prisma.studentEnrollment.create({
          data: {
            institutionId: institution.id, userId: candidate.id, programId: program.id,
            academicYearId: academicYear.id, batchId: batch.id, status: "ACTIVE",
          },
        }),
        prisma.placementAcademicSnapshot.create({
          data: { institutionId: institution.id, studentId: candidate.id, cgpa: 7.5, backlogCount: 0, academicStatus: "GOOD", graduationEligible: true },
        }),
        prisma.departmentAccess.create({
          data: { userId: coordinator.id, departmentId: department.id, scope: "FACULTY" },
        }),
      ]);

      const tpoActor = {
        id: tpo.id, institutionId: institution.id, email: tpo.email,
        roles: ["PLACEMENT"], permissions: ["placements.read", "placements.manage"],
      };
      const candidateActor = {
        id: candidate.id, institutionId: institution.id, email: candidate.email,
        roles: ["STUDENT"], permissions: ["placements.read", "placements.apply"],
      };
      const coordinatorActor = {
        id: coordinator.id, institutionId: institution.id, email: coordinator.email,
        roles: ["FACULTY"], permissions: ["placements.read"],
      };

      const registrationDeadline = new Date(Date.now() + 7 * 24 * 60 * 60_000).toISOString();
      const applicationDeadline = new Date(Date.now() + 14 * 24 * 60 * 60_000).toISOString();
      const season = await createPlacementSeason(institution.id, tpoActor, {
        name: `Placement Season Alpha ${suffix}`,
        code: `ALPHA-${suffix.slice(0, 12)}`,
        academicYearId: academicYear.id,
        batchIds: [batch.id],
        tpoUserId: tpo.id,
        registrationDeadline,
        applicationDeadline,
        policy: { minCgpa: 6.5, requirePlacementUndertaking: true, allowStudentWithdrawal: false },
      });
      assert.equal(season.batchLinks.length, 1);
      const initialPolicies = await listPlacementSeasonPolicies(institution.id, tpoActor, season.id);
      assert.equal(initialPolicies[0]?.version, 1);

      const revision = await createPlacementSeasonPolicyRevision(institution.id, tpoActor, season.id, {
        policy: { minCgpa: 8.0, maxActiveApplications: 3 },
        changeReason: "Raise CGPA requirement for this season",
      });
      assert.equal(revision.version, 2);
      const policies = await listPlacementSeasonPolicies(institution.id, tpoActor, season.id);
      assert.deepEqual(policies.map((item) => item.version), [2, 1]);

      const hiddenSeason = await createPlacementSeason(institution.id, tpoActor, {
        name: `Placement Season Beta ${suffix}`,
        code: `BETA-${suffix.slice(0, 12)}`,
        academicYearId: academicYear.id,
        batchIds: [batch.id],
        registrationDeadline,
        applicationDeadline,
      });
      assert.notEqual(hiddenSeason.id, season.id);

      const coordinatorAssignment = await assignPlacementSeasonCoordinator(institution.id, tpoActor, season.id, {
        userId: coordinator.id,
        role: "DEPARTMENT_COORDINATOR",
        campusId: campus.id,
        departmentId: department.id,
      });
      assert.equal(coordinatorAssignment.departmentId, department.id);

      const visibleSeasons = await listPlacementSeasons(institution.id, coordinatorActor, { search: "Placement Season" });
      assert.deepEqual(visibleSeasons.map((item) => item.id), [season.id],
        "search results must not overwrite the coordinator's season scope");

      const openedSeason = await transitionPlacementSeason(institution.id, tpoActor, season.id, "REGISTRATION_OPEN");
      assert.equal(openedSeason?.status, "REGISTRATION_OPEN");

      const openForStudent = await listOpenPlacementSeasonsForStudent(institution.id, candidateActor);
      assert.equal(openForStudent.length, 1);
      assert.equal(openForStudent[0]?.requiresUndertaking, true);
      await assert.rejects(
        registerStudentForPlacementSeason(institution.id, candidateActor, season.id, { consentAccepted: false }),
        /consent/i,
      );
      await assert.rejects(
        registerStudentForPlacementSeason(institution.id, candidateActor, season.id, { consentAccepted: true }),
        /undertaking/i,
      );
      const studentRegistration = await registerStudentForPlacementSeason(
        institution.id, candidateActor, season.id,
        { consentAccepted: true, undertakingAccepted: true },
      );
      assert.equal(studentRegistration.status, "PENDING");
      const studentRegistrationHistory = await listMyPlacementSeasonRegistrations(institution.id, candidateActor);
      assert.equal(studentRegistrationHistory.length, 1);
      assert.equal(studentRegistrationHistory[0]?.seasonId, season.id);
      assert.ok(studentRegistrationHistory[0]?.profileSnapshot);
      const reviewedRegistration = await reviewPlacementSeasonRegistration(
        institution.id, tpoActor, season.id, candidate.id,
        { status: "VERIFIED", reason: "Student identity, academic cohort and placement undertaking were reviewed." },
      );
      assert.equal(reviewedRegistration?.status, "VERIFIED");
      const verifiedRegistrationHistory = await listMyPlacementSeasonRegistrations(institution.id, candidateActor);
      assert.equal(verifiedRegistrationHistory[0]?.status, "VERIFIED");
      await assert.rejects(
        transitionPlacementSeason(institution.id, tpoActor, hiddenSeason.id, "REGISTRATION_OPEN"),
        /Assign a TPO|at least one eligible batch|registration deadline/i,
      );

      const company = await prisma.placementCompany.create({
        data: { institutionId: institution.id, name: `Season employer ${suffix}`, createdById: tpo.id },
        select: { id: true, name: true },
      });
      const drive = await createPlacementDrive(institution.id, tpoActor, {
        companyId: company.id,
        seasonId: season.id,
        campusId: campus.id,
        title: "Season-governed Software Engineer",
        applicationDeadline,
      });
      assert.equal(drive.seasonId, season.id);
      assert.deepEqual(drive.eligibleBatches, [batch.id],
        "a drive inherits its season's eligible batch cohort when no narrower cohort is supplied");

      await transitionPlacementDrive(institution.id, tpoActor, drive.id, "PUBLISHED");
      await transitionPlacementDrive(institution.id, tpoActor, drive.id, "APPLICATION_OPEN");

      const seasonMetrics = await placementMetrics(institution.id, tpoActor, { seasonId: season.id });
      assert.equal(seasonMetrics.seasonId, season.id);
      assert.equal(seasonMetrics.seasonName, season.name);
      assert.equal(seasonMetrics.drives, 1);
      assert.equal(seasonMetrics.companies, 1);
      assert.equal(seasonMetrics.activeStudents, 1);
      assert.equal(seasonMetrics.placementDenominator, "SEASON_BATCH_ACTIVE_ENROLLMENTS");

      const eligibility = await checkDriveEligibility(institution.id, candidateActor, drive.id);
      assert.equal(eligibility.eligible, false);
      assert.ok(eligibility.policyVersion.includes(":v2;"));
      assert.ok(eligibility.sourceVersion);
      assert.ok(eligibility.failedConditions.some((item) => item.key === "cgpa" && /8.00/.test(item.explanation || "")));
      assert.equal(eligibility.overrideApplied, false);

      await assert.rejects(
        createPlacementEligibilityOverride(institution.id, coordinatorActor, drive.id, candidate.id, "Department requests an exception."),
        /override authority/i,
        "department read-only staff cannot approve eligibility overrides",
      );
      const exception = await createPlacementEligibilityOverride(
        institution.id, tpoActor, drive.id, candidate.id,
        "Approved by the placement committee after verifying equivalent academic evidence.",
      );
      assert.equal(exception.eligibility.eligible, true);
      assert.equal(exception.eligibility.overrideApplied, true);
      assert.ok(exception.eligibility.criteriaEvaluated.some((item) => item.key === "manual_override"));

      const history = await listPlacementEligibilityDecisions(institution.id, tpoActor, drive.id, candidate.id);
      assert.equal(history.decisions.length, 1, "same policy and same student source snapshot are upserted idempotently");
      assert.equal(history.decisions[0]?.eligible, true);
      assert.equal(history.overrides.length, 1);
      assert.equal(history.overrides[0]?.revokedAt, null);

      await prisma.placementAcademicSnapshot.update({
        where: { studentId: candidate.id },
        data: { cgpa: 6.0 },
      });
      const changedSourceEvaluation = await checkDriveEligibility(institution.id, candidateActor, drive.id);
      assert.notEqual(changedSourceEvaluation.sourceVersion, exception.eligibility.sourceVersion,
        "a material academic source change must create a new eligibility decision version");
      assert.equal(changedSourceEvaluation.eligible, false);
      assert.equal(changedSourceEvaluation.overrideApplied, false,
        "an override for an earlier academic snapshot must not carry forward silently");

      const revoked = await revokePlacementEligibilityOverride(
        institution.id, tpoActor, exception.override.id,
        "Academic source evidence was updated and the temporary exception is no longer required.",
      );
      assert.equal(revoked.eligibility.eligible, false);
      assert.equal(revoked.eligibility.overrideApplied, false);
      const afterRevocation = await listPlacementEligibilityDecisions(institution.id, tpoActor, drive.id, candidate.id);
      assert.equal(afterRevocation.decisions.length, 2, "changed academic source snapshots are preserved separately");
      assert.ok(afterRevocation.overrides[0]?.revokedAt);

      const application = await prisma.application.create({
        data: {
          institutionId: institution.id,
          studentId: candidate.id,
          opportunityId: drive.opportunityId!,
          placementDriveId: drive.id,
          status: "APPLICATION_SUBMITTED",
        },
        select: { id: true },
      });
      await assert.rejects(
        withdrawOwnPlacementApplication(
          institution.id, candidateActor, application.id,
          "I no longer want to continue this recruitment process.",
        ),
        /season policy does not allow direct student withdrawal/i,
        "season policy must control student application withdrawal",
      );
    } finally {
      await prisma.domainEventOutbox.deleteMany({ where: { institutionId: institution.id } });
      await prisma.placementDrive.deleteMany({ where: { institutionId: institution.id } });
      await prisma.placementCompany.deleteMany({ where: { institutionId: institution.id } });
      await prisma.placementSeason.deleteMany({ where: { institutionId: institution.id } });
      await prisma.opportunity.deleteMany({ where: { institutionId: institution.id } });
      await prisma.institution.delete({ where: { id: institution.id } });
    }
  },
);
