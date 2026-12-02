import {authedFetch} from "./auth";
interface Envelope<T>{success:boolean;data:T}
interface PageEnvelope<T>{success:boolean;data:T[];meta:{page:number;pageSize:number;total:number;totalPages:number}}
export interface ExitChecklistItem{id:string;title:string;department:string|null;isRequired:boolean;status:string;note:string|null;assignedTo?:{firstName:string;lastName:string}|null}
export interface EmployeeExitCase{
 id:string;caseNumber:string;separationType:string;noticeDate:string;proposedLastWorkingDate:string;
 approvedLastWorkingDate:string|null;reason:string;status:string;reviewNote:string|null;
 grossSettlement:string|number;unpaidSalary:string|number;leaveEncashment:string|number;gratuityAmount:string|number;
 bonusAmount:string|number;otherSettlement:string|number;deductions:string|number;recoveries:string|number;
 netSettlement:string|number;settlementCurrency:string;settlementPaidAt:string|null;settlementPaymentReference:string|null;
 relievingCertificateReference:string|null;experienceCertificateReference:string|null;
 employeeProfile?:{id:string;employeeCode:string;designation:string;status:string;user:{firstName:string;lastName:string;email?:string};department?:{name:string}|null};
 checklist?:ExitChecklistItem[];
}
export interface PageResult<T>{items:T[];total:number;page:number;pageSize:number;totalPages:number}
function result<T>(r:PageEnvelope<T>):PageResult<T>{return {items:r.data,...r.meta}}
export async function listMyExitCases(){return result(await authedFetch<PageEnvelope<EmployeeExitCase>>("/hr/exit/me?page=1&pageSize=100"))}
export async function listExitCases(status?:string){const q=new URLSearchParams({page:"1",pageSize:"100"});if(status)q.set("status",status);return result(await authedFetch<PageEnvelope<EmployeeExitCase>>("/hr/exit?"+q.toString()))}
export async function createExitCase(input:{separationType:string;noticeDate:string;proposedLastWorkingDate:string;reason:string}){return (await authedFetch<Envelope<EmployeeExitCase>>("/hr/exit",{method:"POST",body:JSON.stringify(input)})).data}
export async function startExitReview(id:string){return (await authedFetch<Envelope<EmployeeExitCase>>("/hr/exit/"+id+"/start-review",{method:"POST",body:JSON.stringify({})})).data}
export async function reviewExitCase(id:string,input:{status:"CLEARANCE_PENDING"|"REJECTED";approvedLastWorkingDate?:string;reviewNote?:string}){return (await authedFetch<Envelope<EmployeeExitCase>>("/hr/exit/"+id+"/review",{method:"PATCH",body:JSON.stringify(input)})).data}
export async function addExitClearance(id:string,input:{title:string;department?:string;isRequired:boolean;note?:string}){return (await authedFetch<Envelope<ExitChecklistItem>>("/hr/exit/"+id+"/clearance",{method:"POST",body:JSON.stringify(input)})).data}
export async function updateExitClearance(id:string,input:{status:"CLEARED"|"WAIVED"|"PENDING";note?:string}){return (await authedFetch<Envelope<ExitChecklistItem>>("/hr/exit/clearance/"+id,{method:"PATCH",body:JSON.stringify(input)})).data}
export async function prepareExitSettlement(id:string,input:{unpaidSalary:number;leaveEncashment:number;gratuityAmount:number;bonusAmount:number;otherSettlement:number;deductions:number;recoveries:number;currency:string;settlementNote?:string}){return (await authedFetch<Envelope<EmployeeExitCase>>("/hr/exit/"+id+"/prepare-settlement",{method:"POST",body:JSON.stringify(input)})).data}
export async function recordExitSettlementPaid(id:string,input:{paymentReference:string;relievingCertificateReference:string;experienceCertificateReference:string}){return (await authedFetch<Envelope<EmployeeExitCase>>("/hr/exit/"+id+"/record-paid",{method:"POST",body:JSON.stringify(input)})).data}
