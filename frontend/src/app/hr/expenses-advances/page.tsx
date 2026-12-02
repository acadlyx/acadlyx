"use client";

import { useCallback,useEffect,useState } from "react";
import Link from "next/link";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { Button,Card,EmptyState,ErrorState,LoadingState,PageContainer,PageHeader } from "@/components/ui/AcadlyxDesignSystem";
import { getCurrentUser } from "@/lib/auth";
import {
  createAdvanceRequest,createExpenseClaim,disburseAdvance,EmployeeAdvanceRequest,EmployeeExpenseClaim,
  listAdvanceRequests,listExpenseClaims,listMyAdvanceRequests,listMyExpenseClaims,
  markExpenseClaimPaid,recordAdvanceRepayment,reviewAdvanceRequest,reviewExpenseClaim,submitExpenseClaim,
} from "@/lib/hrEmployeeFinanceApi";

const roles=["HR","FACULTY","INSTITUTION_ADMIN","CHAIRMAN","MANAGEMENT","DIRECTOR","DEAN","REGISTRAR","HOD","ACCOUNTS","ADMISSIONS","EXAMINATION","LIBRARIAN","PLACEMENT","IT"];
const tone:Record<string,string>={DRAFT:"bg-slate-100 text-slate-700",SUBMITTED:"bg-amber-50 text-amber-700",PENDING:"bg-amber-50 text-amber-700",APPROVED:"bg-emerald-50 text-emerald-700",PAID:"bg-emerald-50 text-emerald-700",DISBURSED:"bg-blue-50 text-blue-700",PARTIALLY_REPAID:"bg-amber-50 text-amber-700",SETTLED:"bg-emerald-50 text-emerald-700",REJECTED:"bg-rose-50 text-rose-700",VOID:"bg-slate-100 text-slate-500"};
const formatMoney=(amount:string|number,currency="INR")=>new Intl.NumberFormat(undefined,{style:"currency",currency}).format(Number(amount));
const showDate=(value:string)=>new Date(value).toLocaleDateString();

export default function HrEmployeeFinancePage(){
 const [claims,setClaims]=useState<EmployeeExpenseClaim[]>([]);
 const [advances,setAdvances]=useState<EmployeeAdvanceRequest[]>([]);
 const [permissions,setPermissions]=useState<string[]>([]);
 const [loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState("");
 const [expenseCategory,setExpenseCategory]=useState("TRAVEL"),[merchant,setMerchant]=useState(""),[description,setDescription]=useState(""),[incurredOn,setIncurredOn]=useState(new Date().toISOString().slice(0,10)),[expenseAmount,setExpenseAmount]=useState("");
 const [advancePurpose,setAdvancePurpose]=useState(""),[advanceAmount,setAdvanceAmount]=useState("");
 const [filterStatus,setFilterStatus]=useState("");
 const canExpenseRead=permissions.includes("hr.expenses.read"),canExpenseApprove=permissions.includes("hr.expenses.approve"),canExpensePay=permissions.includes("hr.expenses.pay");
 const canAdvanceRead=permissions.includes("hr.advances.read"),canAdvanceApprove=permissions.includes("hr.advances.approve"),canAdvanceDisburse=permissions.includes("hr.advances.disburse"),canAdvanceRepay=permissions.includes("hr.advances.repay");
 const canSelfExpense=permissions.includes("hr.expenses.self"),canSelfAdvance=permissions.includes("hr.advances.self");

 const reload=useCallback(async()=>{
  setLoading(true);setError("");
  try{
   const user=await getCurrentUser();const granted=user?.permissions??[];setPermissions(granted);
   const requests:Promise<unknown>[]=[];
   if(granted.includes("hr.expenses.read"))requests.push(listExpenseClaims(filterStatus||undefined).then(r=>setClaims(r.items)));
   else if(granted.includes("hr.expenses.self"))requests.push(listMyExpenseClaims().then(r=>setClaims(r.items)));
   if(granted.includes("hr.advances.read"))requests.push(listAdvanceRequests(filterStatus||undefined).then(r=>setAdvances(r.items)));
   else if(granted.includes("hr.advances.self"))requests.push(listMyAdvanceRequests().then(r=>setAdvances(r.items)));
   await Promise.all(requests);
  }catch(err){setError(err instanceof Error?err.message:"Unable to load expense and advance records");}
  finally{setLoading(false);}
 },[filterStatus]);
 useEffect(()=>{void reload();},[reload]);

 async function saveExpense(event:React.FormEvent<HTMLFormElement>){
  event.preventDefault();setSaving(true);setError("");
  try{
   const claim=await createExpenseClaim({category:expenseCategory,merchantName:merchant||undefined,description,incurredOn,currency:"INR",requestedAmount:Number(expenseAmount)});
   await submitExpenseClaim(claim.id,"Submitted by employee");
   setMerchant("");setDescription("");setExpenseAmount("");await reload();
  }catch(err){setError(err instanceof Error?err.message:"Unable to submit expense claim");}
  finally{setSaving(false);}
 }
 async function saveAdvance(event:React.FormEvent<HTMLFormElement>){
  event.preventDefault();setSaving(true);setError("");
  try{await createAdvanceRequest({purpose:advancePurpose,currency:"INR",requestedAmount:Number(advanceAmount)});setAdvancePurpose("");setAdvanceAmount("");await reload();}
  catch(err){setError(err instanceof Error?err.message:"Unable to request an advance");}
  finally{setSaving(false);}
 }
 async function submitDraft(claim:EmployeeExpenseClaim){
  try{await submitExpenseClaim(claim.id,"Submitted by employee");await reload();}
  catch(err){setError(err instanceof Error?err.message:"Unable to submit claim");}
 }
 async function reviewClaim(claim:EmployeeExpenseClaim,status:"APPROVED"|"REJECTED"){
  const note=status==="REJECTED"?window.prompt("Reason for rejection")||"":undefined;
  if(status==="REJECTED"&&!(note??"").trim())return;
  let approvedAmount:number|undefined;
  if(status==="APPROVED"){
   const amount=window.prompt("Approved reimbursement amount",String(claim.requestedAmount));
   if(amount===null)return;
   approvedAmount=Number(amount);
   if(!Number.isFinite(approvedAmount)||approvedAmount<=0||approvedAmount>Number(claim.requestedAmount)){setError("Approved amount must be positive and no more than the requested amount");return;}
  }
  try{await reviewExpenseClaim(claim.id,{status,approvedAmount,reviewNote:note});await reload();}
  catch(err){setError(err instanceof Error?err.message:"Unable to review expense claim");}
 }
 async function payClaim(claim:EmployeeExpenseClaim){
  const reference=window.prompt("Enter payment reference (the payment must already have been made outside ACADLYX)");
  if(!reference||reference.trim().length<4)return;
  try{await markExpenseClaimPaid(claim.id,reference.trim());await reload();}
  catch(err){setError(err instanceof Error?err.message:"Unable to record reimbursement");}
 }
 async function reviewAdvance(advance:EmployeeAdvanceRequest,status:"APPROVED"|"REJECTED"){
  const note=status==="REJECTED"?window.prompt("Reason for rejection")||"":undefined;
  if(status==="REJECTED"&&!(note??"").trim())return;
  let approvedAmount:number|undefined;
  if(status==="APPROVED"){
   const value=window.prompt("Approved advance amount",String(advance.requestedAmount));
   if(value===null)return;approvedAmount=Number(value);
   if(!Number.isFinite(approvedAmount)||approvedAmount<=0||approvedAmount>Number(advance.requestedAmount)){setError("Approved amount must be positive and no more than requested");return;}
  }
  try{await reviewAdvanceRequest(advance.id,{status,approvedAmount,approvalNote:note});await reload();}
  catch(err){setError(err instanceof Error?err.message:"Unable to review advance");}
 }
 async function payAdvance(advance:EmployeeAdvanceRequest){
  const reference=window.prompt("Enter disbursement/payment reference after funds are transferred");
  if(!reference||reference.trim().length<4)return;
  try{await disburseAdvance(advance.id,reference.trim());await reload();}
  catch(err){setError(err instanceof Error?err.message:"Unable to record advance disbursement");}
 }
 async function repayAdvance(advance:EmployeeAdvanceRequest){
  const amountText=window.prompt("Repayment amount",String(advance.outstandingAmount));
  if(!amountText)return;
  const amount=Number(amountText);
  if(!Number.isFinite(amount)||amount<=0||amount>Number(advance.outstandingAmount)){setError("Repayment must be positive and cannot exceed the outstanding balance");return;}
  const reference=window.prompt("Optional repayment reference")||undefined;
  try{
   await recordAdvanceRepayment(advance.id,{amount,repaymentDate:new Date().toISOString().slice(0,10),method:"BANK_TRANSFER",reference});
   await reload();
  }catch(err){setError(err instanceof Error?err.message:"Unable to record repayment");}
 }

 const showAdministrative=canExpenseRead||canAdvanceRead;
 return <DashboardShell title="Expenses & Advances" subtitle="Employee claims, reimbursements and advance balances" allowedRoles={roles}>
  <PageContainer className="space-y-5">
   <PageHeader title="Expenses & Advances" breadcrumb={<><Link href="/hr" className="hover:underline">HR Management</Link><span className="mx-2 text-slate-400">/</span><span>Expenses & Advances</span></>} actions={<Button type="button" variant="secondary" onClick={()=>void reload()}>Refresh</Button>}/>
   {error?<ErrorState description={error} action={<Button type="button" variant="secondary" onClick={()=>void reload()}>Retry</Button>}/>:null}
   {showAdministrative?<div className="flex flex-wrap items-end gap-3"><label className="grid gap-1 text-xs text-slate-500">Filter by status<select className="input" value={filterStatus} onChange={event=>setFilterStatus(event.target.value)}><option value="">All statuses</option>{["DRAFT","SUBMITTED","PENDING","APPROVED","REJECTED","PAID","DISBURSED","PARTIALLY_REPAID","SETTLED"].map(value=><option value={value} key={value}>{value.replaceAll("_"," ")}</option>)}</select></label></div>:null}
   {(canSelfExpense||canSelfAdvance)?<div className="grid gap-5 xl:grid-cols-2">
    {canSelfExpense?<Card title="Submit an expense claim">
     <form onSubmit={saveExpense} className="grid gap-3 sm:grid-cols-2">
      <label className="grid gap-1 text-sm">Category<select className="input" value={expenseCategory} onChange={event=>setExpenseCategory(event.target.value)}>{["TRAVEL","MEALS","SUPPLIES","COMMUNICATION","TRAINING","MEDICAL","ACCOMMODATION","OTHER"].map(value=><option key={value}>{value}</option>)}</select></label>
      <label className="grid gap-1 text-sm">Expense date<input className="input" type="date" required value={incurredOn} onChange={event=>setIncurredOn(event.target.value)}/></label>
      <label className="grid gap-1 text-sm sm:col-span-2">Merchant / payee (optional)<input className="input" maxLength={160} value={merchant} onChange={event=>setMerchant(event.target.value)}/></label>
      <label className="grid gap-1 text-sm sm:col-span-2">Description<input className="input" required minLength={5} maxLength={2000} value={description} onChange={event=>setDescription(event.target.value)}/></label>
      <label className="grid gap-1 text-sm">Requested amount (INR)<input className="input" type="number" min="0.01" step="0.01" required value={expenseAmount} onChange={event=>setExpenseAmount(event.target.value)}/></label>
      <div className="flex items-end"><Button type="submit" loading={saving}>Submit claim</Button></div>
      <p className="text-xs text-slate-500 sm:col-span-2">A submitted claim awaits review. Payment is recorded only after the institution has transferred funds; ACADLYX does not simulate transfers.</p>
     </form>
    </Card>:null}
    {canSelfAdvance?<Card title="Request an employee advance">
     <form onSubmit={saveAdvance} className="grid gap-3">
      <label className="grid gap-1 text-sm">Purpose<textarea className="input" rows={3} required minLength={5} maxLength={1500} value={advancePurpose} onChange={event=>setAdvancePurpose(event.target.value)}/></label>
      <label className="grid gap-1 text-sm">Requested amount (INR)<input className="input" type="number" min="0.01" step="0.01" required value={advanceAmount} onChange={event=>setAdvanceAmount(event.target.value)}/></label>
      <div><Button type="submit" loading={saving}>Request advance</Button></div>
     </form>
    </Card>:null}
   </div>:null}
   {loading?<LoadingState label="Loading expense and advance records"/>:null}
   {(canSelfExpense||canExpenseRead)?<Card title={canExpenseRead?"Employee expense claims":"My expense claims"}>
    {claims.length?<div className="overflow-x-auto"><table className="min-w-full text-left text-sm"><thead className="text-xs text-slate-500"><tr><th className="py-2 pr-3">Claim</th>{canExpenseRead?<th className="py-2 pr-3">Employee</th>:null}<th className="py-2 pr-3">Date / Category</th><th className="py-2 pr-3">Requested</th><th className="py-2 pr-3">Approved</th><th className="py-2 pr-3">Status</th><th className="py-2">Actions</th></tr></thead><tbody className="divide-y divide-slate-100">{claims.map(claim=><tr key={claim.id}><td className="py-3 pr-3"><span className="font-semibold">{claim.claimNumber}</span><span className="block max-w-xs truncate text-xs text-slate-500">{claim.description}</span></td>{canExpenseRead?<td className="py-3 pr-3">{claim.employeeProfile?.user.firstName} {claim.employeeProfile?.user.lastName}<span className="block text-xs text-slate-500">{claim.employeeProfile?.employeeCode} · {claim.employeeProfile?.department?.name??"—"}</span></td>:null}<td className="py-3 pr-3">{showDate(claim.incurredOn)}<span className="block text-xs text-slate-500">{claim.category}</span></td><td className="py-3 pr-3">{formatMoney(claim.requestedAmount,claim.currency)}</td><td className="py-3 pr-3">{claim.approvedAmount===null?"—":formatMoney(claim.approvedAmount,claim.currency)}</td><td className="py-3 pr-3"><span className={"rounded-full px-2 py-1 text-xs "+tone[claim.status]}>{claim.status}</span></td><td className="py-3"><div className="flex flex-wrap gap-2">{claim.status==="DRAFT"&&canSelfExpense?<Button type="button" className="px-3 py-1.5 text-xs" onClick={()=>void submitDraft(claim)}>Submit</Button>:null}{claim.status==="SUBMITTED"&&canExpenseApprove?<><Button type="button" className="px-3 py-1.5 text-xs" onClick={()=>void reviewClaim(claim,"APPROVED")}>Approve</Button><Button type="button" variant="secondary" className="px-3 py-1.5 text-xs" onClick={()=>void reviewClaim(claim,"REJECTED")}>Reject</Button></>:null}{claim.status==="APPROVED"&&canExpensePay?<Button type="button" className="px-3 py-1.5 text-xs" onClick={()=>void payClaim(claim)}>Record paid</Button>:null}</div></td></tr>)}</tbody></table></div>:<EmptyState title="No expense claims" description="Claims appear here when employees submit them. No sample claims are created."/>}
   </Card>:null}
   {(canSelfAdvance||canAdvanceRead)?<Card title={canAdvanceRead?"Employee advances":"My advances"}>
    {advances.length?<div className="overflow-x-auto"><table className="min-w-full text-left text-sm"><thead className="text-xs text-slate-500"><tr><th className="py-2 pr-3">Advance</th>{canAdvanceRead?<th className="py-2 pr-3">Employee</th>:null}<th className="py-2 pr-3">Requested</th><th className="py-2 pr-3">Approved / Disbursed</th><th className="py-2 pr-3">Repaid / Outstanding</th><th className="py-2 pr-3">Status</th><th className="py-2">Actions</th></tr></thead><tbody className="divide-y divide-slate-100">{advances.map(advance=><tr key={advance.id}><td className="py-3 pr-3"><span className="font-semibold">{advance.advanceNumber}</span><span className="block max-w-xs truncate text-xs text-slate-500">{advance.purpose}</span></td>{canAdvanceRead?<td className="py-3 pr-3">{advance.employeeProfile?.user.firstName} {advance.employeeProfile?.user.lastName}<span className="block text-xs text-slate-500">{advance.employeeProfile?.employeeCode} · {advance.employeeProfile?.department?.name??"—"}</span></td>:null}<td className="py-3 pr-3">{formatMoney(advance.requestedAmount,advance.currency)}</td><td className="py-3 pr-3">{advance.approvedAmount===null?"—":formatMoney(advance.approvedAmount,advance.currency)}<span className="block text-xs text-slate-500">{advance.disbursedAmount===null?"Not disbursed":formatMoney(advance.disbursedAmount,advance.currency)}</span></td><td className="py-3 pr-3">{formatMoney(advance.repaidAmount,advance.currency)}<span className="block text-xs text-slate-500">Outstanding {formatMoney(advance.outstandingAmount,advance.currency)}</span></td><td className="py-3 pr-3"><span className={"rounded-full px-2 py-1 text-xs "+tone[advance.status]}>{advance.status.replaceAll("_"," ")}</span></td><td className="py-3"><div className="flex flex-wrap gap-2">{advance.status==="PENDING"&&canAdvanceApprove?<><Button type="button" className="px-3 py-1.5 text-xs" onClick={()=>void reviewAdvance(advance,"APPROVED")}>Approve</Button><Button type="button" variant="secondary" className="px-3 py-1.5 text-xs" onClick={()=>void reviewAdvance(advance,"REJECTED")}>Reject</Button></>:null}{advance.status==="APPROVED"&&canAdvanceDisburse?<Button type="button" className="px-3 py-1.5 text-xs" onClick={()=>void payAdvance(advance)}>Record disbursement</Button>:null}{["DISBURSED","PARTIALLY_REPAID"].includes(advance.status)&&canAdvanceRepay?<Button type="button" variant="secondary" className="px-3 py-1.5 text-xs" onClick={()=>void repayAdvance(advance)}>Record repayment</Button>:null}</div></td></tr>)}</tbody></table></div>:<EmptyState title="No employee advances" description="Advance requests and repayment balances appear here after requests are created."/>}
    <p className="mt-3 text-xs text-slate-500">Payroll-deduction repayment is recorded as a repayment method only in this release; it does not automatically alter payroll calculations or generate a salary deduction.</p>
   </Card>:null}
  </PageContainer>
 </DashboardShell>;
}
