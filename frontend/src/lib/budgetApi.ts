import { authedFetch } from "./auth";

interface Envelope<T> { success:boolean; data:T; }
interface PageEnvelope<T> { success:boolean;data:T[];meta:{page:number;pageSize:number;total:number;totalPages:number}; }
export interface BudgetLine {
  id:string;accountId:string;allocatedAmount:string;reserveAmount:string;notes:string|null;
  actualAmount?:string;availableAmount?:string;availableAfterReserve?:string;utilizationPercent?:string;
  account:{id:string;code:string;name:string;accountType:string;normalBalance:string};
}
export interface Budget {
  id:string;fiscalYear:string;title:string;currency:string;startDate:string;endDate:string;
  status:"DRAFT"|"PENDING_APPROVAL"|"RETURNED"|"APPROVED"|"ACTIVE"|"CLOSED";
  notes:string|null;createdById:string;submittedById:string|null;approvedById:string|null;activatedById:string|null;
  createdBy?:{id:string;firstName:string;lastName:string};
  submittedBy?:{id:string;firstName:string;lastName:string}|null;
  approvedBy?:{id:string;firstName:string;lastName:string}|null;
  activatedBy?:{id:string;firstName:string;lastName:string}|null;
  totalAllocated?:string;totalReserve?:string;lines:BudgetLine[];
  totals?:{allocated:string;reserve:string;actual:string;available:string};
  _count?:{lines:number;events:number};
}
export interface BudgetEvent {
  id:string;fromStatus:string|null;toStatus:string;note:string|null;createdAt:string;
  changedBy:{id:string;firstName:string;lastName:string};
}
export interface BudgetDashboard {
  total:number;activeCount:number;activeAllocation:string;activeReserve:string;byStatus:Record<string,number>;
}
export type BudgetInput = {
  fiscalYear:string;title:string;currency:string;startDate:string;endDate:string;notes?:string;
  lines:Array<{accountId:string;allocatedAmount:string;reserveAmount:string;notes?:string}>;
}
export async function getBudgetDashboard() {
  return (await authedFetch<Envelope<BudgetDashboard>>("/budgets/dashboard")).data;
}
export async function listBudgets(filters:{status?:string;fiscalYear?:string}={}) {
  const query=new URLSearchParams({page:"1",pageSize:"100"});
  Object.entries(filters).forEach(([key,value])=>{if(value)query.set(key,value);});
  const result=await authedFetch<PageEnvelope<Budget>>("/budgets?"+query.toString());
  return {items:result.data,...result.meta};
}
export async function getBudgetDetails(id:string) {
  return (await authedFetch<Envelope<Budget>>("/budgets/"+id)).data;
}
export async function createBudget(input:BudgetInput) {
  return (await authedFetch<Envelope<Budget>>("/budgets",{method:"POST",body:JSON.stringify(input)})).data;
}
async function budgetAction(id:string,action:string,note:string) {
  return (await authedFetch<Envelope<Budget>>("/budgets/"+id+"/"+action,{method:"POST",body:JSON.stringify({note})})).data;
}
export const submitBudget=(id:string,note:string)=>budgetAction(id,"submit",note);
export const activateBudget=(id:string,note:string)=>budgetAction(id,"activate",note);
export const closeBudget=(id:string,note:string)=>budgetAction(id,"close",note);
export async function reviewBudget(id:string,decision:"APPROVED"|"RETURNED",note:string) {
  return (await authedFetch<Envelope<Budget>>("/budgets/"+id+"/review",{method:"POST",body:JSON.stringify({decision,note})})).data;
}
export async function listBudgetEvents(id:string) {
  return (await authedFetch<PageEnvelope<BudgetEvent>>("/budgets/"+id+"/events?page=1&pageSize=100")).data;
}
