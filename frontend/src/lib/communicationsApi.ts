import { authedFetch } from "./auth";

interface Envelope<T> { success: boolean; data: T; }
interface PageEnvelope<T> { success: boolean; data: T[]; meta: { page:number;pageSize:number;total:number;totalPages:number }; }
export interface CommunicationConsent {
  id: string; channel: "EMAIL"|"SMS"|"WHATSAPP"; purpose: string;
  status: "UNKNOWN"|"GRANTED"|"REVOKED"; source: string|null; policyVersion: string|null;
  capturedAt: string|null; revokedAt: string|null; updatedAt: string;
}
export interface CommunicationDelivery {
  id: string; channel: string; purpose: string; provider: string;
  providerMessageId: string|null; recipientMasked: string; subject: string|null;
  status: string; errorSummary: string|null; requestedAt: string; sentAt: string|null;
  deliveredAt: string|null; failedAt: string|null;
  user: { id:string; firstName:string; lastName:string; email:string };
}
export async function listMyCommunicationConsents() {
  return (await authedFetch<Envelope<CommunicationConsent[]>>("/communications/consents/me")).data;
}
export async function setMyCommunicationConsent(input: {
  channel:"EMAIL"|"SMS"|"WHATSAPP";purpose:string;granted:boolean;source?:string;policyVersion?:string;
}) {
  return (await authedFetch<Envelope<CommunicationConsent>>("/communications/consents/me",{
    method:"PUT",body:JSON.stringify(input),
  })).data;
}
export async function listCommunicationDeliveries() {
  return (await authedFetch<PageEnvelope<CommunicationDelivery>>("/communications/deliveries?page=1&pageSize=100")).data;
}

export async function sendCommunication(input: {
  userId: string;
  channel: "EMAIL"|"SMS"|"WHATSAPP";
  purpose: string;
  subject?: string;
  body: string;
}) {
  return (await authedFetch<Envelope<CommunicationDelivery>>("/communications/send", {
    method: "POST", body: JSON.stringify(input),
  })).data;
}
