"use client";
import {useCallback,useEffect,useState} from "react";
import Link from "next/link";
import {DashboardShell} from "@/components/dashboard/DashboardShell";
import {Button,Card,EmptyState,ErrorState,LoadingState,PageContainer,PageHeader} from "@/components/ui/AcadlyxDesignSystem";
import {getCurrentUser} from "@/lib/auth";
import {
 addExitClearance,createExitCase,EmployeeExitCase,listExitCases,listMyExitCases,
 prepareExitSettlement,recordExitSettlementPaid,reviewExitCase,startExitReview,updateExitClearance,
} from "@/lib/hrEmployeeExitApi";
const roles=["HR","FACULTY","INSTITUTION_ADMIN","CHAIRMAN","MANAGEMENT","DIRECTOR","DEAN","REGISTRAR","HOD","ACCOUNTS","ADMISSIONS","EXAMINATION","LIBRARIAN","PLACEMENT","IT"];
const tone:Record<string,string>={SUBMITTED:"bg-amber-50 text-amber-700",IN_REVIEW:"bg-blue-50 text-blue-700",CLEARANCE_PENDING:"bg-amber-50 text-amber-700",SETTLEMENT_PENDING:"bg-violet-50 text-violet-700",COMPLETED:"bg-emerald-50 text-emerald-700",REJECTED:"bg-rose-50 text-rose-700",CANCELLED:"bg-slate-100 text-slate-500"};
const formatMoney=(v:string|number,currency="INR")=>new Intl.NumberFormat(undefined,{style:"currency",currency}).format(Number(v));
const date=(v:string)=>new Date(v).toLocaleDateString();
export default function HrEmployeeExitPage(){
 const [permissions,setPermissions]=useState<string[]>([]),[ownCases,setOwnCases]=useState<EmployeeExitCase[]>([]),[cases,setCases]=useState<EmployeeExitCase[]>([]);
 const [selectedId,setSelectedId]=useState(""),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState("");
 const [separationType,setSeparationType]=useState("RESIGNATION"),[noticeDate,setNoticeDate]=useState(new Date().toISOString().slice(0,10)),[lastDate,setLastDate]=useState(""),[reason,setReason]=useState("");
 const [clearanceTitle,setClearanceTitle]=useState(""),[clearanceDepartment,setClearanceDepartment]=useState("");
 const [settlement,setSettlement]=useState({unpaidSalary:"0",leaveEncashment:"0",gratuityAmount:"0",bonusAmount:"0",otherSettlement:"0",deductions:"0",recoveries:"0",settlementNote:""});
 const canSelf=permissions.includes("hr.exit.self"),canRead=permissions.includes("hr.exit.read"),canManage=permissions.includes("hr.exit.manage"),canSettle=permissions.includes("hr.exit.settle"),canPay=permissions.includes("hr.exit.pay");
 const selected=cases.find(x=>x.id===selectedId)||ownCases.find(x=>x.id===selectedId);
 const reload=useCallback(async()=>{
  setLoading(true);setError("");
  try{
   const user=await getCurrentUser();const grants=user?.permissions??[];setPermissions(grants);
   const jobs:Promise<unknown>[]=[];
   if(grants.includes("hr.exit.read"))jobs.push(listExitCases().then(r=>setCases(r.items)));
   else if(grants.includes("hr.exit.self"))jobs.push(listMyExitCases().then(r=>setOwnCases(r.items)));
   await Promise.all(jobs);
  }catch(err){setError(err instanceof Error?err.message:"Unable to load employee exit records");}
  finally{setLoading(false);}
 },[]);
 useEffect(()=>{void reload();},[reload]);
 async function submitExit(event:React.FormEvent<HTMLFormElement>){
  event.preventDefault();setSaving(true);setError("");
  try{await createExitCase({separationType,noticeDate,proposedLastWorkingDate:lastDate,reason});setReason("");await reload();}
  catch(err){setError(err instanceof Error?err.message:"Unable to submit exit request");}
  finally{setSaving(false);}
 }
 async function beginReview(item:EmployeeExitCase){
  try{await startExitReview(item.id);await reload();}
  catch(err){setError(err instanceof Error?err.message:"Unable to start exit review");}
 }
 async function approveExit(item:EmployeeExitCase,status:"CLEARANCE_PENDING"|"REJECTED"){
  const reviewNote=window.prompt(status==="REJECTED"?"Reason for rejection":"Review note")||"";
  if(status==="REJECTED"&&!reviewNote.trim())return;
  const approvedLastWorkingDate=status==="CLEARANCE_PENDING"?(window.prompt("Approved last working date (YYYY-MM-DD)",item.proposedLastWorkingDate)||item.proposedLastWorkingDate):undefined;
  try{await reviewExitCase(item.id,{status,approvedLastWorkingDate,reviewNote});await reload();}
  catch(err){setError(err instanceof Error?err.message:"Unable to review exit request");}
 }
 async function addClearance(){
  if(!selectedId||!clearanceTitle.trim())return;
  try{await addExitClearance(selectedId,{title:clearanceTitle.trim(),department:clearanceDepartment||undefined,isRequired:true});setClearanceTitle("");setClearanceDepartment("");await reload();}
  catch(err){setError(err instanceof Error?err.message:"Unable to add clearance item");}
 }
 async function clearItem(item:NonNullable<EmployeeExitCase["checklist"]>[number],status:"CLEARED"|"WAIVED"){
  const note=status==="WAIVED"?window.prompt("Reason for waiver")||"":window.prompt("Clearance note (optional)")||"";
  if(status==="WAIVED"&&!note.trim())return;
  try{await updateExitClearance(item.id,{status,note});await reload();}
  catch(err){setError(err instanceof Error?err.message:"Unable to update clearance");}
 }
 async function prepareSettlement(){
  if(!selected)return;
  const numeric={unpaidSalary:Number(settlement.unpaidSalary),leaveEncashment:Number(settlement.leaveEncashment),gratuityAmount:Number(settlement.gratuityAmount),bonusAmount:Number(settlement.bonusAmount),otherSettlement:Number(settlement.otherSettlement),deductions:Number(settlement.deductions),recoveries:Number(settlement.recoveries)};
  try{await prepareExitSettlement(selected.id,{...numeric,currency:"INR",settlementNote:settlement.settlementNote||undefined});await reload();}
  catch(err){setError(err instanceof Error?err.message:"Unable to prepare final settlement");}
 }
 async function markPaid(){
  if(!selected)return;
  const paymentReference=window.prompt("Payment reference")||"";
  const relievingCertificateReference=window.prompt("Relieving certificate reference")||"";
  const experienceCertificateReference=window.prompt("Experience certificate reference")||"";
  if(!paymentReference.trim()||!relievingCertificateReference.trim()||!experienceCertificateReference.trim())return;
  try{await recordExitSettlementPaid(selected.id,{paymentReference,relievingCertificateReference,experienceCertificateReference});await reload();}
  catch(err){setError(err instanceof Error?err.message:"Unable to record exit settlement payment");}
 }
 const list=canRead?cases:ownCases;
 return <DashboardShell title="Employee Exit" subtitle="Exit approvals, clearances and final settlement" allowedRoles={roles}>
 <PageContainer className="space-y-5">
  <PageHeader title="Employee Exit" breadcrumb={<><Link href="/hr">HR Management</Link><span className="mx-2 text-slate-400">/</span><span>Employee Exit</span></>} actions={<Button type="button" variant="secondary" onClick={()=>void reload()}>Refresh</Button>}/>
  {error?<ErrorState description={error}/>:null}
  {canSelf?<Card title="Submit resignation or separation request"><form onSubmit={submitExit} className="grid gap-3 md:grid-cols-4">
   <select className="input" value={separationType} onChange={e=>setSeparationType(e.target.value)}>{["RESIGNATION","RETIREMENT","CONTRACT_END","TERMINATION"].map(x=><option key={x}>{x}</option>)}</select>
   <label className="grid gap-1 text-xs text-slate-500">Notice date<input className="input" type="date" required value={noticeDate} onChange={e=>setNoticeDate(e.target.value)}/></label>
   <label className="grid gap-1 text-xs text-slate-500">Proposed last working date<input className="input" type="date" required value={lastDate} onChange={e=>setLastDate(e.target.value)}/></label>
   <input className="input md:col-span-3" required minLength={10} maxLength={3000} placeholder="Reason for separation" value={reason} onChange={e=>setReason(e.target.value)}/>
   <Button type="submit" loading={saving}>Submit request</Button>
  </form></Card>:null}
  {loading?<LoadingState label="Loading exit cases"/>:null}
  <Card title={canRead?"Institution exit cases":"My exit requests"}>
   {list.length?<div className="divide-y divide-slate-100">{list.map(item=><div key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
    <div><p className="font-semibold">{item.caseNumber} · {item.employeeProfile?.user.firstName??"Your"} {item.employeeProfile?.user.lastName??"request"}</p><p className="text-xs text-slate-500">{item.separationType} · Notice {date(item.noticeDate)} · Proposed last day {date(item.proposedLastWorkingDate)} · Net settlement {formatMoney(item.netSettlement,item.settlementCurrency)}</p></div>
    <div className="flex flex-wrap items-center gap-2"><span className={"rounded-full px-2 py-1 text-xs "+tone[item.status]}>{item.status.replaceAll("_"," ")}</span><Button type="button" variant="secondary" className="px-3 py-1.5 text-xs" onClick={()=>setSelectedId(item.id)}>Details</Button>{canManage&&item.status==="SUBMITTED"?<Button type="button" className="px-3 py-1.5 text-xs" onClick={()=>void beginReview(item)}>Start review</Button>:null}{canManage&&item.status==="IN_REVIEW"?<><Button type="button" className="px-3 py-1.5 text-xs" onClick={()=>void approveExit(item,"CLEARANCE_PENDING")}>Approve</Button><Button type="button" variant="secondary" className="px-3 py-1.5 text-xs" onClick={()=>void approveExit(item,"REJECTED")}>Reject</Button></>:null}</div>
   </div>)}</div>:<EmptyState title="No exit cases" description="Employee exit requests appear here after submission. No sample records are shown."/>}
  </Card>
  {selected?<Card title={"Exit details · "+selected.caseNumber} action={<Button type="button" variant="ghost" onClick={()=>setSelectedId("")}>Close</Button>}>
   <div className="grid gap-3 text-sm md:grid-cols-3"><p>Employee: {selected.employeeProfile?.user.firstName} {selected.employeeProfile?.user.lastName}</p><p>Last working date: {selected.approvedLastWorkingDate?date(selected.approvedLastWorkingDate):"Awaiting approval"}</p><p>Status: {selected.status}</p><p>Reason: {selected.reason}</p><p>Review note: {selected.reviewNote??"—"}</p></div>
   {selected.status==="CLEARANCE_PENDING"&&canManage?<div className="mt-5 border-t border-slate-100 pt-4"><h3 className="mb-3 font-semibold">Clearance checklist</h3><div className="mb-3 flex flex-wrap gap-2"><input className="input" placeholder="Clearance item" value={clearanceTitle} onChange={e=>setClearanceTitle(e.target.value)}/><input className="input" placeholder="Department" value={clearanceDepartment} onChange={e=>setClearanceDepartment(e.target.value)}/><Button type="button" onClick={()=>void addClearance()}>Add required item</Button></div>{selected.checklist?.map(item=><div key={item.id} className="flex flex-wrap justify-between gap-2 border-b border-slate-100 py-2"><div><p className="font-medium">{item.title} · {item.department??"—"}</p><p className="text-xs text-slate-500">{item.status} · {item.note??""}</p></div>{item.status==="PENDING"?<div className="flex gap-2"><Button type="button" className="px-3 py-1.5 text-xs" onClick={()=>void clearItem(item,"CLEARED")}>Clear</Button><Button type="button" variant="secondary" className="px-3 py-1.5 text-xs" onClick={()=>void clearItem(item,"WAIVED")}>Waive</Button></div>:null}</div>)}</div>:null}
   {selected.status==="CLEARANCE_PENDING"&&canSettle?<div className="mt-5 border-t border-slate-100 pt-4"><h3 className="mb-3 font-semibold">Final settlement breakdown</h3><div className="grid gap-3 sm:grid-cols-4">{(["unpaidSalary","leaveEncashment","gratuityAmount","bonusAmount","otherSettlement","deductions","recoveries"] as const).map(key=><label key={key} className="grid gap-1 text-xs text-slate-500">{key.replace(/[A-Z]/g,x=>" "+x).replace(/^./,x=>x.toUpperCase())}<input className="input" type="number" min="0" step="0.01" value={settlement[key]} onChange={e=>setSettlement({...settlement,[key]:e.target.value})}/></label>)}</div><input className="input mt-3 w-full" placeholder="Settlement review note" value={settlement.settlementNote} onChange={e=>setSettlement({...settlement,settlementNote:e.target.value})}/><Button type="button" className="mt-3" onClick={()=>void prepareSettlement()}>Prepare final settlement</Button><p className="mt-2 text-xs text-slate-500">Amounts are entered by authorized reviewers; ACADLYX does not assume legal gratuity or leave-encashment formulas.</p></div>:null}
   {selected.status==="SETTLEMENT_PENDING"&&canPay?<div className="mt-5 border-t border-slate-100 pt-4"><p className="font-semibold">Net settlement: {formatMoney(selected.netSettlement,selected.settlementCurrency)}</p><Button type="button" className="mt-3" onClick={()=>void markPaid()}>Record payment and certificate references</Button></div>:null}
   {selected.checklist?.length?<div className="mt-4 border-t border-slate-100 pt-4"><p className="text-sm font-semibold">Clearance items: {selected.checklist.filter(x=>x.status==="CLEARED"||x.status==="WAIVED").length}/{selected.checklist.length} completed or waived</p></div>:null}
  </Card>:null}
 </PageContainer></DashboardShell>;
}
