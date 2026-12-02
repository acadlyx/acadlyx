import { authedFetch } from "./auth";

interface Envelope<T> { success: boolean; data: T; }
interface PageEnvelope<T> { success: boolean; data: T[]; meta: { page: number; pageSize: number; total: number; totalPages: number }; }
export interface EmployeeExpenseClaim {
  id: string; claimNumber: string; category: string; merchantName: string | null; description: string;
  incurredOn: string; currency: string; requestedAmount: string | number; approvedAmount: string | number | null;
  status: "DRAFT" | "SUBMITTED" | "APPROVED" | "REJECTED" | "PAID" | "VOID";
  submittedAt: string | null; reviewedAt: string | null; reviewNote: string | null;
  paidAt: string | null; paymentReference: string | null;
  employeeProfile?: { id: string; employeeCode: string; designation: string; user: { firstName: string; lastName: string }; department?: { name: string } | null };
  events?: Array<{ fromStatus: string | null; toStatus: string; note: string | null; createdAt: string }>;
}
export interface EmployeeAdvanceRequest {
  id: string; advanceNumber: string; purpose: string; currency: string;
  requestedAmount: string | number; approvedAmount: string | number | null;
  disbursedAmount: string | number | null; repaidAmount: string | number; outstandingAmount: string | number;
  status: "PENDING" | "APPROVED" | "REJECTED" | "DISBURSED" | "PARTIALLY_REPAID" | "SETTLED" | "VOID";
  requestedAt: string; approvedAt: string | null; approvalNote: string | null;
  disbursedAt: string | null; disbursementReference: string | null;
  employeeProfile?: { id: string; employeeCode: string; designation: string; user: { firstName: string; lastName: string }; department?: { name: string } | null };
  repayments?: Array<{ id: string; amount: string | number; repaymentDate: string; method: string; reference: string | null; note: string | null }>;
}
export interface PageResult<T> { items: T[]; total: number; page: number; pageSize: number; totalPages: number; }
function pageResult<T>(result: PageEnvelope<T>): PageResult<T> {
  return { items: result.data, ...result.meta };
}
function query(params: Record<string,string | number | undefined>) {
  const value = new URLSearchParams();
  for (const [key,item] of Object.entries(params)) if(item!==undefined && item!=="") value.set(key,String(item));
  return value.toString();
}
export async function listMyExpenseClaims(): Promise<PageResult<EmployeeExpenseClaim>> {
  return pageResult(await authedFetch<PageEnvelope<EmployeeExpenseClaim>>("/hr/expenses-advances/expenses/me?page=1&pageSize=100"));
}
export async function listExpenseClaims(status?: string): Promise<PageResult<EmployeeExpenseClaim>> {
  return pageResult(await authedFetch<PageEnvelope<EmployeeExpenseClaim>>("/hr/expenses-advances/expenses?"+query({page:1,pageSize:100,status})));
}
export async function createExpenseClaim(input: {
  category: string; merchantName?: string; description: string; incurredOn: string; currency: string; requestedAmount: number;
}): Promise<EmployeeExpenseClaim> {
  return (await authedFetch<Envelope<EmployeeExpenseClaim>>("/hr/expenses-advances/expenses", {
    method:"POST",body:JSON.stringify(input),
  })).data;
}
export async function submitExpenseClaim(id:string,note?:string):Promise<EmployeeExpenseClaim>{
  return (await authedFetch<Envelope<EmployeeExpenseClaim>>("/hr/expenses-advances/expenses/"+id+"/submit",{
    method:"POST",body:JSON.stringify({note}),
  })).data;
}
export async function reviewExpenseClaim(id:string,input:{status:"APPROVED"|"REJECTED";approvedAmount?:number;reviewNote?:string}):Promise<EmployeeExpenseClaim>{
  return (await authedFetch<Envelope<EmployeeExpenseClaim>>("/hr/expenses-advances/expenses/"+id+"/review",{
    method:"PATCH",body:JSON.stringify(input),
  })).data;
}
export async function markExpenseClaimPaid(id:string,paymentReference:string):Promise<EmployeeExpenseClaim>{
  return (await authedFetch<Envelope<EmployeeExpenseClaim>>("/hr/expenses-advances/expenses/"+id+"/mark-paid",{
    method:"POST",body:JSON.stringify({paymentReference}),
  })).data;
}
export async function listMyAdvanceRequests():Promise<PageResult<EmployeeAdvanceRequest>>{
  return pageResult(await authedFetch<PageEnvelope<EmployeeAdvanceRequest>>("/hr/expenses-advances/advances/me?page=1&pageSize=100"));
}
export async function listAdvanceRequests(status?:string):Promise<PageResult<EmployeeAdvanceRequest>>{
  return pageResult(await authedFetch<PageEnvelope<EmployeeAdvanceRequest>>("/hr/expenses-advances/advances?"+query({page:1,pageSize:100,status})));
}
export async function createAdvanceRequest(input:{purpose:string;currency:string;requestedAmount:number}):Promise<EmployeeAdvanceRequest>{
  return (await authedFetch<Envelope<EmployeeAdvanceRequest>>("/hr/expenses-advances/advances",{method:"POST",body:JSON.stringify(input)})).data;
}
export async function reviewAdvanceRequest(id:string,input:{status:"APPROVED"|"REJECTED";approvedAmount?:number;approvalNote?:string}):Promise<EmployeeAdvanceRequest>{
  return (await authedFetch<Envelope<EmployeeAdvanceRequest>>("/hr/expenses-advances/advances/"+id+"/review",{method:"PATCH",body:JSON.stringify(input)})).data;
}
export async function disburseAdvance(id:string,disbursementReference:string):Promise<EmployeeAdvanceRequest>{
  return (await authedFetch<Envelope<EmployeeAdvanceRequest>>("/hr/expenses-advances/advances/"+id+"/disburse",{method:"POST",body:JSON.stringify({disbursementReference})})).data;
}
export async function recordAdvanceRepayment(id:string,input:{amount:number;repaymentDate:string;method:"BANK_TRANSFER"|"PAYROLL_DEDUCTION"|"CASH"|"OTHER";reference?:string;note?:string}){
  return (await authedFetch<Envelope<{repayment:unknown;advance:EmployeeAdvanceRequest}>>("/hr/expenses-advances/advances/"+id+"/repayments",{method:"POST",body:JSON.stringify(input)})).data;
}
export async function listAdvanceRepayments(id:string){
  return pageResult(await authedFetch<PageEnvelope<{id:string;amount:string|number;repaymentDate:string;method:string;reference:string|null;note:string|null;recordedBy:{firstName:string;lastName:string}}>>(
    "/hr/expenses-advances/advances/"+id+"/repayments?page=1&pageSize=100",
  ));
}
