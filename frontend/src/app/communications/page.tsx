"use client";

import { useCallback, useEffect, useState } from "react";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { getCurrentUser } from "@/lib/auth";
import {
  CommunicationConsent, CommunicationDelivery, listCommunicationDeliveries,
  listMyCommunicationConsents, setMyCommunicationConsent, sendCommunication,
} from "@/lib/communicationsApi";

const allowedRoles = ["INSTITUTION_ADMIN","CHAIRMAN","MANAGEMENT","DIRECTOR","DEAN","REGISTRAR","HOD","FACULTY","ACCOUNTS","HR","ADMISSIONS","EXAMINATION","LIBRARIAN","PLACEMENT","IT","CMS","STUDENT","PARENT","CLUB_PRESIDENT"];
const channels = [
  { value:"EMAIL" as const, label:"Email" },
  { value:"SMS" as const, label:"SMS" },
  { value:"WHATSAPP" as const, label:"WhatsApp" },
];
const purposes = [
  { value:"ACADEMIC",label:"Academic updates",description:"Timetable, attendance, examination and academic notices" },
  { value:"FINANCE",label:"Finance",description:"Fee invoices, receipts, refunds and payment reminders" },
  { value:"HR",label:"Human resources",description:"Employee onboarding, payroll and HR workflow notifications" },
  { value:"SECURITY",label:"Security",description:"Account and campus safety notifications" },
  { value:"TRANSACTIONAL",label:"Service transactions",description:"Requested service confirmations and workflow status updates" },
  { value:"MARKETING",label:"Promotional messages",description:"Product, event, campaign and promotional communication" },
  { value:"GENERAL",label:"General institutional updates",description:"Other non-category institutional communication" },
];
const consentKey = (channel:string,purpose:string) => channel+":"+purpose;
const statusClass:Record<string,string> = {
  SENT:"bg-blue-50 text-blue-700",DELIVERED:"bg-emerald-50 text-emerald-700",
  FAILED:"bg-rose-50 text-rose-700",BOUNCED:"bg-rose-50 text-rose-700",QUEUED:"bg-slate-100 text-slate-700",
};

export default function CommunicationsPage() {
  const [consents,setConsents] = useState<CommunicationConsent[]>([]);
  const [deliveries,setDeliveries] = useState<CommunicationDelivery[]>([]);
  const [canRead,setCanRead] = useState(false);
  const [canSend,setCanSend] = useState(false);
  const [recipientId,setRecipientId] = useState("");
  const [channel,setChannel] = useState<"EMAIL"|"SMS"|"WHATSAPP">("EMAIL");
  const [purpose,setPurpose] = useState("ACADEMIC");
  const [subject,setSubject] = useState("");
  const [body,setBody] = useState("");
  const [sending,setSending] = useState(false);
  const [loading,setLoading] = useState(true);
  const [pending,setPending] = useState("");
  const [error,setError] = useState("");
  const [success,setSuccess] = useState("");

  const reload = useCallback(async () => {
    setLoading(true);setError("");
    try {
      const current = await getCurrentUser();
      setCanRead((current.permissions ?? []).includes("communication.read"));
      setCanSend((current.permissions ?? []).includes("communication.send"));
      const [preferences,history] = await Promise.all([
        listMyCommunicationConsents(),
        (current.permissions ?? []).includes("communication.read")
          ? listCommunicationDeliveries()
          : Promise.resolve([] as CommunicationDelivery[]),
      ]);
      setConsents(preferences);
      setDeliveries(history);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load communication preferences");
    } finally { setLoading(false); }
  },[]);
  useEffect(()=>{void reload();},[reload]);

  function granted(channel:string,purpose:string) {
    return consents.find(item=>item.channel===channel&&item.purpose===purpose)?.status==="GRANTED";
  }
  async function toggle(channel:"EMAIL"|"SMS"|"WHATSAPP",purpose:string) {
    const key=consentKey(channel,purpose);
    const next=!granted(channel,purpose);
    setPending(key);setError("");setSuccess("");
    try {
      await setMyCommunicationConsent({channel,purpose,granted:next,source:"SELF_SERVICE"});
      setSuccess((next?"Opted in to ":"Opted out of ")+channel+" · "+purpose.replaceAll("_"," ").toLowerCase());
      await reload();
    } catch(err) {
      setError(err instanceof Error?err.message:"Unable to update consent");
    } finally { setPending(""); }
  }

  async function submitMessage(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSending(true);setError("");setSuccess("");
    try {
      const delivery=await sendCommunication({
        userId: recipientId.trim(), channel, purpose,
        subject: channel === "EMAIL" ? subject.trim() : subject.trim() || undefined,
        body,
      });
      setSuccess("Message accepted by " + delivery.provider + " · " + delivery.status + " · " + delivery.recipientMasked);
      setRecipientId("");setSubject("");setBody("");
      await reload();
    } catch(err) {
      setError(err instanceof Error ? err.message : "Unable to submit message");
    } finally { setSending(false); }
  }

  return (
    <DashboardShell title="Communication Preferences" subtitle="Manage consent for institutional email, SMS and WhatsApp messages" allowedRoles={allowedRoles}>
      <main className="mx-auto w-full max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm text-slate-500">My account / Communication settings</p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight text-slate-950">Communication Preferences</h1>
            <p className="mt-1 max-w-2xl text-sm text-slate-500">Choose which types of institutional communication you agree to receive and through which channels.</p>
          </div>
          <button type="button" onClick={()=>void reload()} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Refresh</button>
        </header>
        {error?<div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>:null}
        {success?<div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{success}</div>:null}
        {canSend?<section className="rounded-2xl border border-slate-200 bg-white">
          <div className="border-b border-slate-100 px-5 py-4"><h2 className="font-semibold text-slate-900">Send an institutional message</h2><p className="mt-1 text-sm text-slate-500">Single-recipient dispatch. The recipient must have granted consent for the selected channel and purpose.</p></div>
          <form onSubmit={submitMessage} className="grid gap-4 p-5 md:grid-cols-2">
            <label className="grid gap-1.5 text-sm font-medium text-slate-700">Recipient user ID
              <input required value={recipientId} onChange={e=>setRecipientId(e.target.value)} placeholder="Institution user UUID" className="rounded-xl border border-slate-200 px-3 py-2.5 font-normal" />
            </label>
            <label className="grid gap-1.5 text-sm font-medium text-slate-700">Channel
              <select value={channel} onChange={e=>setChannel(e.target.value as typeof channel)} className="rounded-xl border border-slate-200 px-3 py-2.5 font-normal">
                {channels.map(item=><option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
            </label>
            <label className="grid gap-1.5 text-sm font-medium text-slate-700">Purpose
              <select value={purpose} onChange={e=>setPurpose(e.target.value)} className="rounded-xl border border-slate-200 px-3 py-2.5 font-normal">
                {purposes.map(item=><option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
            </label>
            <label className="grid gap-1.5 text-sm font-medium text-slate-700">Subject {channel==="EMAIL"?"(required)":"(optional)"}
              <input value={subject} onChange={e=>setSubject(e.target.value)} required={channel==="EMAIL"} maxLength={200} placeholder="Message subject" className="rounded-xl border border-slate-200 px-3 py-2.5 font-normal" />
            </label>
            <label className="grid gap-1.5 text-sm font-medium text-slate-700 md:col-span-2">Message
              <textarea required minLength={1} maxLength={20000} rows={5} value={body} onChange={e=>setBody(e.target.value)} placeholder="Write the institutional message…" className="rounded-xl border border-slate-200 px-3 py-2.5 font-normal" />
              <span className="text-xs font-normal text-slate-500">{body.length.toLocaleString()} / 20,000 characters</span>
            </label>
            <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-500">Dispatch is recorded and provider receipts update the delivery history. Bulk sending and scheduled campaigns are not enabled here.</p>
              <button type="submit" disabled={sending || !recipientId.trim() || !body.trim()} className="rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">{sending?"Submitting…":"Send message"}</button>
            </div>
          </form>
        </section>:null}
        <section className="rounded-2xl border border-slate-200 bg-white">
          <div className="border-b border-slate-100 px-5 py-4"><h2 className="font-semibold text-slate-900">Consent by communication purpose</h2><p className="mt-1 text-sm text-slate-500">Each channel and purpose is controlled separately. Revocation takes effect immediately for future sends.</p></div>
          {loading?<p className="px-5 py-8 text-sm text-slate-500">Loading preferences…</p>:<div className="divide-y divide-slate-100">
            {purposes.map(purpose=><div key={purpose.value} className="grid gap-4 px-5 py-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
              <div><p className="font-semibold text-slate-900">{purpose.label}</p><p className="mt-1 text-sm text-slate-500">{purpose.description}</p></div>
              <div className="flex flex-wrap gap-4">
                {channels.map(channel=>{
                  const active=granted(channel.value,purpose.value);
                  const key=consentKey(channel.value,purpose.value);
                  return <label key={channel.value} className="flex min-w-24 items-center gap-2 text-sm text-slate-700">
                    <input type="checkbox" checked={active} disabled={pending===key} onChange={()=>void toggle(channel.value,purpose.value)} />
                    {channel.label}
                    <span className="sr-only">{active?"opted in":"opted out"}</span>
                  </label>;
                })}
              </div>
            </div>)}
          </div>}
          <div className="border-t border-slate-100 bg-slate-50 px-5 py-4 text-xs leading-5 text-slate-500">
            Consent is recorded with its timestamp and change history. Essential account or safety notices may also be governed by separate legal or service requirements; an opt-out here does not disable authentication, security controls or legally required notices.
          </div>
        </section>
        {canRead?<section className="rounded-2xl border border-slate-200 bg-white">
          <div className="border-b border-slate-100 px-5 py-4"><h2 className="font-semibold text-slate-900">Institutional delivery history</h2><p className="mt-1 text-sm text-slate-500">Provider acceptance and delivery receipts are tracked separately.</p></div>
          {deliveries.length?<div className="divide-y divide-slate-100">{deliveries.map(delivery=><article key={delivery.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
            <div><p className="font-medium text-slate-900">{delivery.subject||delivery.purpose.replaceAll("_"," ")}</p><p className="mt-1 text-xs text-slate-500">{delivery.channel} · {delivery.provider} · {delivery.recipientMasked} · {new Date(delivery.requestedAt).toLocaleString()}</p>{delivery.errorSummary?<p className="mt-1 text-xs text-rose-700">{delivery.errorSummary}</p>:null}</div>
            <span className={"rounded-full px-2.5 py-1 text-xs font-semibold "+(statusClass[delivery.status]||"bg-slate-100 text-slate-700")}>{delivery.status}</span>
          </article>)}</div>:<p className="px-5 py-8 text-sm text-slate-500">No institutional delivery records are available.</p>}
        </section>:null}
      </main>
    </DashboardShell>
  );
}
