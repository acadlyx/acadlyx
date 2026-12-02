import test from "node:test";
import assert from "node:assert/strict";
import {
  canTransitionBudget, isIndependentBudgetActivator, isIndependentBudgetApprover,
  validateBudgetAllocations,
} from "../services/budget.domain";

test("budget allocations use exact paise and reserve limits",()=>{
  assert.deepEqual(validateBudgetAllocations([
    {accountId:"a",allocatedAmount:"100.10",reserveAmount:"10.10"},
    {accountId:"b",allocatedAmount:"50",reserveAmount:"5"},
  ]),{allocatedTotal:"150.10",reserveTotal:"15.10"});
  assert.throws(()=>validateBudgetAllocations([{accountId:"a",allocatedAmount:"0"}]),/greater than zero/);
  assert.throws(()=>validateBudgetAllocations([{accountId:"a",allocatedAmount:"10",reserveAmount:"11"}]),/cannot exceed/);
  assert.throws(()=>validateBudgetAllocations([{accountId:"a",allocatedAmount:"1.001"}]),/at most two fraction digits/);
  assert.throws(()=>validateBudgetAllocations([{accountId:"a",allocatedAmount:"1"},{accountId:"a",allocatedAmount:"2"}]),/only once/);
});
test("budget approval lifecycle permits only controlled state changes",()=>{
  assert.equal(canTransitionBudget("DRAFT","PENDING_APPROVAL"),true);
  assert.equal(canTransitionBudget("PENDING_APPROVAL","APPROVED"),true);
  assert.equal(canTransitionBudget("PENDING_APPROVAL","RETURNED"),true);
  assert.equal(canTransitionBudget("RETURNED","PENDING_APPROVAL"),true);
  assert.equal(canTransitionBudget("APPROVED","ACTIVE"),true);
  assert.equal(canTransitionBudget("ACTIVE","CLOSED"),true);
  assert.equal(canTransitionBudget("CLOSED","ACTIVE"),false);
  assert.equal(canTransitionBudget("DRAFT","ACTIVE"),false);
});
test("budget creator and submitter cannot approve; creator and approver cannot activate",()=>{
  assert.equal(isIndependentBudgetApprover("maker","submitter","approver"),true);
  assert.equal(isIndependentBudgetApprover("maker","submitter","maker"),false);
  assert.equal(isIndependentBudgetApprover("maker","submitter","submitter"),false);
  assert.equal(isIndependentBudgetActivator("maker","approver","activator"),true);
  assert.equal(isIndependentBudgetActivator("maker","approver","maker"),false);
  assert.equal(isIndependentBudgetActivator("maker","approver","approver"),false);
});
