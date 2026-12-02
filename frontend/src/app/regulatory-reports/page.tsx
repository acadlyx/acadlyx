"use client";
import {useCallback,useEffect,useState} from "react";
import Link from "next/link";
import {DashboardShell} from "@/components/dashboard/DashboardShell";
import {Button,Card,EmptyState,ErrorState,LoadingState,PageContainer,PageHeader} from "@/components/ui/AcadlyxDesignSystem";
import {getCurrentUser} from "@/lib/auth";
import {
 attachRegulatoryFile,createRegulatoryReport,getRegulatoryFile,listRegulatoryAttachments,listRegulatoryEvents,listRegulatoryReports,RegulatoryAttachment,RegulatoryReport,ReportEvent,uploadRegulatoryFile,downloadRegulatoryReportWorkbook,
 reviseRegulatoryReport,confirmRegulatoryTemplate,validateRegulatoryReport,updateRegulatorySubmission,
} from "@/lib/regulatoryReportApi";
const tone:Record<string,string>={DRAFT:"bg-slate-100 text-slate-700",VALIDATION_PENDING:"bg-amber-50 text-amber-700",READY:"bg-blue-50 text-blue-700",SUBMITTED:"bg-violet-50 text-violet-700",ACKNOWLEDGED:"bg-emerald-50 text-emerald-700",RETURNED:"bg-rose-50 text-rose-700",ARCHIVED:"bg-slate-100 text-slate-500"};
const metrics=["totalStudents","totalEmployees","totalDepartments","totalPrograms","totalCourses"] as const;
const label:Record<typeof metrics[number],string>={totalStudents:"Students",totalEmployees:"Employees",totalDepartments:"Departments",totalPrograms:"Programmes",totalCourses:"Courses"};
export default function RegulatoryReportsPage(){
 const [permissions,setPermissions]=useState<string[]>([]);
 const [reports,setReports]=useState<RegulatoryReport[]>([]);
 const [events,setEvents]=useState<ReportEvent[]>([]);
 const [attachments,setAttachments]=useState<RegulatoryAttachment[]>([]);
 const [attachmentFile,setAttachmentFile]=useState<File|null>(null);
 const [attachmentTitle,setAttachmentTitle]=useState("");
 const [selectedId,setSelectedId]=useState("");
 const [loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState("");
 const [reportType,setReportType]=useState<"AISHE"|"NIRF">("AISHE");
 const [period,setPeriod]=useState(new Date().getFullYear().toString());
 const [title,setTitle]=useState("");
 const [metricsForm,setMetricsForm]=useState({totalStudents:"0",totalEmployees:"0",totalDepartments:"0",totalPrograms:"0",totalCourses:"0"});
 const [overrideReason,setOverrideReason]=useState("");
 const selected=reports.find(r=>r.id===selectedId);
 const canRead=permissions.includes("regulatory.read");
 const canManage=permissions.includes("regulatory.manage");
 const canValidate=permissions.includes("regulatory.validate");
 const canSubmit=permissions.includes("regulatory.submit");
 const reload=useCallback(async()=>{
  setLoading(true);setError("");
  try{const current=await getCurrentUser();const grants=current?.permissions??[];setPermissions(grants);if(grants.includes("regulatory.read"))setReports((await listRegulatoryReports()).items);}
  catch(err){setError(err instanceof Error?err.message:"Unable to load regulatory reports");}
  finally{setLoading(false);}
 },[]);
 useEffect(()=>{void reload();},[reload]);
 useEffect(()=>{if(selectedId){listRegulatoryEvents(selectedId).then(r=>setEvents(r.items)).catch(err=>setError(err instanceof Error?err.message:"Unable to load report history"));listRegulatoryAttachments(selectedId).then(setAttachments).catch(err=>setError(err instanceof Error?err.message:"Unable to load report attachments"));}else{setEvents([]);setAttachments([]);}},[selectedId]);
 useEffect(()=>{
  if(!selected)return;
  const payload=selected.payload as {metrics?:Record<string,unknown>};
  const metrics=payload.metrics??{};
  setMetricsForm({
   totalStudents:String(metrics.totalStudents??"0"),
   totalEmployees:String(metrics.totalEmployees??"0"),
   totalDepartments:String(metrics.totalDepartments??"0"),
   totalPrograms:String(metrics.totalPrograms??"0"),
   totalCourses:String(metrics.totalCourses??"0"),
  });
 },[selectedId]);
 async function createReport(event:React.FormEvent<HTMLFormElement>){
  event.preventDefault();setSaving(true);setError("");
  try{const row=await createRegulatoryReport({reportType,reportingPeriod:period,title:title.trim()});setTitle("");await reload();setSelectedId(row.id);}
  catch(err){setError(err instanceof Error?err.message:"Unable to create report snapshot");}
  finally{setSaving(false);}
 }
 async function revise(event:React.FormEvent<HTMLFormElement>){
  event.preventDefault();if(!selected)return;
  if(!overrideReason.trim()){setError("A reason is required for report corrections");return;}
  setSaving(true);setError("");
  try{
   const row=await reviseRegulatoryReport(selected.id,{metrics:{totalStudents:Number(metricsForm.totalStudents),totalEmployees:Number(metricsForm.totalEmployees),totalDepartments:Number(metricsForm.totalDepartments),totalPrograms:Number(metricsForm.totalPrograms),totalCourses:Number(metricsForm.totalCourses)},overrideReason});
   setOverrideReason("");await reload();setSelectedId(row.id);
  }catch(err){setError(err instanceof Error?err.message:"Unable to create report revision");}
  finally{setSaving(false);}
 }
 async function confirmTemplate(){
  if(!selected)return;
  const reference=window.prompt("Enter the official template name, version or source reference");
  if(!reference?.trim())return;
  try{await confirmRegulatoryTemplate(selected.id,reference.trim());await reload();}
  catch(err){setError(err instanceof Error?err.message:"Unable to confirm template mapping");}
 }
 async function runValidation(){
  if(!selected)return;
  try{await validateRegulatoryReport(selected.id);await reload();}
  catch(err){setError(err instanceof Error?err.message:"Unable to validate report");}
 }
 async function addAttachment(event:React.FormEvent<HTMLFormElement>){
  event.preventDefault();if(!selected||!attachmentFile||!attachmentTitle.trim())return;
  setSaving(true);setError("");
  try{
   const uploaded=await uploadRegulatoryFile(selected.id,attachmentFile);
   await attachRegulatoryFile(selected.id,{fileAssetId:uploaded.id,title:attachmentTitle.trim()});
   setAttachmentTitle("");setAttachmentFile(null);setAttachments(await listRegulatoryAttachments(selected.id));
  }catch(err){setError(err instanceof Error?err.message:"Unable to attach supporting document");}
  finally{setSaving(false);}
 }
 async function downloadWorkbook(){
  if(!selected)return;
  try{
   const result=await downloadRegulatoryReportWorkbook(selected.id);
   const url=URL.createObjectURL(result.blob);
   const link=document.createElement("a");
   link.href=url;link.download=result.filename;link.click();
   URL.revokeObjectURL(url);
  }catch(err){setError(err instanceof Error?err.message:"Unable to download regulatory preparation workbook");}
 }
 async function openAttachment(fileId:string){
  try{const file=await getRegulatoryFile(fileId);window.location.assign(file.url);}
  catch(err){setError(err instanceof Error?err.message:"Unable to open supporting document");}
 }
 async function changeSubmission(status:"SUBMITTED"|"ACKNOWLEDGED"|"RETURNED"){
  if(!selected)return;
  let submissionReference:string|undefined;
  if(status==="SUBMITTED"){submissionReference=window.prompt("Enter the government portal submission reference")||"";if(!submissionReference.trim())return;}
  const note=status==="RETURNED"?window.prompt("Reason for return")||"":undefined;
  if(status==="RETURNED"&&!note?.trim())return;
  try{await updateRegulatorySubmission(selected.id,{status,submissionReference,note});await reload();}
  catch(err){setError(err instanceof Error?err.message:"Unable to update submission status");}
 }
 const sourceSnapshot=selected?.sourceSnapshot as {capturedAt?:string;sources?:Record<string,{model:string;count:number}>}|undefined;
 const issues=Array.isArray(selected?.validationIssues)?selected?.validationIssues as string[]:[];
 return <DashboardShell title="Regulatory Reports" subtitle="AISHE and NIRF preparation, validation and submission history" allowedRoles={["INSTITUTION_ADMIN","CHAIRMAN","MANAGEMENT","DIRECTOR","DEAN","REGISTRAR","HOD"]}>
 <PageContainer className="space-y-5">
  <PageHeader title="Regulatory Reports" breadcrumb={<><Link href="/dashboard">Institution</Link><span className="mx-2 text-slate-400">/</span><span>Regulatory Reports</span></>}/>
  {error?<ErrorState description={error}/>:null}
  {loading?<LoadingState label="Loading regulatory report history"/>:null}
  {canManage?<Card title="Create report snapshot"><form onSubmit={createReport} className="grid gap-3 md:grid-cols-3"><select className="input" value={reportType} onChange={e=>setReportType(e.target.value as "AISHE"|"NIRF")}><option value="AISHE">AISHE</option><option value="NIRF">NIRF</option></select><input className="input" required placeholder="Reporting period" value={period} onChange={e=>setPeriod(e.target.value)}/><input className="input" required placeholder="Report title" value={title} onChange={e=>setTitle(e.target.value)}/><Button type="submit" loading={saving}>Capture current database snapshot</Button></form><p className="mt-2 text-xs text-slate-500">Snapshot counts are sourced from ACADLYX records at creation time. This is not an official government template or filing.</p></Card>:null}
  <Card title="Historical report versions">
   {reports.length?<div className="divide-y divide-slate-100">{reports.map(row=><div key={row.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="font-semibold">{row.reportType} · {row.reportingPeriod} · v{row.version}</p><p className="text-xs text-slate-500">{row.title} · Captured {new Date(row.createdAt).toLocaleString()}</p></div><div className="flex items-center gap-2"><span className={"rounded-full px-2 py-1 text-xs "+tone[row.status]}>{row.status.replaceAll("_"," ")}</span><Button type="button" variant="secondary" className="px-3 py-1.5 text-xs" onClick={()=>setSelectedId(row.id)}>Open</Button></div></div>)}</div>:<EmptyState title="No reports prepared" description="Create an AISHE or NIRF snapshot from actual institutional records."/>}
  </Card>
  {selected?<Card title={selected.reportType+" · "+selected.reportingPeriod+" · version "+selected.version} action={<div className="flex flex-wrap items-center gap-2"><Button type="button" variant="secondary" onClick={()=>void downloadWorkbook()}>Export preparation workbook</Button><Button type="button" variant="ghost" onClick={()=>setSelectedId("")}>Close</Button></div>}>
   <p className="text-sm text-slate-600">{selected.title} · {selected.status}</p>
   {sourceSnapshot?.capturedAt?<p className="mt-2 text-xs text-slate-500">Source snapshot captured {new Date(sourceSnapshot.capturedAt).toLocaleString()}</p>:null}
   <div className="mt-4 border-t border-slate-100 pt-4">
    <h3 className="mb-2 font-semibold">Supporting documents</h3>
    {canManage&&["DRAFT","VALIDATION_PENDING","RETURNED"].includes(selected.status)?<form onSubmit={addAttachment} className="mb-3 flex flex-wrap gap-2">
     <input className="input min-w-48 flex-1" required placeholder="Document title" value={attachmentTitle} onChange={e=>setAttachmentTitle(e.target.value)}/>
     <input className="input max-w-xs" type="file" accept=".pdf,image/jpeg,image/png,image/webp,.csv,.xlsx" required onChange={e=>setAttachmentFile(e.target.files?.[0]??null)}/>
     <Button type="submit" loading={saving} disabled={!attachmentFile}>Attach private file</Button>
    </form>:null}
    {attachments.length?<ul className="divide-y divide-slate-100">{attachments.map(item=><li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2"><div><p className="text-sm font-semibold">{item.title}</p><p className="text-xs text-slate-500">{item.fileAsset.originalName} · {item.uploadedBy.firstName} {item.uploadedBy.lastName} · {new Date(item.createdAt).toLocaleString()}</p></div><Button type="button" variant="secondary" className="px-3 py-1.5 text-xs" onClick={()=>void openAttachment(item.fileAsset.id)}>Open</Button></li>)}</ul>:<p className="text-sm text-slate-500">No supporting documents attached.</p>}
   </div>
   {sourceSnapshot?.sources?<div className="mt-3 grid gap-2 md:grid-cols-5">{Object.entries(sourceSnapshot.sources).map(([key,value])=><div key={key} className="rounded-lg border border-slate-200 p-3"><p className="text-xs text-slate-500">{label[key as typeof metrics[number]]??key}</p><p className="text-lg font-semibold">{value.count.toLocaleString()}</p><p className="text-xs text-slate-400">{value.model}</p></div>)}</div>:null}
   {canManage&&["DRAFT","VALIDATION_PENDING","RETURNED"].includes(selected.status)?<form onSubmit={revise} className="mt-5 border-t border-slate-100 pt-4"><h3 className="mb-3 font-semibold">Review / correct source metrics</h3><div className="grid gap-3 md:grid-cols-5">{metrics.map(key=><label key={key} className="grid gap-1 text-xs text-slate-500">{label[key]}<input className="input" type="number" min="0" step="1" required value={metricsForm[key]} onChange={e=>setMetricsForm({...metricsForm,[key]:e.target.value})}/></label>)}</div><textarea className="input mt-3 w-full" rows={2} placeholder="Reason for correction / reconciliation" value={overrideReason} onChange={e=>setOverrideReason(e.target.value)}/><Button type="submit" className="mt-3" loading={saving}>Create new version</Button></form>:null}
   {canValidate&&["DRAFT","VALIDATION_PENDING","RETURNED"].includes(selected.status)?<div className="mt-5 border-t border-slate-100 pt-4"><h3 className="mb-2 font-semibold">External template mapping</h3><p className="text-sm text-slate-600">Mapping must be explicitly confirmed against the applicable government template version before internal validation can pass.</p><div className="mt-3 flex flex-wrap gap-2"><Button type="button" variant="secondary" onClick={()=>void confirmTemplate()}>Confirm template reference</Button><Button type="button" onClick={()=>void runValidation()}>Run validation</Button></div></div>:null}
   {issues.length?<div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3"><p className="font-semibold text-amber-800">Validation issues</p><ul className="list-disc pl-5 text-sm text-amber-900">{issues.map((issue,index)=><li key={index}>{issue}</li>)}</ul></div>:null}
   {canSubmit&&selected.status==="READY"?<Button type="button" className="mt-4" onClick={()=>void changeSubmission("SUBMITTED")}>Record external submission</Button>:null}
   {canSubmit&&selected.status==="SUBMITTED"?<div className="mt-4 flex gap-2"><Button type="button" onClick={()=>void changeSubmission("ACKNOWLEDGED")}>Record acknowledgement</Button><Button type="button" variant="secondary" onClick={()=>void changeSubmission("RETURNED")}>Record returned report</Button></div>:null}
   {events.length?<div className="mt-5 border-t border-slate-100 pt-4"><h3 className="mb-2 font-semibold">Version and status history</h3><ul className="divide-y divide-slate-100">{events.map(event=><li key={event.id} className="py-2"><p className="text-sm font-semibold">{event.fromStatus??"Created"} → {event.toStatus}</p><p className="text-xs text-slate-500">{new Date(event.createdAt).toLocaleString()} · {event.changedBy.firstName} {event.changedBy.lastName}</p>{event.note?<p className="text-xs text-slate-600">{event.note}</p>:null}</li>)}</ul></div>:null}
  </Card>:null}
 </PageContainer></DashboardShell>;
}
