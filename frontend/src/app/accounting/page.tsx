"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { getCurrentUser } from "@/lib/auth";
import {
  AccountingAccount, AccountingJournal, createAccountingAccount, createAccountingJournal,
  getAccountingTrialBalance, listAccountingAccounts, listAccountingJournals,
  approveAccountingJournal, postAccountingJournal, reverseAccountingJournal,
  submitAccountingJournal, TrialBalance, getFinancialStatements, FinancialStatements,
} from "@/lib/accountingApi";

type Tab = "journals" | "accounts" | "trial" | "statements";
type EntryLineDraft = { accountId: string; description: string; debit: string; credit: string };
const allowedRoles = ["INSTITUTION_ADMIN","CHAIRMAN","MANAGEMENT","DIRECTOR","DEAN","REGISTRAR","ACCOUNTS"];
const statusClass: Record<string,string> = {
  DRAFT:"bg-slate-100 text-slate-700",PENDING_APPROVAL:"bg-amber-50 text-amber-800",
  APPROVED:"bg-violet-50 text-violet-700",POSTED:"bg-emerald-50 text-emerald-700",
  REVERSED:"bg-rose-50 text-rose-700",
};
const money = (value:string) => new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR"}).format(Number(value||0));
const dateLabel = (value:string) => new Date(value).toLocaleDateString("en-IN");
const emptyLine = ():EntryLineDraft => ({accountId:"",description:"",debit:"0",credit:"0"});

export default function AccountingPage() {
  const [tab,setTab] = useState<Tab>("journals");
  const [permissions,setPermissions] = useState<string[]>([]);
  const [actorId,setActorId] = useState("");
  const [accounts,setAccounts] = useState<AccountingAccount[]>([]);
  const [journals,setJournals] = useState<AccountingJournal[]>([]);
  const [trial,setTrial] = useState<TrialBalance|null>(null);
  const [statements,setStatements] = useState<FinancialStatements|null>(null);
  const [statusFilter,setStatusFilter] = useState("");
  const [dateFrom,setDateFrom] = useState("");
  const [dateTo,setDateTo] = useState("");
  const [loading,setLoading] = useState(true);
  const [saving,setSaving] = useState(false);
  const [error,setError] = useState("");
  const [success,setSuccess] = useState("");
  const [accountForm,setAccountForm] = useState({
    code:"",name:"",accountType:"ASSET" as AccountingAccount["accountType"],parentId:"",description:"",
  });
  const [journalForm,setJournalForm] = useState({
    entryDate:new Date().toISOString().slice(0,10),description:"",referenceType:"",referenceNumber:"",
  });
  const [lines,setLines] = useState<EntryLineDraft[]>([emptyLine(),emptyLine()]);

  const has = (key:string) => permissions.includes(key);
  const canManageAccounts = has("accounting.accounts.manage");
  const canManageJournals = has("accounting.journals.manage");
  const canSubmitJournals = has("accounting.journals.submit");
  const canApproveJournals = has("accounting.journals.approve");
  const canPostJournals = has("accounting.journals.post");
  const canReverseJournals = has("accounting.journals.reverse");

  const reload = useCallback(async () => {
    setLoading(true);setError("");
    try {
      const current=await getCurrentUser();
      const grants=current.permissions??[];
      setPermissions(grants);setActorId(current.id);
      if(!grants.includes("accounting.read")&&!grants.includes("accounting.accounts.manage")&&!grants.includes("accounting.journals.manage")) {
        setAccounts([]);setJournals([]);setTrial(null);return;
      }
      const [accountRows,journalRows,balance,statementRows] = await Promise.all([
        grants.includes("accounting.read")||grants.includes("accounting.accounts.manage")
          ? listAccountingAccounts({activeOnly:false}) : Promise.resolve([] as AccountingAccount[]),
        grants.includes("accounting.read")||grants.includes("accounting.journals.manage")
          ? listAccountingJournals({status:statusFilter||undefined}) : Promise.resolve({items:[] as AccountingJournal[]}),
        grants.includes("accounting.read")
          ? getAccountingTrialBalance({dateFrom:dateFrom||undefined,dateTo:dateTo||undefined}) : Promise.resolve(null),
        grants.includes("accounting.read")
          ? getFinancialStatements({dateFrom:dateFrom||undefined,dateTo:dateTo||undefined}) : Promise.resolve(null),
      ]);
      setAccounts(accountRows);setJournals(journalRows.items);setTrial(balance);setStatements(statementRows);
    } catch(err) {
      setError(err instanceof Error?err.message:"Unable to load accounting records");
    } finally {setLoading(false);}
  },[statusFilter,dateFrom,dateTo]);

  useEffect(()=>{void reload();},[reload]);

  async function runAction(action:()=>Promise<unknown>,message:string) {
    setSaving(true);setError("");setSuccess("");
    try { await action();setSuccess(message);await reload(); }
    catch(err) { setError(err instanceof Error?err.message:"The accounting action failed"); }
    finally {setSaving(false);}
  }
  async function createAccount(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await runAction(async()=>{
      await createAccountingAccount({
        ...accountForm,parentId:accountForm.parentId||undefined,description:accountForm.description||undefined,
      });
      setAccountForm({code:"",name:"",accountType:"ASSET",parentId:"",description:""});
    },"Account created");
  }
  async function createJournal(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await runAction(async()=>{
      await createAccountingJournal({
        ...journalForm,referenceType:journalForm.referenceType||undefined,
        referenceNumber:journalForm.referenceNumber||undefined,
        lines:lines.map(({accountId,description,debit,credit})=>({
          accountId,description:description||undefined,debit,credit,
        })),
      });
      setJournalForm(value=>({...value,description:"",referenceType:"",referenceNumber:""}));
      setLines([emptyLine(),emptyLine()]);
    },"Draft journal created. Submit it when the supporting records are ready.");
  }

  function promptNote(item:AccountingJournal,action:"submit"|"approve"|"post"|"reverse") {
    const promptText={
      submit:"Add a note for the approver",
      approve:"Approval note / supporting reference",
      post:"Posting note",
      reverse:"State the reason for reversing this posted journal",
    };
    const note=window.prompt(promptText[action]);
    if(!note?.trim())return;
    const run={
      submit:()=>submitAccountingJournal(item.id,note),
      approve:()=>approveAccountingJournal(item.id,note),
      post:()=>postAccountingJournal(item.id,note),
      reverse:()=>reverseAccountingJournal(item.id,note),
    };
    const message={
      submit:"Journal submitted for approval",
      approve:"Journal approved",
      post:"Journal posted to the general ledger",
      reverse:"Reversal draft created for independent review",
    };
    void runAction(run[action],message[action]);
  }

  const activeAccounts=accounts.filter(account=>account.isActive);
  const totals=trial?.totals;
  return (
    <DashboardShell title="Accounting" subtitle="Chart of accounts, journal control and general ledger" allowedRoles={allowedRoles}>
      <main className="mx-auto w-full max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm text-slate-500">Finance / Accounting</p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight text-slate-950">Accounting</h1>
            <p className="mt-1 max-w-2xl text-sm text-slate-500">Maintain the institutional chart of accounts and control every journal through review and posting.</p>
          </div>
          <button type="button" onClick={()=>void reload()} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Refresh</button>
        </header>
        {error?<div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>:null}
        {success?<div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{success}</div>:null}

        <nav className="flex flex-wrap gap-2 border-b border-slate-200 pb-3" aria-label="Accounting workspaces">
          {([["journals","Journal entries"],["accounts","Chart of accounts"],["trial","Trial balance"],["statements","Financial statements"]] as Array<[Tab,string]>).map(([value,label])=>
            <button key={value} type="button" onClick={()=>setTab(value)} className={tab===value?"rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white":"rounded-lg px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"}>{label}</button>
          )}
        </nav>
        {loading?<p className="py-8 text-sm text-slate-500">Loading accounting records…</p>:null}

        {!loading&&tab==="journals"?(
          <section className="space-y-5">
            {canManageJournals?<form onSubmit={createJournal} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
              <div><h2 className="text-lg font-semibold text-slate-900">New journal entry</h2><p className="text-sm text-slate-500">Debits and credits must balance exactly before the entry can be saved.</p></div>
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                <label className="text-xs text-slate-500">Entry date<input className="input mt-1" type="date" required value={journalForm.entryDate} onChange={e=>setJournalForm({...journalForm,entryDate:e.target.value})}/></label>
                <input className="input" aria-label="Journal description" placeholder="Journal description" required maxLength={500} value={journalForm.description} onChange={e=>setJournalForm({...journalForm,description:e.target.value})}/>
                <input className="input" aria-label="Reference type" placeholder="Reference type (optional)" maxLength={80} value={journalForm.referenceType} onChange={e=>setJournalForm({...journalForm,referenceType:e.target.value})}/>
                <input className="input" aria-label="Reference number" placeholder="Reference number (optional)" maxLength={120} value={journalForm.referenceNumber} onChange={e=>setJournalForm({...journalForm,referenceNumber:e.target.value})}/>
              </div>
              <div className="space-y-2">
                <div className="grid grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)_minmax(0,.8fr)_minmax(0,.8fr)_auto] gap-2 text-xs font-semibold text-slate-500"><span>Account</span><span>Description</span><span>Debit (INR)</span><span>Credit (INR)</span><span/></div>
                {lines.map((line,index)=><div key={index} className="grid grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)_minmax(0,.8fr)_minmax(0,.8fr)_auto] gap-2">
                  <select className="input min-w-0" aria-label={"Account line "+(index+1)} required value={line.accountId} onChange={e=>setLines(old=>old.map((item,i)=>i===index?{...item,accountId:e.target.value}:item))}>
                    <option value="">Select account</option>{activeAccounts.map(account=><option key={account.id} value={account.id}>{account.code} · {account.name}</option>)}
                  </select>
                  <input className="input min-w-0" aria-label={"Description line "+(index+1)} placeholder="Description" maxLength={500} value={line.description} onChange={e=>setLines(old=>old.map((item,i)=>i===index?{...item,description:e.target.value}:item))}/>
                  <input className="input min-w-0" aria-label={"Debit line "+(index+1)} type="number" min="0" step="0.01" required value={line.debit} onChange={e=>setLines(old=>old.map((item,i)=>i===index?{...item,debit:e.target.value,credit:e.target.value!==""&&Number(e.target.value)>0?"0":item.credit}:item))}/>
                  <input className="input min-w-0" aria-label={"Credit line "+(index+1)} type="number" min="0" step="0.01" required value={line.credit} onChange={e=>setLines(old=>old.map((item,i)=>i===index?{...item,credit:e.target.value,debit:e.target.value!==""&&Number(e.target.value)>0?"0":item.debit}:item))}/>
                  <button type="button" disabled={lines.length<=2} onClick={()=>setLines(old=>old.filter((_,i)=>i!==index))} className="rounded-lg border border-slate-200 px-2 text-slate-500 disabled:opacity-30" aria-label={"Remove journal line "+(index+1)}>×</button>
                </div>)}
                <button type="button" disabled={lines.length>=100} onClick={()=>setLines(old=>[...old,emptyLine()])} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700">Add line</button>
              </div>
              <button className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50" disabled={saving||activeAccounts.length<2}>{saving?"Saving…":"Save draft journal"}</button>
              {activeAccounts.length<2?<p className="text-xs text-amber-700">Create at least two active ledger accounts before entering journals.</p>:null}
            </form>:null}

            <div className="rounded-2xl border border-slate-200 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
                <div><h2 className="font-semibold text-slate-900">Journal register</h2><p className="text-xs text-slate-500">{journals.length} entries in this view</p></div>
                <select className="input" aria-label="Filter journal status" value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="">All statuses</option>{["DRAFT","PENDING_APPROVAL","APPROVED","POSTED","REVERSED"].map(x=><option key={x} value={x}>{x.replaceAll("_"," ")}</option>)}</select>
              </div>
              {journals.length?<div className="divide-y divide-slate-100">{journals.map(item=><article key={item.id} className="space-y-3 px-5 py-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div><p className="font-semibold text-slate-900">{item.entryNumber} · {item.description}</p><p className="mt-1 text-xs text-slate-500">{dateLabel(item.entryDate)} · {item.referenceType||"General"} {item.referenceNumber?"· "+item.referenceNumber:""} · Created by {item.createdBy?item.createdBy.firstName+" "+item.createdBy.lastName:"—"}</p></div>
                  <span className={"rounded-full px-2.5 py-1 text-xs font-semibold "+(statusClass[item.status]||"bg-slate-100 text-slate-600")}>{item.status.replaceAll("_"," ")}</span>
                </div>
                <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-sm"><thead><tr className="border-b border-slate-100 text-left text-xs text-slate-500"><th className="py-2 pr-3">Account</th><th className="py-2 pr-3">Description</th><th className="py-2 pr-3 text-right">Debit</th><th className="py-2 text-right">Credit</th></tr></thead><tbody>{item.lines.map(line=><tr key={line.id||line.lineNumber} className="border-b border-slate-50"><td className="py-2 pr-3">{line.account.code} · {line.account.name}</td><td className="py-2 pr-3 text-slate-500">{line.description||"—"}</td><td className="py-2 pr-3 text-right tabular-nums">{Number(line.debit)>0?money(line.debit):"—"}</td><td className="py-2 text-right tabular-nums">{Number(line.credit)>0?money(line.credit):"—"}</td></tr>)}</tbody></table></div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-slate-500">{item.reversalOf?"Reversal of "+item.reversalOf.entryNumber:item.reversalEntry?"Reversed by "+item.reversalEntry.entryNumber:""}{item.approvedBy?" · Approved by "+item.approvedBy.firstName+" "+item.approvedBy.lastName:""}{item.postedBy?" · Posted by "+item.postedBy.firstName+" "+item.postedBy.lastName:""}</p>
                  <div className="flex flex-wrap gap-2">
                    {canSubmitJournals&&item.status==="DRAFT"&&item.createdById===actorId?<button type="button" disabled={saving} onClick={()=>promptNote(item,"submit")} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold">Submit</button>:null}
                    {canApproveJournals&&item.status==="PENDING_APPROVAL"&&item.createdById!==actorId&&item.submittedBy?.id!==actorId?<button type="button" disabled={saving} onClick={()=>promptNote(item,"approve")} className="rounded-lg bg-violet-700 px-3 py-2 text-xs font-semibold text-white">Approve</button>:null}
                    {canPostJournals&&item.status==="APPROVED"&&item.createdById!==actorId&&item.approvedBy?.id!==actorId?<button type="button" disabled={saving} onClick={()=>promptNote(item,"post")} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white">Post</button>:null}
                    {canReverseJournals&&item.status==="POSTED"&&!item.reversalEntry?<button type="button" disabled={saving} onClick={()=>promptNote(item,"reverse")} className="rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700">Create reversal</button>:null}
                  </div>
                </div>
              </article>)}</div>:<p className="px-5 py-10 text-center text-sm text-slate-500">No journal entries are available.</p>}
            </div>
          </section>
        ):null}

        {!loading&&tab==="accounts"?(
          <section className="space-y-5">
            {canManageAccounts?<form onSubmit={createAccount} className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 md:grid-cols-2 xl:grid-cols-4">
              <div className="md:col-span-2 xl:col-span-4"><h2 className="text-lg font-semibold text-slate-900">Add ledger account</h2><p className="text-sm text-slate-500">Account type determines its normal balance. Codes must be unique within this institution.</p></div>
              <input className="input" aria-label="Account code" placeholder="Account code" required maxLength={32} value={accountForm.code} onChange={e=>setAccountForm({...accountForm,code:e.target.value.toUpperCase()})}/>
              <input className="input" aria-label="Account name" placeholder="Account name" required maxLength={160} value={accountForm.name} onChange={e=>setAccountForm({...accountForm,name:e.target.value})}/>
              <select className="input" aria-label="Account type" value={accountForm.accountType} onChange={e=>setAccountForm({...accountForm,accountType:e.target.value as AccountingAccount["accountType"]})}>{["ASSET","LIABILITY","EQUITY","INCOME","EXPENSE"].map(x=><option key={x}>{x}</option>)}</select>
              <select className="input" aria-label="Parent account" value={accountForm.parentId} onChange={e=>setAccountForm({...accountForm,parentId:e.target.value})}><option value="">No parent</option>{activeAccounts.filter(a=>a.accountType===accountForm.accountType).map(a=><option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}</select>
              <input className="input md:col-span-2" aria-label="Account description" placeholder="Description (optional)" maxLength={1000} value={accountForm.description} onChange={e=>setAccountForm({...accountForm,description:e.target.value})}/>
              <div className="flex items-end"><button className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50" disabled={saving}>{saving?"Saving…":"Create account"}</button></div>
            </form>:null}
            <div className="rounded-2xl border border-slate-200 bg-white">
              <div className="border-b border-slate-100 px-5 py-4"><h2 className="font-semibold text-slate-900">Chart of accounts</h2><p className="text-xs text-slate-500">{accounts.length} ledger accounts, including inactive accounts with historical postings</p></div>
              {accounts.length?<div className="overflow-x-auto"><table className="w-full min-w-[700px] text-sm"><thead><tr className="border-b border-slate-100 text-left text-xs text-slate-500"><th className="px-5 py-3">Code</th><th className="px-3 py-3">Account</th><th className="px-3 py-3">Type</th><th className="px-3 py-3">Normal balance</th><th className="px-3 py-3">Usage</th><th className="px-5 py-3 text-right">Status</th></tr></thead><tbody>{accounts.map(account=><tr key={account.id} className="border-b border-slate-50"><td className="px-5 py-3 font-mono text-xs">{account.code}</td><td className="px-3 py-3"><p className="font-medium text-slate-900">{account.name}</p>{account.parent?<p className="text-xs text-slate-500">Parent: {account.parent.code}</p>:null}</td><td className="px-3 py-3">{account.accountType}</td><td className="px-3 py-3">{account.normalBalance}</td><td className="px-3 py-3 text-slate-500">{account._count?.journalLines??0} lines</td><td className="px-5 py-3 text-right"><span className={account.isActive?"text-emerald-700":"text-slate-400"}>{account.isActive?"Active":"Inactive"}</span></td></tr>)}</tbody></table></div>:<p className="px-5 py-8 text-sm text-slate-500">No accounts have been configured.</p>}
            </div>
          </section>
        ):null}

        {!loading&&tab==="trial"?(
          <section className="space-y-4">
            <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-5">
              <label className="text-xs text-slate-500">From<input className="input mt-1" type="date" value={dateFrom} onChange={e=>setDateFrom(e.target.value)}/></label>
              <label className="text-xs text-slate-500">To<input className="input mt-1" type="date" value={dateTo} onChange={e=>setDateTo(e.target.value)}/></label>
              <button type="button" onClick={()=>void reload()} className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white">Apply period</button>
            </div>
            {trial?<div className="rounded-2xl border border-slate-200 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4"><div><h2 className="font-semibold text-slate-900">Trial balance</h2><p className="text-xs text-slate-500">{trial.period.from||"All dates"} – {trial.period.to||"Today"}</p></div><span className={trial.balanced?"text-sm font-semibold text-emerald-700":"text-sm font-semibold text-rose-700"}>{trial.balanced?"Balanced":"Out of balance"}</span></div>
              <div className="overflow-x-auto"><table className="w-full min-w-[700px] text-sm"><thead><tr className="border-b border-slate-100 text-left text-xs text-slate-500"><th className="px-5 py-3">Code</th><th className="px-3 py-3">Account</th><th className="px-3 py-3 text-right">Debit total</th><th className="px-3 py-3 text-right">Credit total</th><th className="px-5 py-3 text-right">Closing balance</th></tr></thead><tbody>{trial.rows.map(row=><tr key={row.id} className="border-b border-slate-50"><td className="px-5 py-3 font-mono text-xs">{row.code}</td><td className="px-3 py-3">{row.name}</td><td className="px-3 py-3 text-right tabular-nums">{money(row.debit)}</td><td className="px-3 py-3 text-right tabular-nums">{money(row.credit)}</td><td className="px-5 py-3 text-right tabular-nums">{money(row.balance)} {row.balanceSide}</td></tr>)}</tbody><tfoot><tr className="bg-slate-50 font-semibold"><td className="px-5 py-3" colSpan={2}>Totals</td><td className="px-3 py-3 text-right tabular-nums">{money(totals?.debit||"0")}</td><td className="px-3 py-3 text-right tabular-nums">{money(totals?.credit||"0")}</td><td className="px-5 py-3 text-right">{trial.balanced?"Balanced":"Check journals"}</td></tr></tfoot></table></div>
            </div>:<p className="rounded-xl border border-slate-200 bg-white px-5 py-8 text-sm text-slate-500">Trial balance is unavailable for this account.</p>}
          </section>
        ):null}

        {!loading&&tab==="statements"?(
          <section className="space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="font-semibold text-slate-900">Financial statements</h2>
              <p className="mt-1 text-sm text-slate-500">Period: {statements?.period.from} to {statements?.period.to}. Values are generated from posted general-ledger journals.</p>
              {statements?<div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Income</p><p className="mt-1 text-lg font-semibold">{money(statements.incomeStatement.totalIncome)}</p></div>
                <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Expenses</p><p className="mt-1 text-lg font-semibold">{money(statements.incomeStatement.totalExpenses)}</p></div>
                <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">{statements.incomeStatement.netResult}</p><p className="mt-1 text-lg font-semibold">{money(statements.incomeStatement.netSurplus)}</p></div>
                <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Closing cash and bank</p><p className="mt-1 text-lg font-semibold">{money(statements.cashMovementSummary.closingCashAndBank)}</p></div>
              </div>:<p className="mt-4 text-sm text-slate-500">No financial statement data is available.</p>}
            </div>
            {statements?<div className="grid gap-4 xl:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <h3 className="font-semibold text-slate-900">Income statement</h3>
                <p className="mt-1 text-xs text-slate-500">Period totals by ledger account</p>
                <div className="mt-3 space-y-2">
                  {statements.incomeStatement.income.map(row=><div key={row.code} className="flex justify-between gap-3 text-sm"><span>{row.code} · {row.name}</span><span>{money(row.balance)}</span></div>)}
                  <div className="border-t border-slate-100 pt-2 text-sm font-semibold flex justify-between"><span>Total income</span><span>{money(statements.incomeStatement.totalIncome)}</span></div>
                  {statements.incomeStatement.expenses.map(row=><div key={row.code} className="flex justify-between gap-3 text-sm"><span>{row.code} · {row.name}</span><span>{money(row.balance)}</span></div>)}
                  <div className="border-t border-slate-100 pt-2 text-sm font-semibold flex justify-between"><span>Total expenses</span><span>{money(statements.incomeStatement.totalExpenses)}</span></div>
                  <div className="rounded-lg bg-slate-50 p-3 text-sm font-semibold flex justify-between"><span>Net {statements.incomeStatement.netResult.toLowerCase()}</span><span>{money(statements.incomeStatement.netSurplus)}</span></div>
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <h3 className="font-semibold text-slate-900">Balance sheet</h3>
                <p className="mt-1 text-xs text-slate-500">As at {statements.balanceSheet.asOf}</p>
                <p className={"mt-2 text-xs font-semibold "+(statements.balanceSheet.balanced?"text-emerald-700":"text-rose-700")}>{statements.balanceSheet.balanced?"Balances":"Out of balance"} · {money(statements.balanceSheet.difference)}</p>
                <div className="mt-3 space-y-3">
                  <div><p className="text-sm font-semibold">Assets</p>{statements.balanceSheet.assets.map(row=><div key={row.code} className="flex justify-between gap-3 py-1 text-sm"><span>{row.code} · {row.name}</span><span>{money(row.balance)}</span></div>)}</div>
                  <div><p className="text-sm font-semibold">Liabilities</p>{statements.balanceSheet.liabilities.map(row=><div key={row.code} className="flex justify-between gap-3 py-1 text-sm"><span>{row.code} · {row.name}</span><span>{money(row.balance)}</span></div>)}</div>
                  <div><p className="text-sm font-semibold">Equity</p>{statements.balanceSheet.equity.map(row=><div key={row.code} className="flex justify-between gap-3 py-1 text-sm"><span>{row.code} · {row.name}</span><span>{money(row.balance)}</span></div>)}</div>
                  <div className="border-t border-slate-100 pt-2 text-sm font-semibold flex justify-between"><span>Total assets</span><span>{money(statements.balanceSheet.totalAssets)}</span></div>
                </div>
              </div>
            </div>:null}
            {statements?<div className="rounded-2xl border border-slate-200 bg-white p-5">
              <h3 className="font-semibold text-slate-900">Cash and bank movement</h3>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <div><p className="text-xs text-slate-500">Opening</p><p className="font-semibold">{money(statements.cashMovementSummary.openingCashAndBank)}</p></div>
                <div><p className="text-xs text-slate-500">Net movement</p><p className="font-semibold">{money(statements.cashMovementSummary.periodNetMovement)}</p></div>
                <div><p className="text-xs text-slate-500">Closing</p><p className="font-semibold">{money(statements.cashMovementSummary.closingCashAndBank)}</p></div>
              </div>
              <p className="mt-3 text-xs leading-5 text-slate-500">{statements.cashMovementSummary.note}</p>
              <p className="mt-2 text-xs leading-5 text-slate-500">{statements.completeness.note} {statements.completeness.postedJournalLineCount} posted lines included.</p>
            </div>:null}
          </section>
        ):null}
      </main>
    </DashboardShell>
  );
}
