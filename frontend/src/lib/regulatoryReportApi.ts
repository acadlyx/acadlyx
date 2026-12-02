import {authedDownload,authedFetch} from "./auth";
interface Envelope<T>{success:boolean;data:T}
interface PageEnvelope<T>{success:boolean;data:T[];meta:{page:number;pageSize:number;total:number;totalPages:number}}
export interface RegulatoryReport{
 id:string;reportType:"AISHE"|"NIRF";reportingPeriod:string;title:string;version:number;status:string;
 payload:Record<string,unknown>;sourceSnapshot:Record<string,unknown>;validationIssues:unknown;
 templateReference:string|null;mappingConfirmed:boolean;mappingConfirmedAt:string|null;validatedAt:string|null;
 submittedAt:string|null;submissionReference:string|null;createdAt:string;
 createdBy?:{firstName:string;lastName:string};mappingConfirmedBy?:{firstName:string;lastName:string};
}
export interface RegulatoryAttachment{id:string;title:string;fileAsset:{id:string;originalName:string;mimeType:string;size:number;createdAt:string};uploadedBy:{firstName:string;lastName:string};createdAt:string}
export interface ReportEvent{id:string;fromStatus:string|null;toStatus:string;note:string|null;createdAt:string;changedBy:{firstName:string;lastName:string}}
export interface PageResult<T>{items:T[];total:number;page:number;pageSize:number;totalPages:number}
function page<T>(r:PageEnvelope<T>):PageResult<T>{return {items:r.data,...r.meta}}
const root="/regulatory-reports";
export async function listRegulatoryReports(filters:{reportType?:string;reportingPeriod?:string;status?:string}={}){
 const q=new URLSearchParams({page:"1",pageSize:"100"});for(const [k,v] of Object.entries(filters))if(v)q.set(k,v);
 return page(await authedFetch<PageEnvelope<RegulatoryReport>>(root+"?"+q.toString()));
}
export async function createRegulatoryReport(input:{reportType:"AISHE"|"NIRF";reportingPeriod:string;title:string}){
 return (await authedFetch<Envelope<RegulatoryReport>>(root,{method:"POST",body:JSON.stringify(input)})).data;
}
export async function reviseRegulatoryReport(id:string,input:{metrics:{totalStudents:number;totalEmployees:number;totalDepartments:number;totalPrograms:number;totalCourses:number};overrideReason:string}){
 return (await authedFetch<Envelope<RegulatoryReport>>(root+"/"+id+"/revise",{method:"POST",body:JSON.stringify(input)})).data;
}
export async function confirmRegulatoryTemplate(id:string,templateReference:string){
 return (await authedFetch<Envelope<RegulatoryReport>>(root+"/"+id+"/confirm-template",{method:"POST",body:JSON.stringify({templateReference})})).data;
}
export async function validateRegulatoryReport(id:string){
 return (await authedFetch<Envelope<RegulatoryReport>>(root+"/"+id+"/validate",{method:"POST",body:JSON.stringify({})})).data;
}
export async function updateRegulatorySubmission(id:string,input:{status:"SUBMITTED"|"ACKNOWLEDGED"|"RETURNED";submissionReference?:string;note?:string}){
 return (await authedFetch<Envelope<RegulatoryReport>>(root+"/"+id+"/submission",{method:"PATCH",body:JSON.stringify(input)})).data;
}
export async function listRegulatoryEvents(id:string){
 return page(await authedFetch<PageEnvelope<ReportEvent>>(root+"/"+id+"/events?page=1&pageSize=100"));
}

export async function uploadRegulatoryFile(reportId:string,file:File){
 const form=new FormData();form.append("file",file);form.append("module","regulatory");form.append("referenceId",reportId);
 return (await authedFetch<Envelope<{id:string;originalName:string}>>("/files",{method:"POST",body:form})).data;
}
export async function attachRegulatoryFile(reportId:string,input:{fileAssetId:string;title:string}){
 return (await authedFetch<Envelope<RegulatoryAttachment>>(root+"/"+reportId+"/attachments",{method:"POST",body:JSON.stringify(input)})).data;
}
export async function listRegulatoryAttachments(reportId:string){
 return (await authedFetch<Envelope<RegulatoryAttachment[]>>(root+"/"+reportId+"/attachments")).data;
}
export async function getRegulatoryFile(fileId:string){
 return (await authedFetch<Envelope<{id:string;url:string;originalName:string}>>("/files/"+fileId)).data;
}

export async function downloadRegulatoryReportWorkbook(reportId:string) {
 return authedDownload(root+"/"+reportId+"/export.xlsx");
}
