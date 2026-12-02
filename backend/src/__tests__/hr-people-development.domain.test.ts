import test from "node:test";
import assert from "node:assert/strict";
import {
  canTransitionTraining,canTransitionEnrollment,canTransitionAppraisal,
  canTransitionAppraisalCycle,canTransitionWorkload,canTransitionBenefit,
  calculateWeightedAppraisalScore,
} from "../services/hrPeopleDevelopment.domain";

test("training programs and employee enrollments follow publish and completion lifecycles",()=>{
  assert.equal(canTransitionTraining("DRAFT","PUBLISHED"),true);
  assert.equal(canTransitionTraining("PUBLISHED","CLOSED"),true);
  assert.equal(canTransitionTraining("CLOSED","PUBLISHED"),false);
  assert.equal(canTransitionEnrollment("REGISTERED","ATTENDED"),true);
  assert.equal(canTransitionEnrollment("ATTENDED","COMPLETED"),true);
  assert.equal(canTransitionEnrollment("REGISTERED","COMPLETED"),false);
  assert.equal(canTransitionEnrollment("COMPLETED","ATTENDED"),false);
});
test("appraisal cycles and employee appraisals move through self, reviewer and acknowledgement",()=>{
  assert.equal(canTransitionAppraisalCycle("DRAFT","OPEN"),true);
  assert.equal(canTransitionAppraisalCycle("OPEN","CLOSED"),true);
  assert.equal(canTransitionAppraisalCycle("CLOSED","OPEN"),false);
  assert.equal(canTransitionAppraisal("DRAFT","SELF_SUBMITTED"),true);
  assert.equal(canTransitionAppraisal("SELF_SUBMITTED","REVIEWED"),true);
  assert.equal(canTransitionAppraisal("REVIEWED","ACKNOWLEDGED"),true);
  assert.equal(canTransitionAppraisal("DRAFT","REVIEWED"),false);
});
test("workload and benefit state changes are terminal once archived or terminated",()=>{
  assert.equal(canTransitionWorkload("DRAFT","APPROVED"),true);
  assert.equal(canTransitionWorkload("APPROVED","ARCHIVED"),true);
  assert.equal(canTransitionWorkload("ARCHIVED","APPROVED"),false);
  assert.equal(canTransitionBenefit("ACTIVE","EXPIRED"),true);
  assert.equal(canTransitionBenefit("ACTIVE","TERMINATED"),true);
  assert.equal(canTransitionBenefit("TERMINATED","ACTIVE"),false);
});
test("weighted appraisal score requires complete five-point KPI ratings totaling 100 percent",()=>{
  assert.equal(calculateWeightedAppraisalScore([{weightPercent:60,reviewerRating:4},{weightPercent:40,reviewerRating:5}]),86);
  assert.throws(()=>calculateWeightedAppraisalScore([{weightPercent:50,reviewerRating:4}]),/must total 100/);
  assert.throws(()=>calculateWeightedAppraisalScore([{weightPercent:100,reviewerRating:null}]),/requires a reviewer rating/);
});
