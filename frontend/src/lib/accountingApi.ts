import { authedFetch } from "./auth";

interface Envelope<T> { success: boolean; data: T; }
interface PageEnvelope<T> {
  success: boolean;
  data: T[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
}
export interface AccountingAccount {
  id: string;
  code: string;
  name: string;
  accountType: "ASSET" | "LIABILITY" | "EQUITY" | "INCOME" | "EXPENSE";
  normalBalance: "DEBIT" | "CREDIT";
  parentId: string | null;
  parent?: { id: string; code: string; name: string } | null;
  isSystem: boolean;
  isActive: boolean;
  description: string | null;
  _count?: { children: number; journalLines: number };
}
export interface JournalLine {
  id?: string;
  accountId: string;
  lineNumber?: number;
  description?: string | null;
  debit: string;
  credit: string;
  account: { id?: string; code: string; name: string; accountType: string; normalBalance?: string };
}
export interface AccountingJournal {
  id: string;
  entryNumber: string;
  entryDate: string;
  description: string;
  referenceType: string | null;
  referenceNumber: string | null;
  status: "DRAFT" | "PENDING_APPROVAL" | "APPROVED" | "POSTED" | "REVERSED";
  createdById: string;
  createdBy?: { id: string; firstName: string; lastName: string };
  submittedBy?: { id: string; firstName: string; lastName: string } | null;
  approvedBy?: { id: string; firstName: string; lastName: string } | null;
  postedBy?: { id: string; firstName: string; lastName: string } | null;
  reversalOf?: { id: string; entryNumber: string; status: string } | null;
  reversalEntry?: { id: string; entryNumber: string; status: string } | null;
  lines: JournalLine[];
  createdAt: string;
}
export interface TrialBalanceRow extends AccountingAccount {
  debit: string;
  credit: string;
  balance: string;
  balanceSide: "DEBIT" | "CREDIT";
}
export interface TrialBalance {
  rows: TrialBalanceRow[];
  totals: { debit: string; credit: string };
  balanced: boolean;
  period: { from: string | null; to: string | null };
}
export async function listAccountingAccounts(filters: { accountType?: string; activeOnly?: boolean } = {}) {
  const query = new URLSearchParams();
  if (filters.accountType) query.set("accountType", filters.accountType);
  if (filters.activeOnly) query.set("activeOnly", "true");
  return (await authedFetch<Envelope<AccountingAccount[]>>("/accounting/accounts" + (query.size ? "?" + query.toString() : ""))).data;
}
export async function createAccountingAccount(input: {
  code: string; name: string; accountType: AccountingAccount["accountType"];
  parentId?: string; description?: string;
}) {
  return (await authedFetch<Envelope<AccountingAccount>>("/accounting/accounts", {
    method: "POST", body: JSON.stringify(input),
  })).data;
}
export async function updateAccountingAccount(id: string, input: {
  name?: string; description?: string | null; parentId?: string | null; isActive?: boolean;
}) {
  return (await authedFetch<Envelope<AccountingAccount>>("/accounting/accounts/" + id, {
    method: "PATCH", body: JSON.stringify(input),
  })).data;
}
export async function listAccountingJournals(filters: { status?: string; dateFrom?: string; dateTo?: string } = {}) {
  const query = new URLSearchParams({ page: "1", pageSize: "100" });
  Object.entries(filters).forEach(([key, value]) => { if (value) query.set(key, value); });
  const result = await authedFetch<PageEnvelope<AccountingJournal>>("/accounting/journals?" + query.toString());
  return { items: result.data, ...result.meta };
}
export async function createAccountingJournal(input: {
  entryDate: string; description: string; referenceType?: string; referenceNumber?: string;
  lines: Array<{ accountId: string; description?: string; debit: string; credit: string }>;
}) {
  return (await authedFetch<Envelope<AccountingJournal>>("/accounting/journals", {
    method: "POST", body: JSON.stringify(input),
  })).data;
}
async function journalAction(id: string, action: string, note: string) {
  return (await authedFetch<Envelope<AccountingJournal>>("/accounting/journals/" + id + "/" + action, {
    method: "POST", body: JSON.stringify({ note }),
  })).data;
}
export const submitAccountingJournal = (id: string, note: string) => journalAction(id, "submit", note);
export const approveAccountingJournal = (id: string, note: string) => journalAction(id, "approve", note);
export const postAccountingJournal = (id: string, note: string) => journalAction(id, "post", note);
export const reverseAccountingJournal = (id: string, note: string) =>
  authedFetch<Envelope<AccountingJournal>>("/accounting/journals/" + id + "/reversal", {
    method: "POST", body: JSON.stringify({ note }),
  }).then((result) => result.data);
export async function getAccountingTrialBalance(filters: { dateFrom?: string; dateTo?: string } = {}) {
  const query = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => { if (value) query.set(key, value); });
  return (await authedFetch<Envelope<TrialBalance>>("/accounting/trial-balance" + (query.size ? "?" + query.toString() : ""))).data;
}

export interface FinancialStatements {
  basis: string;
  period: { from: string; to: string };
  incomeStatement: {
    income: Array<{code:string;name:string;balance:string}>;
    expenses: Array<{code:string;name:string;balance:string}>;
    totalIncome: string; totalExpenses: string; netSurplus: string; netResult: "SURPLUS"|"DEFICIT";
  };
  balanceSheet: {
    asOf: string;
    assets: Array<{code:string;name:string;balance:string}>;
    liabilities: Array<{code:string;name:string;balance:string}>;
    equity: Array<{code:string;name:string;balance:string}>;
    currentPeriodSurplus:string;totalAssets:string;totalLiabilities:string;
    totalEquityIncludingCurrentSurplus:string;difference:string;balanced:boolean;
  };
  cashMovementSummary: {
    openingCashAndBank:string;periodNetMovement:string;closingCashAndBank:string;
    cashAccountCount:number;note:string;
  };
  completeness: {postedJournalLineCount:number;accountCount:number;unclassifiedAccountCount:number;note:string};
}
export async function getFinancialStatements(filters:{dateFrom?:string;dateTo?:string}={}) {
  const query=new URLSearchParams();
  Object.entries(filters).forEach(([key,value])=>{if(value)query.set(key,value);});
  return (await authedFetch<Envelope<FinancialStatements>>("/accounting/financial-statements"+(query.size?"?"+query.toString():""))).data;
}
