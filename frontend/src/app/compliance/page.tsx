"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { getCurrentUser } from "@/lib/auth";
import {
  closeComplianceItem, ComplianceDashboard, ComplianceEvent, ComplianceItem,
  createComplianceItem, getComplianceDashboard, listComplianceEvents, listComplianceItems,
  openComplianceItem, reviewComplianceItem, submitComplianceItem, attestComplianceItem,
  waiveComplianceItem, updateComplianceItem, uploadComplianceEvidence,
} from "@/lib/complianceRegisterApi";

const allowedRoles = ["INSTITUTION_ADMIN","CHAIRMAN","MANAGEMENT","DIRECTOR","DEAN","REGISTRAR","HOD","HR","ACCOUNTS","IT"];
const statusClass: Record<string,string> = {
  DRAFT:"bg-slate-100 text-slate-700", OPEN:"bg-blue-50 text-blue-700",
  IN_REVIEW:"bg-amber-50 text-amber-800", APPROVED:"bg-violet-50 text-violet-700",
  COMPLIANT:"bg-emerald-50 text-emerald-700", RETURNED:"bg-rose-50 text-rose-700",
  WAIVED:"bg-slate-100 text-slate-600", CLOSED:"bg-slate-100 text-slate-500",
};
const label = (value: string) => value.replaceAll("_"," ").toLowerCase().replace(/\b\w/g,(c)=>c.toUpperCase());
const dateLabel = (value: string | null) => value ? new Date(value).toLocaleDateString() : "No due date";

export default function ComplianceRegisterPage() {
  const [items,setItems] = useState<ComplianceItem[]>([]);
  const [dashboard,setDashboard] = useState<ComplianceDashboard | null>(null);
  const [permissions,setPermissions] = useState<string[]>([]);
  const [actorId,setActorId] = useState("");
  const [loading,setLoading] = useState(true);
  const [saving,setSaving] = useState(false);
  const [uploadingEvidenceId,setUploadingEvidenceId] = useState("");
  const [error,setError] = useState("");
  const [success,setSuccess] = useState("");
  const [statusFilter,setStatusFilter] = useState("");
  const [overdueOnly,setOverdueOnly] = useState(false);
  const [search,setSearch] = useState("");
  const [selected,setSelected] = useState<ComplianceItem | null>(null);
  const [events,setEvents] = useState<ComplianceEvent[]>([]);
  const [form,setForm] = useState({
    referenceCode:"",title:"",category:"STATUTORY",authority:"",requirement:"",
    frequency:"ANNUAL",riskLevel:"MEDIUM",dueDate:"",evidenceReference:"",
  });
  const has = (key:string) => permissions.includes(key);
  const canManage = has("compliance.manage");
  const canSubmit = has("compliance.submit");
  const canReview = has("compliance.review");
  const canApprove = has("compliance.approve");

  const reload = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const current = await getCurrentUser();
      setPermissions(current.permissions ?? []);
      setActorId(current.id);
      const [summary, result] = await Promise.all([
        getComplianceDashboard(),
        listComplianceItems({ status: statusFilter || undefined, overdueOnly: overdueOnly || undefined, search: search || undefined }),
      ]);
      setDashboard(summary);
      setItems(result.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load compliance register");
    } finally { setLoading(false); }
  }, [statusFilter,overdueOnly,search]);

  useEffect(() => { void reload(); },[reload]);

  async function runAction(action:()=>Promise<unknown>,message:string) {
    setSaving(true);setError("");setSuccess("");
    try { await action();setSuccess(message);setSelected(null);setEvents([]);await reload(); }
    catch(err) { setError(err instanceof Error ? err.message : "The compliance action could not be completed"); }
    finally { setSaving(false); }
  }
  async function createRecord(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await runAction(async()=>{
      await createComplianceItem({
        ...form,ownerId:actorId,dueDate:form.dueDate || undefined,evidenceReference:form.evidenceReference || undefined,
      });
      setForm({referenceCode:"",title:"",category:"STATUTORY",authority:"",requirement:"",frequency:"ANNUAL",riskLevel:"MEDIUM",dueDate:"",evidenceReference:""});
    },"Compliance obligation added to the register");
  }
  async function attachEvidence(item: ComplianceItem, file?: File) {
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) {
      setError("Evidence files must be 25 MB or smaller");
      return;
    }
    setUploadingEvidenceId(item.id);
    setError("");
    setSuccess("");
    try {
      const stored = await uploadComplianceEvidence(file, item.id);
      await updateComplianceItem(item.id, { evidenceFileAssetId: stored.id });
      setSuccess("Private evidence file attached: " + stored.originalName);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to upload compliance evidence");
    } finally {
      setUploadingEvidenceId("");
    }
  }

  async function showHistory(item:ComplianceItem) {
    setSelected(item);setEvents([]);setError("");
    try { setEvents(await listComplianceEvents(item.id)); }
    catch(err) { setError(err instanceof Error ? err.message : "Unable to load item history"); }
  }
  function promptAction(item:ComplianceItem,kind:"submit"|"approve"|"return"|"attest"|"waive"|"close") {
    const promptText:Record<typeof kind,string> = {
      submit:"Add a note for the compliance reviewer",
      approve:"Review note and approval rationale",
      return:"Explain the corrections required",
      attest:"Record how this obligation was satisfied",
      waive:"Provide the formal reason for waiver",
      close:"Add a closure note",
    };
    const note=window.prompt(promptText[kind]);
    if(!note?.trim())return;
    if(kind==="submit")void runAction(()=>submitComplianceItem(item.id,note),"Submitted for compliance review");
    if(kind==="approve")void runAction(()=>reviewComplianceItem(item.id,"APPROVED",note),"Compliance item approved");
    if(kind==="return")void runAction(()=>reviewComplianceItem(item.id,"RETURNED",note),"Compliance item returned to its owner");
    if(kind==="attest")void runAction(()=>attestComplianceItem(item.id,note),"Compliance attestation recorded");
    if(kind==="waive")void runAction(()=>waiveComplianceItem(item.id,note),"Compliance item waived");
    if(kind==="close")void runAction(()=>closeComplianceItem(item.id,note),"Compliance item closed");
  }

  return (
    <DashboardShell title="Compliance Register" subtitle="Institutional obligations, evidence, review and approval" allowedRoles={allowedRoles}>
      <main className="mx-auto w-full max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm text-slate-500">Governance / Compliance</p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight text-slate-950">Compliance Register</h1>
            <p className="mt-1 text-sm text-slate-500">Track obligations, responsible owners, deadlines and evidence-backed approvals.</p>
          </div>
          <button type="button" onClick={()=>void reload()} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Refresh</button>
        </header>
        {error?<div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>:null}
        {success?<div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{success}</div>:null}

        {dashboard ? <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            ["Registered obligations",dashboard.total],
            ["Overdue",dashboard.overdue],
            ["Due in 30 days",dashboard.dueWithin30Days],
            ["Critical open",dashboard.criticalOpenItems],
          ].map(([name,value])=><div key={String(name)} className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-sm text-slate-500">{name}</p><p className="mt-2 text-2xl font-semibold tabular-nums text-slate-950">{value}</p>
          </div>)}
        </section>:null}

        {canManage?<form onSubmit={createRecord} className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 md:grid-cols-2 xl:grid-cols-4">
          <div className="md:col-span-2 xl:col-span-4"><h2 className="text-lg font-semibold text-slate-900">Register an obligation</h2><p className="text-sm text-slate-500">The creator is initially assigned as owner. Reassignment remains subject to institution permissions.</p></div>
          <input className="input" aria-label="Reference code" placeholder="Reference code" required maxLength={32} value={form.referenceCode} onChange={e=>setForm({...form,referenceCode:e.target.value.toUpperCase()})}/>
          <input className="input" aria-label="Obligation title" placeholder="Obligation title" required maxLength={180} value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/>
          <select className="input" aria-label="Category" value={form.category} onChange={e=>setForm({...form,category:e.target.value})}>{["STATUTORY","REGULATORY","POLICY","ACCREDITATION","SAFETY","DATA_PRIVACY","OTHER"].map(x=><option key={x} value={x}>{label(x)}</option>)}</select>
          <input className="input" aria-label="Authority" placeholder="Authority / regulator" required maxLength={180} value={form.authority} onChange={e=>setForm({...form,authority:e.target.value})}/>
          <textarea className="input md:col-span-2 xl:col-span-4" aria-label="Requirement" placeholder="Describe the required obligation and evidence expected" required rows={3} maxLength={5000} value={form.requirement} onChange={e=>setForm({...form,requirement:e.target.value})}/>
          <select className="input" aria-label="Frequency" value={form.frequency} onChange={e=>setForm({...form,frequency:e.target.value})}>{["ONE_TIME","MONTHLY","QUARTERLY","HALF_YEARLY","ANNUAL","ONGOING"].map(x=><option key={x} value={x}>{label(x)}</option>)}</select>
          <select className="input" aria-label="Risk level" value={form.riskLevel} onChange={e=>setForm({...form,riskLevel:e.target.value})}>{["LOW","MEDIUM","HIGH","CRITICAL"].map(x=><option key={x} value={x}>{label(x)}</option>)}</select>
          <label className="text-xs text-slate-500">Due date<input className="input mt-1" type="date" value={form.dueDate} onChange={e=>setForm({...form,dueDate:e.target.value})}/></label>
          <input className="input" aria-label="External evidence reference" placeholder="Evidence URL (optional)" type="url" maxLength={500} value={form.evidenceReference} onChange={e=>setForm({...form,evidenceReference:e.target.value})}/>
          <div className="flex items-end"><button className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50" disabled={saving}>{saving?"Saving…":"Add obligation"}</button></div>
        </form>:null}

        <section className="rounded-2xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
            <div><h2 className="font-semibold text-slate-900">Obligations</h2><p className="text-xs text-slate-500">{items.length} records in this view</p></div>
            <div className="flex flex-wrap gap-2">
              <input className="input min-w-40" aria-label="Search compliance register" placeholder="Search title or reference" value={search} onChange={e=>setSearch(e.target.value)}/>
              <select className="input" aria-label="Filter status" value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="">All statuses</option>{["DRAFT","OPEN","IN_REVIEW","APPROVED","COMPLIANT","RETURNED","WAIVED","CLOSED"].map(x=><option key={x} value={x}>{label(x)}</option>)}</select>
              <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 text-xs text-slate-600"><input type="checkbox" checked={overdueOnly} onChange={e=>setOverdueOnly(e.target.checked)}/> Overdue only</label>
            </div>
          </div>
          {loading?<p className="px-5 py-8 text-sm text-slate-500">Loading compliance register…</p>:items.length?(
            <div className="divide-y divide-slate-100">
              {items.map(item=><article key={item.id} className="space-y-3 px-5 py-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2"><p className="font-semibold text-slate-900">{item.title}</p><span className="text-xs text-slate-500">{item.referenceCode}</span></div>
                    <p className="mt-1 text-sm text-slate-600">{item.authority} · {label(item.category)} · {label(item.frequency)}</p>
                    <p className="mt-1 text-xs text-slate-500">Owner: {item.owner.firstName} {item.owner.lastName} · Due: {dateLabel(item.dueDate)} · Risk: {label(item.riskLevel)}</p>
                  </div>
                  <div className="flex items-center gap-2"><span className={"rounded-full px-2.5 py-1 text-xs font-semibold "+(statusClass[item.status]||"bg-slate-100 text-slate-600")}>{label(item.status)}</span>{item.isOverdue?<span className="rounded-full bg-rose-50 px-2 py-1 text-xs font-semibold text-rose-700">Overdue</span>:null}</div>
                </div>
                <p className="text-sm text-slate-600">{item.requirement}</p>
                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                  <span>{item.evidenceFileAssetId ? "Private evidence attached" : "No private file attached"}</span>
                  {item.evidenceReference ? <a href={item.evidenceReference} target="_blank" rel="noreferrer" className="underline underline-offset-2">External evidence</a> : null}
                  {canManage && ["DRAFT", "OPEN", "RETURNED"].includes(item.status) ? (
                    <label className="cursor-pointer rounded-lg border border-slate-200 px-3 py-2 font-semibold text-slate-700 hover:bg-slate-50">
                      {uploadingEvidenceId === item.id ? "Uploading…" : item.evidenceFileAssetId ? "Replace evidence file" : "Upload evidence file"}
                      <input
                        className="sr-only"
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg,.webp,.csv,.xlsx"
                        disabled={Boolean(uploadingEvidenceId) || saving}
                        onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; void attachEvidence(item, file); }}
                      />
                    </label>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={()=>void showHistory(item)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700">History ({item._count?.events??0})</button>
                  {canManage&&item.status==="DRAFT"?<button type="button" disabled={saving} onClick={()=>void runAction(()=>openComplianceItem(item.id),"Obligation opened for owner action")} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold">Open</button>:null}
                  {canSubmit&&["OPEN","RETURNED"].includes(item.status)&&item.ownerId===actorId?<button type="button" disabled={saving} onClick={()=>promptAction(item,"submit")} className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white">Submit for review</button>:null}
                  {canReview&&item.status==="IN_REVIEW"&&item.ownerId!==actorId?<button type="button" disabled={saving} onClick={()=>promptAction(item,"approve")} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white">Approve</button>:null}
                  {canReview&&item.status==="IN_REVIEW"&&item.ownerId!==actorId?<button type="button" disabled={saving} onClick={()=>promptAction(item,"return")} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold">Return</button>:null}
                  {canSubmit&&item.status==="APPROVED"&&item.ownerId===actorId?<button type="button" disabled={saving} onClick={()=>promptAction(item,"attest")} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white">Attest compliance</button>:null}
                  {canApprove&&["OPEN","IN_REVIEW","APPROVED","RETURNED"].includes(item.status)?<button type="button" disabled={saving} onClick={()=>promptAction(item,"waive")} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold">Waive</button>:null}
                  {canApprove&&["COMPLIANT","WAIVED"].includes(item.status)?<button type="button" disabled={saving} onClick={()=>promptAction(item,"close")} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold">Close</button>:null}
                </div>
              </article>)}
            </div>
          ):<p className="px-5 py-10 text-center text-sm text-slate-500">No compliance obligations match this view.</p>}
        </section>

        {selected?<section className="rounded-2xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4"><div><h2 className="font-semibold text-slate-900">Audit history</h2><p className="text-xs text-slate-500">{selected.referenceCode} · {selected.title}</p></div><button type="button" onClick={()=>{setSelected(null);setEvents([]);}} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold">Close</button></div>
          {events.length?<div className="divide-y divide-slate-100">{events.map(event=><div key={event.id} className="px-5 py-3"><div className="flex flex-wrap justify-between gap-2"><p className="text-sm font-medium text-slate-800">{event.fromStatus?label(event.fromStatus)+" → ":""}{label(event.toStatus)}</p><time className="text-xs text-slate-500">{dateLabel(event.createdAt)}</time></div><p className="mt-1 text-xs text-slate-500">{event.changedBy.firstName} {event.changedBy.lastName}{event.note?" · "+event.note:""}</p></div>)}</div>:<p className="px-5 py-6 text-sm text-slate-500">No lifecycle events are available.</p>}
        </section>:null}
      </main>
    </DashboardShell>
  );
}
