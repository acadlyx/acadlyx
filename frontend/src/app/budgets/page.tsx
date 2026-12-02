"use client";

import { FormEvent,useCallback,useEffect,useState } from "react";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { getCurrentUser } from "@/lib/auth";
import { AccountingAccount,listAccountingAccounts } from "@/lib/accountingApi";
import {
  activateBudget,Budget,BudgetDashboard,BudgetEvent,closeBudget,createBudget,getBudgetDashboard,
  getBudgetDetails,listBudgetEvents,listBudgets,reviewBudget,submitBudget,
} from "@/lib/budgetApi";

type AllocationDraft={accountId:string;allocatedAmount:string;reserveAmount:string;notes:string};
const allowedRoles=["INSTITUTION_ADMIN","CHAIRMAN","MANAGEMENT","DIRECTOR","DEAN","REGISTRAR","ACCOUNTS"];
const statusClass:Record<string,string>={
  DRAFT:"bg-slate-100 text-slate-700",PENDING_APPROVAL:"bg-amber-50 text-amber-800",
  RETURNED:"bg-rose-50 text-rose-700",APPROVED:"bg-violet-50 text-violet-700",
  ACTIVE:"bg-emerald-50 text-emerald-700",CLOSED:"bg-slate-100 text-slate-500",
};
const money=(value:string,currency="INR")=>new Intl.NumberFormat("en-IN",{style:"currency",currency}).format(Number(value||0));
const dateLabel=(value:string)=>new Date(value).toLocaleDateString("en-IN");
const blankLine=():AllocationDraft=>({accountId:"",allocatedAmount:"0",reserveAmount:"0",notes:""});

export default function BudgetsPage(){
  const [permissions,setPermissions]=useState<string[]>([]);
  const [actorId,setActorId]=useState("");
  const [accounts,setAccounts]=useState<AccountingAccount[]>([]);
  const [budgets,setBudgets]=useState<Budget[]>([]);
  const [dashboard,setDashboard]=useState<BudgetDashboard|null>(null);
  const [selected,setSelected]=useState<Budget|null>(null);
  const [events,setEvents]=useState<BudgetEvent[]>([]);
  const [statusFilter,setStatusFilter]=useState("");
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState("");
  const [success,setSuccess]=useState("");
  const [form,setForm]=useState({
    fiscalYear:"FY2026-27",title:"",currency:"INR",
    startDate:"2026-04-01",endDate:"2027-03-31",notes:"",
  });
  const [lines,setLines]=useState<AllocationDraft[]>([blankLine()]);

  const has=(key:string)=>permissions.includes(key);
  const canRead=has("budgets.read");
  const canManage=has("budgets.manage");
  const canSubmit=has("budgets.submit");
  const canApprove=has("budgets.approve");
  const canActivate=has("budgets.activate");

  const reload=useCallback(async()=>{
    setLoading(true);setError("");
    try{
      const current=await getCurrentUser();
      const grants=current.permissions??[];
      setPermissions(grants);setActorId(current.id);
      const [summary,list,expenseAccounts]=await Promise.all([
        grants.includes("budgets.read")?getBudgetDashboard():Promise.resolve(null),
        grants.includes("budgets.read")?listBudgets({status:statusFilter||undefined}):Promise.resolve({items:[] as Budget[]}),
        grants.includes("budgets.manage")?listAccountingAccounts({accountType:"EXPENSE",activeOnly:true}):Promise.resolve([] as AccountingAccount[]),
      ]);
      setDashboard(summary);setBudgets(list.items);setAccounts(expenseAccounts);
    }catch(err){setError(err instanceof Error?err.message:"Unable to load budget workspace");}
    finally{setLoading(false);}
  },[statusFilter]);
  useEffect(()=>{void reload();},[reload]);

  async function runAction(action:()=>Promise<unknown>,message:string){
    setSaving(true);setError("");setSuccess("");
    try{await action();setSuccess(message);if(selected){const refreshed=await getBudgetDetails(selected.id);setSelected(refreshed);}await reload();}
    catch(err){setError(err instanceof Error?err.message:"Budget action could not be completed");}
    finally{setSaving(false);}
  }
  async function create(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    await runAction(async()=>{
      const created=await createBudget({
        ...form,notes:form.notes||undefined,
        lines:lines.map(line=>({...line,notes:line.notes||undefined})),
      });
      setSelected(created);
      setForm(value=>({...value,title:"",notes:""}));setLines([blankLine()]);
    },"Budget draft created");
  }
  async function openBudget(budget:Budget){
    setError("");setSelected(null);setEvents([]);
    try{
      const [detail,history]=await Promise.all([getBudgetDetails(budget.id),listBudgetEvents(budget.id)]);
      setSelected(detail);setEvents(history);
    }catch(err){setError(err instanceof Error?err.message:"Unable to load budget details");}
  }
  function actionNote(budget:Budget,action:"submit"|"approve"|"return"|"activate"|"close"){
    const prompts={
      submit:"Add a note for the budget approver",
      approve:"Approval rationale",
      return:"Explain the revisions required",
      activate:"Activation note",
      close:"Final budget closure note",
    };
    const note=window.prompt(prompts[action]);
    if(!note?.trim())return;
    if(action==="submit")void runAction(()=>submitBudget(budget.id,note),"Budget submitted for approval");
    if(action==="approve")void runAction(()=>reviewBudget(budget.id,"APPROVED",note),"Budget approved");
    if(action==="return")void runAction(()=>reviewBudget(budget.id,"RETURNED",note),"Budget returned for revision");
    if(action==="activate")void runAction(()=>activateBudget(budget.id,note),"Budget activated");
    if(action==="close")void runAction(()=>closeBudget(budget.id,note),"Budget closed");
  }

  const activeAccountOptions=accounts.filter(account=>account.isActive);
  return(
    <DashboardShell title="Budgets" subtitle="Annual allocations, controlled approvals and live expenditure" allowedRoles={allowedRoles}>
      <main className="mx-auto w-full max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div><p className="text-sm text-slate-500">Finance / Planning</p><h1 className="mt-1 text-3xl font-semibold tracking-tight text-slate-950">Budget Management</h1><p className="mt-1 max-w-2xl text-sm text-slate-500">Build expense allocations against the chart of accounts and monitor actuals from posted ledger entries.</p></div>
          <button type="button" onClick={()=>void reload()} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700">Refresh</button>
        </header>
        {error?<div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>:null}
        {success?<div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{success}</div>:null}
        {dashboard?<section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[["Budgets",dashboard.total],["Active plans",dashboard.activeCount],["Active allocation",money(dashboard.activeAllocation)],["Reserved amount",money(dashboard.activeReserve)]].map(([title,value])=><div key={String(title)} className="rounded-2xl border border-slate-200 bg-white p-4"><p className="text-sm text-slate-500">{title}</p><p className="mt-2 text-2xl font-semibold tabular-nums text-slate-950">{value}</p></div>)}
        </section>:null}

        {canManage?<form onSubmit={create} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
          <div><h2 className="text-lg font-semibold text-slate-900">Create annual budget</h2><p className="text-sm text-slate-500">Each allocation must map to an active expense account. Actuals are derived from posted journals within this period.</p></div>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            <input className="input" aria-label="Fiscal year" placeholder="FY2026-27" required pattern="FY[0-9]{4}-[0-9]{2}" value={form.fiscalYear} onChange={e=>setForm({...form,fiscalYear:e.target.value.toUpperCase()})}/>
            <input className="input" aria-label="Budget title" placeholder="Budget title" required maxLength={160} value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/>
            <label className="text-xs text-slate-500">Period start<input className="input mt-1" type="date" required value={form.startDate} onChange={e=>setForm({...form,startDate:e.target.value})}/></label>
            <label className="text-xs text-slate-500">Period end<input className="input mt-1" type="date" required value={form.endDate} onChange={e=>setForm({...form,endDate:e.target.value})}/></label>
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between"><h3 className="text-sm font-semibold text-slate-800">Account allocations</h3><button type="button" disabled={lines.length>=300} onClick={()=>setLines(old=>[...old,blankLine()])} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold">Add allocation</button></div>
            {lines.map((line,index)=><div key={index} className="grid gap-2 rounded-xl border border-slate-100 p-3 sm:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)_minmax(0,1fr)_auto]">
              <select className="input min-w-0" aria-label={"Expense account "+(index+1)} required value={line.accountId} onChange={e=>setLines(old=>old.map((row,i)=>i===index?{...row,accountId:e.target.value}:row))}><option value="">Select expense account</option>{activeAccountOptions.map(account=><option key={account.id} value={account.id}>{account.code} · {account.name}</option>)}</select>
              <input className="input min-w-0" aria-label={"Allocated amount "+(index+1)} type="number" min="0.01" step="0.01" required value={line.allocatedAmount} onChange={e=>setLines(old=>old.map((row,i)=>i===index?{...row,allocatedAmount:e.target.value}:row))} placeholder="Allocated"/>
              <input className="input min-w-0" aria-label={"Reserve amount "+(index+1)} type="number" min="0" step="0.01" value={line.reserveAmount} onChange={e=>setLines(old=>old.map((row,i)=>i===index?{...row,reserveAmount:e.target.value}:row))} placeholder="Reserve"/>
              <button type="button" aria-label={"Remove allocation "+(index+1)} disabled={lines.length===1} onClick={()=>setLines(old=>old.filter((_,i)=>i!==index))} className="rounded-lg border border-slate-200 px-3 text-slate-500 disabled:opacity-30">×</button>
            </div>)}
          </div>
          <textarea className="input w-full" aria-label="Budget notes" placeholder="Planning assumptions / notes (optional)" maxLength={3000} rows={2} value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/>
          <button className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50" disabled={saving||activeAccountOptions.length===0}>{saving?"Saving…":"Create draft budget"}</button>
          {!activeAccountOptions.length?<p className="text-xs text-amber-700">Create active expense accounts in Accounting before creating budgets.</p>:null}
        </form>:null}

        <section className="rounded-2xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4"><div><h2 className="font-semibold text-slate-900">Budget register</h2><p className="text-xs text-slate-500">{budgets.length} plans in this view</p></div><select className="input" aria-label="Filter budget status" value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="">All statuses</option>{["DRAFT","PENDING_APPROVAL","RETURNED","APPROVED","ACTIVE","CLOSED"].map(x=><option key={x} value={x}>{x.replaceAll("_"," ")}</option>)}</select></div>
          {loading?<p className="px-5 py-8 text-sm text-slate-500">Loading budgets…</p>:budgets.length?<div className="divide-y divide-slate-100">{budgets.map(budget=><article key={budget.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
            <div><p className="font-semibold text-slate-900">{budget.fiscalYear} · {budget.title}</p><p className="mt-1 text-xs text-slate-500">{dateLabel(budget.startDate)} – {dateLabel(budget.endDate)} · {budget._count?.lines??0} accounts · Allocated {money(budget.totalAllocated||"0",budget.currency)}</p></div>
            <div className="flex items-center gap-2"><span className={"rounded-full px-2.5 py-1 text-xs font-semibold "+(statusClass[budget.status]||"bg-slate-100 text-slate-600")}>{budget.status.replaceAll("_"," ")}</span><button type="button" onClick={()=>void openBudget(budget)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold">Details</button></div>
          </article>)}</div>:<p className="px-5 py-10 text-center text-sm text-slate-500">No budget plans are available.</p>}
        </section>

        {selected?<section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-semibold text-slate-900">{selected.fiscalYear} · {selected.title}</h2><p className="mt-1 text-sm text-slate-500">{dateLabel(selected.startDate)} – {dateLabel(selected.endDate)} · {selected.currency}</p></div><div className="flex items-center gap-2"><span className={"rounded-full px-2.5 py-1 text-xs font-semibold "+(statusClass[selected.status]||"bg-slate-100")}>{selected.status}</span><button type="button" onClick={()=>setSelected(null)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold">Close</button></div></div>
          {selected.totals?<div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[["Allocated",selected.totals.allocated],["Reserved",selected.totals.reserve],["Actual posted spend",selected.totals.actual],["Available",selected.totals.available]].map(([title,value])=><div key={String(title)} className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">{title}</p><p className="mt-1 text-lg font-semibold tabular-nums text-slate-900">{money(String(value),selected.currency)}</p></div>)}</div>:null}
          <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-sm"><thead><tr className="border-b border-slate-100 text-left text-xs text-slate-500"><th className="py-3 pr-3">Expense account</th><th className="px-3 py-3 text-right">Allocation</th><th className="px-3 py-3 text-right">Reserve</th><th className="px-3 py-3 text-right">Actual</th><th className="px-3 py-3 text-right">Available</th><th className="px-3 py-3 text-right">Utilization</th></tr></thead><tbody>{selected.lines.map(line=><tr key={line.id} className="border-b border-slate-50"><td className="py-3 pr-3"><p className="font-medium text-slate-900">{line.account.code} · {line.account.name}</p>{line.notes?<p className="text-xs text-slate-500">{line.notes}</p>:null}</td><td className="px-3 py-3 text-right tabular-nums">{money(line.allocatedAmount,selected.currency)}</td><td className="px-3 py-3 text-right tabular-nums">{money(line.reserveAmount,selected.currency)}</td><td className="px-3 py-3 text-right tabular-nums">{money(line.actualAmount||"0",selected.currency)}</td><td className="px-3 py-3 text-right tabular-nums">{money(line.availableAmount||line.allocatedAmount,selected.currency)}</td><td className="px-3 py-3 text-right tabular-nums">{line.utilizationPercent||"0.00"}%</td></tr>)}</tbody></table></div>
          <div className="flex flex-wrap justify-end gap-2">
            {canSubmit&&["DRAFT","RETURNED"].includes(selected.status)&&selected.createdById===actorId?<button type="button" disabled={saving} onClick={()=>actionNote(selected,"submit")} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold">Submit for approval</button>:null}
            {canApprove&&selected.status==="PENDING_APPROVAL"&&selected.createdById!==actorId&&selected.submittedById!==actorId?<button type="button" disabled={saving} onClick={()=>actionNote(selected,"approve")} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white">Approve</button>:null}
            {canApprove&&selected.status==="PENDING_APPROVAL"&&selected.createdById!==actorId&&selected.submittedById!==actorId?<button type="button" disabled={saving} onClick={()=>actionNote(selected,"return")} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold">Return</button>:null}
            {canActivate&&selected.status==="APPROVED"&&selected.createdById!==actorId&&selected.approvedById!==actorId?<button type="button" disabled={saving} onClick={()=>actionNote(selected,"activate")} className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white">Activate</button>:null}
            {canActivate&&selected.status==="ACTIVE"&&new Date(selected.endDate)<new Date(new Date().toISOString().slice(0,10))?<button type="button" disabled={saving} onClick={()=>actionNote(selected,"close")} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold">Close budget</button>:null}
          </div>
          <div className="border-t border-slate-100 pt-4"><h3 className="font-semibold text-slate-900">Approval history</h3>{events.length?<div className="mt-2 divide-y divide-slate-100">{events.map(event=><div key={event.id} className="flex flex-wrap justify-between gap-2 py-3"><div><p className="text-sm font-medium text-slate-800">{event.fromStatus?event.fromStatus+" → ":""}{event.toStatus}</p><p className="text-xs text-slate-500">{event.changedBy.firstName} {event.changedBy.lastName}{event.note?" · "+event.note:""}</p></div><time className="text-xs text-slate-500">{new Date(event.createdAt).toLocaleString()}</time></div>)}</div>:<p className="mt-2 text-sm text-slate-500">No budget lifecycle events.</p>}</div>
        </section>:null}
      </main>
    </DashboardShell>
  );
}
