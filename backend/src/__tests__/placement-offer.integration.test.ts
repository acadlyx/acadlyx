import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";

import { prisma } from "../lib/prisma";
import { drainDomainEventOutbox } from "../services/domainEvent.service";
import "../services/placementAutomation.service";
import {
  applyToDrive,
  createPlacementOffer,
  createPlacementResume,
  getMyPlacementCalendar,
  listPlacementOffers,
  listApplications,
  listPlacementApplicationTimeline,
  placementMetrics,
  placementProfile,
  transitionPlacementOffer,
  verifyPlacementJoining,
  withdrawOwnPlacementApplication,
} from "../services/placement.service";

async function createActiveEnrollment(institutionId: string, userId: string, suffix: string) {
  const campus = await prisma.campus.create({
    data: { institutionId, name: `Offer campus ${suffix}`, code: `OC-${suffix.slice(0, 8)}` },
  });
  const department = await prisma.department.create({
    data: { institutionId, campusId: campus.id, name: `Offer department ${suffix}`, code: `OD-${suffix.slice(0, 8)}` },
  });
  const program = await prisma.program.create({
    data: { institutionId, departmentId: department.id, name: `Offer programme ${suffix}`, code: `OP-${suffix.slice(0, 8)}`, level: "UG", durationYears: 4 },
  });
  const academicYear = await prisma.academicYear.create({
    data: { institutionId, name: `Offer year ${suffix.slice(0, 12)}`, startDate: new Date("2026-04-01T00:00:00.000Z"), endDate: new Date("2027-03-31T00:00:00.000Z") },
  });
  const batch = await prisma.batch.create({
    data: { institutionId, programId: program.id, name: `Offer batch ${suffix.slice(0, 12)}`, code: `OB-${suffix.slice(0, 8)}`, admissionYear: 2023, completionYear: 2027 },
  });
  return prisma.studentEnrollment.create({
    data: { institutionId, userId, programId: program.id, academicYearId: academicYear.id, batchId: batch.id, status: "ACTIVE" },
  });
}

test(
  "selected application issues one private offer notification, calendar deadline and joining history",
  { skip: process.env.RUN_POSTGRES_INTEGRATION !== "1" || !process.env.DATABASE_URL },
  async () => {
    const suffix = randomUUID().replaceAll("-", "");
    const institution = await prisma.institution.create({
      data: { name: "Placement offer integration test", slug: `placement-offer-${suffix}` },
      select: { id: true },
    });

    try {
      const [staff, candidate, other] = await Promise.all([
        prisma.user.create({
          data: {
            institutionId: institution.id, email: `offer-staff-${suffix}@example.test`,
            idNumber: `OS-${suffix}`, passwordHash: "integration-test-only",
            firstName: "Offer", lastName: "Staff",
          },
          select: { id: true, email: true },
        }),
        prisma.user.create({
          data: {
            institutionId: institution.id, email: `offer-candidate-${suffix}@example.test`,
            idNumber: `OC-${suffix}`, passwordHash: "integration-test-only",
            firstName: "Selected", lastName: "Candidate",
          },
          select: { id: true, email: true },
        }),
        prisma.user.create({
          data: {
            institutionId: institution.id, email: `offer-other-${suffix}@example.test`,
            idNumber: `OO-${suffix}`, passwordHash: "integration-test-only",
            firstName: "Other", lastName: "Student",
          },
          select: { id: true, email: true },
        }),
      ]);

      const [placementRole, studentRole] = await Promise.all([
        prisma.role.create({ data: { institutionId: institution.id, name: "PLACEMENT", isSystem: true }, select: { id: true } }),
        prisma.role.create({ data: { institutionId: institution.id, name: "STUDENT", isSystem: true }, select: { id: true } }),
      ]);
      await Promise.all([
        prisma.userRole.create({ data: { userId: staff.id, roleId: placementRole.id } }),
        prisma.userRole.create({ data: { userId: candidate.id, roleId: studentRole.id } }),
        prisma.userRole.create({ data: { userId: other.id, roleId: studentRole.id } }),
        createActiveEnrollment(institution.id, candidate.id, `candidate-${suffix}`),
        createActiveEnrollment(institution.id, other.id, `other-${suffix}`),
      ]);

      const company = await prisma.placementCompany.create({
        data: { institutionId: institution.id, name: `Offer company ${suffix}`, createdById: staff.id },
        select: { id: true, name: true },
      });
      const opportunity = await prisma.opportunity.create({
        data: {
          institutionId: institution.id, title: "Software Engineer",
          organization: company.name, description: "Offer lifecycle integration fixture.",
        },
        select: { id: true },
      });
      const drive = await prisma.placementDrive.create({
        data: {
          institutionId: institution.id, companyId: company.id, opportunityId: opportunity.id,
          title: "Software Engineer Drive", status: "OFFERED",
        },
        select: { id: true },
      });
      const application = await prisma.application.create({
        data: {
          institutionId: institution.id, studentId: candidate.id,
          opportunityId: opportunity.id, placementDriveId: drive.id, status: "SELECTED",
        },
        select: { id: true },
      });
      const staffActor = {
        id: staff.id, institutionId: institution.id, email: staff.email,
        roles: ["PLACEMENT"], permissions: ["placements.manage", "placements.read"],
      };
      const candidateActor = {
        id: candidate.id, institutionId: institution.id, email: candidate.email,
        roles: ["STUDENT"], permissions: ["placements.read", "placements.apply"],
      };
      const otherActor = {
        id: other.id, institutionId: institution.id, email: other.email,
        roles: ["STUDENT"], permissions: ["placements.read", "placements.apply"],
      };

      const resumeAsset = await prisma.fileAsset.create({
        data: {
          institutionId: institution.id,
          ownerId: candidate.id,
          provider: "cloudinary",
          publicId: `resume-${suffix}`,
          url: "https://storage.example.test/private/resume.pdf",
          resourceType: "raw",
          size: 2048,
          mimeType: "application/pdf",
          folder: `acadlyx/${institution.id}/placements/${candidate.id}`,
          module: "placements",
          referenceId: candidate.id,
          originalName: "Candidate Resume.pdf",
          visibility: "private",
        },
        select: { id: true },
      });
      const resume = await createPlacementResume(institution.id, candidateActor, {
        fileAssetId: resumeAsset.id,
      });
      assert.equal(resume.fileAssetId, resumeAsset.id);
      assert.equal(resume.fileName, "Candidate Resume.pdf");
      const [candidateProfile, otherProfile] = await Promise.all([
        placementProfile(institution.id, candidateActor),
        placementProfile(institution.id, otherActor),
      ]);
      assert.equal(candidateProfile.resumes.length, 1);
      assert.equal(otherProfile.resumes.length, 0, "another student's private resume must not be returned");

      const applicationOpportunity = await prisma.opportunity.create({
        data: {
          institutionId: institution.id,
          title: "Application resume snapshot role",
          organization: company.name,
          description: "Application submission should bind the current private resume.",
        },
        select: { id: true },
      });
      const applicationDrive = await prisma.placementDrive.create({
        data: {
          institutionId: institution.id,
          companyId: company.id,
          opportunityId: applicationOpportunity.id,
          title: "Application resume snapshot drive",
          status: "APPLICATION_OPEN",
        },
        select: { id: true },
      });
      const submittedApplication = await applyToDrive(institution.id, candidateActor, applicationDrive.id);
      assert.equal(submittedApplication.placementResumeId, resume.id,
        "the application must snapshot the resume version current at submit time");

      const legacyDrive = await prisma.placementDrive.create({
        data: { institutionId: institution.id, companyId: company.id, title: "Legacy drive without opportunity", status: "APPLICATION_OPEN" },
        select: { id: true },
      });
      const legacyApplication = await applyToDrive(institution.id, candidateActor, legacyDrive.id);
      assert.ok(legacyApplication.id);
      const repairedLegacyDrive = await prisma.placementDrive.findFirst({
        where: { id: legacyDrive.id, institutionId: institution.id },
        select: { opportunityId: true },
      });
      assert.ok(repairedLegacyDrive?.opportunityId, "legacy drive must retain its canonical synthetic opportunity link");
      assert.equal(await prisma.opportunity.count({
        where: { institutionId: institution.id, title: "Drive:" + legacyDrive.id },
      }), 1, "a legacy drive must not accumulate duplicate synthetic opportunities");
      await assert.rejects(
        applyToDrive(institution.id, candidateActor, legacyDrive.id),
        /already applied/i,
      );
      assert.equal(await prisma.opportunity.count({
        where: { institutionId: institution.id, title: "Drive:" + legacyDrive.id },
      }), 1, "repeated submissions must not create another legacy opportunity");
      const [listedApplication, submissionTimeline] = await Promise.all([
        listApplications(institution.id, candidateActor),
        listPlacementApplicationTimeline(institution.id, candidateActor, submittedApplication.id),
      ]);
      assert.equal(listedApplication.find((item) => item.id === submittedApplication.id)?.placementResume?.id, resume.id);
      assert.ok(submissionTimeline.some((event) => event.eventType === "APPLICATION_SUBMITTED"));
      const withdrawnApplication = await withdrawOwnPlacementApplication(
        institution.id, candidateActor, submittedApplication.id,
        "I accepted another opportunity and no longer wish to continue this application.",
      );
      assert.equal(withdrawnApplication?.status, "WITHDRAWN");
      const withdrawnTimeline = await listPlacementApplicationTimeline(institution.id, candidateActor, submittedApplication.id);
      assert.ok(withdrawnTimeline.some((event) => event.eventType === "STUDENT_WITHDRAWAL"));

      const offer = await createPlacementOffer(institution.id, staffActor, {
        applicationId: application.id,
        role: "Software Engineer",
        offerDate: "2030-01-01T00:00:00.000Z",
        responseDeadline: "2030-03-01T00:00:00.000Z",
        joiningDate: "2030-04-01T00:00:00.000Z",
        totalCtc: 1200000,
        currency: "INR",
        offerDocumentUrl: "https://private.example.test/offer-document.pdf",
      });
      await prisma.domainEventOutbox.updateMany({
        where: { institutionId: institution.id, processedAt: null },
        data: { createdAt: new Date("2000-01-01T00:00:00.000Z") },
      });
      await drainDomainEventOutbox(100);

      const notificationKey = `placement:offer:${offer.id}:issued:${candidate.id}`;
      const notifications = await prisma.notification.findMany({
        where: { institutionId: institution.id, userId: candidate.id, dedupeKey: notificationKey },
        select: { title: true, actionUrl: true, readAt: true },
      });
      assert.equal(notifications.length, 1);
      assert.equal(notifications[0].title, "You received a placement offer");
      assert.equal(notifications[0].actionUrl, "/student/placements");
      assert.equal(notifications[0].readAt, null);

      const [candidateOffers, otherOffers, calendar] = await Promise.all([
        listPlacementOffers(institution.id, candidateActor),
        listPlacementOffers(institution.id, otherActor),
        getMyPlacementCalendar(institution.id, candidateActor),
      ]);
      assert.equal(candidateOffers.length, 1);
      assert.equal(candidateOffers[0].id, offer.id);
      assert.equal(candidateOffers[0].offerDocumentUrl, "https://private.example.test/offer-document.pdf");
      assert.equal(otherOffers.length, 0, "another student must not see the offer or its document");
      assert.ok(calendar.some((item) => item.id === `offer-deadline:${offer.id}`), "response deadline must appear in the student's calendar");
      assert.ok(calendar.some((item) => item.id === `joining:${offer.id}`), "configured joining date must appear in the student's calendar");

      await transitionPlacementOffer(institution.id, candidateActor, offer.id, "ACCEPTED");
      const acceptedApplication = await prisma.application.findFirst({
        where: { id: application.id, institutionId: institution.id },
        select: { status: true },
      });
      assert.equal(acceptedApplication?.status, "ACCEPTED");

      await assert.rejects(
        transitionPlacementOffer(institution.id, staffActor, offer.id, "JOINED"),
        /only be marked JOINED after the joining verification workflow/i,
        "staff must not bypass the joining evidence workflow",
      );
      const unverifiedMetrics = await placementMetrics(institution.id, staffActor);
      assert.equal(unverifiedMetrics.joinedOffers, 0, "accepted offers are not counted as verified joining");
      assert.equal(unverifiedMetrics.placedStudents, 0, "an accepted offer is not a placed student");
      assert.equal(unverifiedMetrics.averagePackage, 0, "unverified offers are excluded from package statistics");

      await verifyPlacementJoining(institution.id, staffActor, offer.id, {
        status: "VERIFIED",
        actualJoiningDate: "2030-04-01T00:00:00.000Z",
        notes: "Verified by integration test",
      });
      await drainDomainEventOutbox(100);
      const [joinedOffer, joinedApplication] = await Promise.all([
        prisma.placementOffer.findFirst({ where: { id: offer.id, institutionId: institution.id }, select: { status: true, joiningStatus: true } }),
        prisma.application.findFirst({ where: { id: application.id, institutionId: institution.id }, select: { status: true } }),
      ]);
      assert.equal(joinedOffer?.status, "JOINED");
      assert.equal(joinedOffer?.joiningStatus, "VERIFIED");
      assert.equal(joinedApplication?.status, "JOINED");

      const verifiedMetrics = await placementMetrics(institution.id, staffActor);
      assert.equal(verifiedMetrics.joinedOffers, 1);
      assert.equal(verifiedMetrics.placedStudents, 1);
      assert.equal(verifiedMetrics.activeStudents, 2);
      assert.equal(verifiedMetrics.placementDenominator, "ACTIVE_ENROLLED_STUDENTS");
      assert.equal(verifiedMetrics.averagePackage, 1200000);
      assert.equal(verifiedMetrics.medianPackage, 1200000);
      assert.equal(verifiedMetrics.highestPackage, 1200000);

      await prisma.placementApplicationEvent.create({
        data: {
          institutionId: institution.id,
          applicationId: application.id,
          actorId: staff.id,
          eventType: "INTERNAL_REVIEW",
          fromStatus: null,
          toStatus: null,
          visibility: "INTERNAL",
          message: "Confidential placement committee note",
          metadata: { internalScore: 97 },
        },
      });
      const [studentTimeline, staffTimeline] = await Promise.all([
        listPlacementApplicationTimeline(institution.id, candidateActor, application.id),
        listPlacementApplicationTimeline(institution.id, staffActor, application.id),
      ]);
      assert.ok(studentTimeline.some((event) => event.eventType === "JOINING_VERIFIED"));
      assert.ok(studentTimeline.some((event) => event.toStatus === "OFFERED"));
      assert.equal(studentTimeline.some((event) => event.eventType === "INTERNAL_REVIEW"), false,
        "students cannot access internal recruiter/committee timeline events");
      assert.equal(studentTimeline.some((event) => "metadata" in event), false,
        "student timeline omits internal event metadata");
      assert.ok(staffTimeline.some((event) => event.eventType === "INTERNAL_REVIEW"),
        "authorised placement staff can inspect internal events");
    } finally {
      await prisma.domainEventOutbox.deleteMany({ where: { institutionId: institution.id } });
      await prisma.institution.delete({ where: { id: institution.id } });
    }
  },
);
