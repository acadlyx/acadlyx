import { randomUUID } from "crypto";
import { Prisma } from "@prisma/client";
import { AppError } from "../middleware/errorHandler";

/**
 * Synchronous source-to-ledger posting for fee events.
 *
 * Entries are created inside the same transaction as the underlying invoice/payment,
 * so a successful money movement cannot silently miss its ledger entry. Posting is
 * idempotent by tenant + sourceEventKey. The accounting tenant entitlement is respected.
 */
type LedgerTx = Prisma.TransactionClient;
type FeeJournalLine = { accountCode: string; side: "DEBIT" | "CREDIT"; amount: string; description: string };

const feeAccounts = {
  cash: { code: "1000-CASH", name: "Cash and bank clearing", accountType: "ASSET" },
  receivable: { code: "1200-FEE-AR", name: "Student fee receivables", accountType: "ASSET" },
  tuition: { code: "4000-TUITION", name: "Tuition and institutional fee income", accountType: "INCOME" },
  lateFee: { code: "4090-LATE-FEE", name: "Late fee income", accountType: "INCOME" },
  concession: { code: "4900-CONCESSION", name: "Scholarships and fee concessions", accountType: "EXPENSE" },
  refund: { code: "4910-FEE-REFUND", name: "Fee refunds and reversals", accountType: "EXPENSE" },
  tradePayables: { code: "2100-TRADE-AP", name: "Trade payables clearing", accountType: "LIABILITY" },
} as const;

async function accountingEnabled(tx: LedgerTx, institutionId: string) {
  const entitlement = await tx.tenantFeatureEntitlement.findUnique({
    where: { institutionId_featureKey: { institutionId, featureKey: "accounting" } },
    select: { isEnabled: true },
  });
  return entitlement?.isEnabled === true;
}

async function systemActor(tx: LedgerTx, institutionId: string, requestedActorId?: string | null) {
  if (requestedActorId) {
    const actor = await tx.user.findFirst({
      where: { id: requestedActorId, institutionId, isActive: true, deletedAt: null },
      select: { id: true },
    });
    if (actor) return actor.id;
  }
  const fallback = await tx.user.findFirst({
    where: { institutionId, isActive: true, deletedAt: null },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  if (!fallback) throw new Error("No active institutional user is available to attribute the automated ledger posting");
  return fallback.id;
}

async function ensureFeeAccount(
  tx: LedgerTx, institutionId: string, actorId: string,
  definition: { code: string; name: string; accountType: string },
) {
  const existing = await tx.accountingAccount.findFirst({
    where: { institutionId, code: definition.code },
    select: { id: true, accountType: true, isActive: true },
  });
  if (existing) {
    if (!existing.isActive || existing.accountType !== definition.accountType) {
      throw new Error("Mapped general-ledger account " + definition.code + " is inactive or has an incompatible type");
    }
    return existing.id;
  }
  const normalBalance = definition.accountType === "ASSET" || definition.accountType === "EXPENSE" ? "DEBIT" : "CREDIT";
  const created = await tx.accountingAccount.create({
    data: {
      institutionId, code: definition.code, name: definition.name,
      accountType: definition.accountType, normalBalance,
      description: "ACADLYX default fee integration mapping; institutions may add child accounts",
      isSystem: true, createdById: actorId,
    },
    select: { id: true },
  });
  return created.id;
}

export async function postAutomatedFeeJournal(tx: LedgerTx, input: {
  institutionId: string;
  actorId?: string | null;
  sourceType: "INVOICE_ISSUED" | "PAYMENT_SETTLED" | "LATE_FEE_ASSESSED" | "REFUND_PROCESSED";
  sourceEntityId: string;
  sourceEventKey: string;
  eventDate: Date;
  description: string;
  referenceNumber?: string | null;
  lines: FeeJournalLine[];
}) {
  if (!(await accountingEnabled(tx, input.institutionId))) return null;
  const existing = await tx.accountingJournalEntry.findFirst({
    where: { institutionId: input.institutionId, sourceEventKey: input.sourceEventKey },
    select: { id: true, entryNumber: true },
  });
  if (existing) return existing;

  const normalized = input.lines.filter((line) => new Prisma.Decimal(line.amount).gt(0));
  if (normalized.length < 2) throw new Error("Automated fee journals require at least two non-zero lines");
  let debit = new Prisma.Decimal(0);
  let credit = new Prisma.Decimal(0);
  for (const line of normalized) {
    const amount = new Prisma.Decimal(line.amount);
    if (!amount.isFinite() || amount.lte(0)) throw new Error("Automated journal line amounts must be finite and positive");
    if (line.side === "DEBIT") debit = debit.plus(amount);
    else credit = credit.plus(amount);
  }
  if (!debit.equals(credit)) throw new Error("Automated fee journal is not balanced");

  const actorId = await systemActor(tx, input.institutionId, input.actorId);
  const accountIds = new Map<string, string>();
  for (const line of normalized) {
    if (accountIds.has(line.accountCode)) continue;
    const definition = Object.values(feeAccounts).find((item) => item.code === line.accountCode);
    if (!definition) throw new Error("Unknown automated fee account mapping: " + line.accountCode);
    accountIds.set(line.accountCode, await ensureFeeAccount(tx, input.institutionId, actorId, definition));
  }

  const id = randomUUID();
  const dateKey = input.eventDate.toISOString().slice(0, 10);
  const entryNumber = "AUTO-" + dateKey.replaceAll("-", "") + "-" + randomUUID().slice(0, 8).toUpperCase();
  const now = new Date();
  const journal = await tx.accountingJournalEntry.create({
    data: {
      id, institutionId: input.institutionId, entryNumber,
      entryDate: new Date(dateKey + "T00:00:00.000Z"),
      description: input.description.slice(0, 500),
      referenceType: "AUTOMATED_FEE",
      referenceNumber: input.referenceNumber ?? input.sourceEntityId,
      sourceModule: "FEES",
      sourceType: input.sourceType,
      sourceEntityId: input.sourceEntityId,
      sourceEventKey: input.sourceEventKey,
      status: "POSTED",
      createdById: actorId,
      postedById: actorId,
      postedAt: now,
      lines: {
        create: normalized.map((line, index) => ({
          institutionId: input.institutionId,
          accountId: accountIds.get(line.accountCode)!,
          lineNumber: index + 1,
          description: line.description.slice(0, 500),
          debit: line.side === "DEBIT" ? new Prisma.Decimal(line.amount) : new Prisma.Decimal(0),
          credit: line.side === "CREDIT" ? new Prisma.Decimal(line.amount) : new Prisma.Decimal(0),
        })),
      },
    },
    select: { id: true, entryNumber: true },
  });
  await tx.accountingJournalEvent.create({
    data: {
      institutionId: input.institutionId, journalEntryId: journal.id,
      fromStatus: null, toStatus: "POSTED", changedById: actorId,
      note: "System-posted from " + input.sourceType + " event " + input.sourceEventKey,
    },
  });
  return journal;
}

export async function postFeeInvoiceIssued(tx: LedgerTx, input: {
  institutionId: string; actorId: string; invoiceId: string; invoiceNumber?: string | null;
  grossAmount: string; discountAmount: string; netAmount: string; eventDate: Date;
}) {
  const lines: FeeJournalLine[] = [
    { accountCode: feeAccounts.receivable.code, side: "DEBIT", amount: input.netAmount, description: "Student fee receivable" },
    { accountCode: feeAccounts.tuition.code, side: "CREDIT", amount: input.grossAmount, description: "Institutional fee income" },
  ];
  if (new Prisma.Decimal(input.discountAmount).gt(0)) {
    lines.push({ accountCode: feeAccounts.concession.code, side: "DEBIT", amount: input.discountAmount, description: "Approved scholarship / concession" });
  }
  return postAutomatedFeeJournal(tx, {
    institutionId: input.institutionId, actorId: input.actorId,
    sourceType: "INVOICE_ISSUED", sourceEntityId: input.invoiceId,
    sourceEventKey: "FEE_INVOICE_ISSUED:" + input.invoiceId,
    eventDate: input.eventDate, description: "Fee invoice issued",
    referenceNumber: input.invoiceNumber, lines,
  });
}

export async function postFeePaymentSettled(tx: LedgerTx, input: {
  institutionId: string; actorId?: string | null; paymentId: string; invoiceId: string;
  receiptNumber?: string | null; amount: string; method: string; eventDate: Date;
}) {
  return postAutomatedFeeJournal(tx, {
    institutionId: input.institutionId, actorId: input.actorId,
    sourceType: "PAYMENT_SETTLED", sourceEntityId: input.paymentId,
    sourceEventKey: "FEE_PAYMENT_SETTLED:" + input.paymentId,
    eventDate: input.eventDate,
    description: "Fee payment received by " + input.method,
    referenceNumber: input.receiptNumber,
    lines: [
      { accountCode: feeAccounts.cash.code, side: "DEBIT", amount: input.amount, description: "Cash / bank receipt" },
      { accountCode: feeAccounts.receivable.code, side: "CREDIT", amount: input.amount, description: "Settle student fee receivable" },
    ],
  });
}

export async function postLateFeeAssessed(tx: LedgerTx, input: {
  institutionId: string; actorId: string; sourceEntityId: string; amount: string; eventDate: Date;
}) {
  return postAutomatedFeeJournal(tx, {
    institutionId: input.institutionId, actorId: input.actorId,
    sourceType: "LATE_FEE_ASSESSED", sourceEntityId: input.sourceEntityId,
    sourceEventKey: "LATE_FEE_ASSESSED:" + input.sourceEntityId + ":" + input.amount,
    eventDate: input.eventDate, description: "Late fee assessed",
    lines: [
      { accountCode: feeAccounts.receivable.code, side: "DEBIT", amount: input.amount, description: "Late fee receivable" },
      { accountCode: feeAccounts.lateFee.code, side: "CREDIT", amount: input.amount, description: "Late fee income" },
    ],
  });
}

export async function postFeeRefundProcessed(tx: LedgerTx, input: {
  institutionId: string; actorId: string; refundId: string; amount: string; reference?: string | null; eventDate: Date;
}) {
  return postAutomatedFeeJournal(tx, {
    institutionId: input.institutionId, actorId: input.actorId,
    sourceType: "REFUND_PROCESSED", sourceEntityId: input.refundId,
    sourceEventKey: "FEE_REFUND_PROCESSED:" + input.refundId,
    eventDate: input.eventDate, description: "Fee refund paid",
    referenceNumber: input.reference,
    lines: [
      { accountCode: feeAccounts.refund.code, side: "DEBIT", amount: input.amount, description: "Approved fee refund" },
      { accountCode: feeAccounts.cash.code, side: "CREDIT", amount: input.amount, description: "Refund paid from bank" },
    ],
  });
}


export async function postProcurementGoodsReceipt(tx: LedgerTx, input: {
  institutionId: string; actorId: string; receiptId: string; receiptNumber: string;
  eventDate: Date; lines: Array<{ accountId: string; amount: string; description: string }>;
}) {
  if (!(await accountingEnabled(tx, input.institutionId))) return null;
  const sourceEventKey = "PROCUREMENT_GOODS_RECEIPT:" + input.receiptId;
  const existing = await tx.accountingJournalEntry.findFirst({
    where: { institutionId: input.institutionId, sourceEventKey },
    select: { id: true, entryNumber: true },
  });
  if (existing) return existing;
  const byAccount = new Map<string, { amount: Prisma.Decimal; description: string }>();
  for (const line of input.lines) {
    const amount = new Prisma.Decimal(line.amount);
    if (!amount.isFinite() || amount.lte(0)) throw new AppError("Received procurement line amounts must be positive", 422);
    const current = byAccount.get(line.accountId) ?? { amount: new Prisma.Decimal(0), description: line.description };
    byAccount.set(line.accountId, { amount: current.amount.plus(amount), description: current.description });
  }
  if (!byAccount.size) throw new AppError("Goods receipt requires at least one valued line", 422);
  const actorId = await systemActor(tx, input.institutionId, input.actorId);
  const payableAccountId = await ensureFeeAccount(tx, input.institutionId, actorId, feeAccounts.tradePayables);
  const accountIds = new Map<string, string>();
  let total = new Prisma.Decimal(0);
  for (const [accountId, line] of byAccount) {
    const account = await tx.accountingAccount.findFirst({
      where: { id: accountId, institutionId: input.institutionId, isActive: true, accountType: "EXPENSE" },
      select: { id: true },
    });
    if (!account) throw new AppError("Goods receipt requires an active expense account mapped to the requisition", 422);
    accountIds.set(accountId, account.id);
    total = total.plus(line.amount);
  }
  const dateKey = input.eventDate.toISOString().slice(0, 10);
  const now = new Date();
  const journal = await tx.accountingJournalEntry.create({
    data: {
      institutionId: input.institutionId,
      entryNumber: "AUTO-" + dateKey.replaceAll("-", "") + "-" + randomUUID().slice(0, 8).toUpperCase(),
      entryDate: new Date(dateKey + "T00:00:00.000Z"),
      description: "Procurement goods receipt",
      referenceType: "AUTOMATED_PROCUREMENT",
      referenceNumber: input.receiptNumber,
      sourceModule: "PROCUREMENT",
      sourceType: "GOODS_RECEIPT",
      sourceEntityId: input.receiptId,
      sourceEventKey,
      status: "POSTED",
      createdById: actorId,
      postedById: actorId,
      postedAt: now,
      lines: {
        create: [
          ...Array.from(byAccount.entries()).map(([accountId, line], index) => ({
            institutionId: input.institutionId, accountId: accountIds.get(accountId)!,
            lineNumber: index + 1, description: line.description.slice(0, 500),
            debit: line.amount, credit: new Prisma.Decimal(0),
          })),
          {
            institutionId: input.institutionId, accountId: payableAccountId,
            lineNumber: byAccount.size + 1, description: "Trade payable for received goods",
            debit: new Prisma.Decimal(0), credit: total,
          },
        ],
      },
    },
    select: { id: true, entryNumber: true },
  });
  await tx.accountingJournalEvent.create({
    data: {
      institutionId: input.institutionId, journalEntryId: journal.id,
      fromStatus: null, toStatus: "POSTED", changedById: actorId,
      note: "System-posted from goods receipt " + input.receiptNumber,
    },
  });
  return journal;
}
