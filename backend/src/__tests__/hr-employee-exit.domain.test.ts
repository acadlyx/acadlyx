import test from "node:test";
import assert from "node:assert/strict";
import {allRequiredClearanceComplete,calculateFinalSettlement,canTransitionExit} from "../services/hrEmployeeExit.domain";
test("exit cases follow review, clearance and settlement states",()=>{
 assert.equal(canTransitionExit("SUBMITTED","IN_REVIEW"),true);
 assert.equal(canTransitionExit("IN_REVIEW","CLEARANCE_PENDING"),true);
 assert.equal(canTransitionExit("CLEARANCE_PENDING","SETTLEMENT_PENDING"),true);
 assert.equal(canTransitionExit("SETTLEMENT_PENDING","COMPLETED"),true);
 assert.equal(canTransitionExit("SUBMITTED","COMPLETED"),false);
 assert.equal(canTransitionExit("COMPLETED","CANCELLED"),false);
});
test("required clearances block settlement until cleared or waived",()=>{
 assert.equal(allRequiredClearanceComplete([{isRequired:true,status:"CLEARED"},{isRequired:false,status:"PENDING"}]),true);
 assert.equal(allRequiredClearanceComplete([{isRequired:true,status:"PENDING"}]),false);
 assert.equal(allRequiredClearanceComplete([]),true);
});
test("final settlement adds credits and subtracts deductions and recoveries",()=>{
 assert.deepEqual(calculateFinalSettlement({unpaidSalary:10000,leaveEncashment:5000,gratuityAmount:2000,bonusAmount:1000,otherSettlement:500,deductions:1000,recoveries:1500}),{grossSettlement:18500,netSettlement:16000});
 assert.throws(()=>calculateFinalSettlement({unpaidSalary:100,leaveEncashment:0,gratuityAmount:0,bonusAmount:0,otherSettlement:0,deductions:70,recoveries:40}),/cannot exceed/);
 assert.throws(()=>calculateFinalSettlement({unpaidSalary:-1,leaveEncashment:0,gratuityAmount:0,bonusAmount:0,otherSettlement:0,deductions:0,recoveries:0}),/zero or greater/);
});
