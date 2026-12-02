import { randomUUID } from "crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma";
import { AppError } from "../middleware/errorHandler";
import { AuthenticatedUser } from "../types/auth";
import { PaginationParams } from "../utils/pagination";
import { recordAuditLog } from "./audit.service";
import { parseDateKey } from "./hrTimekeeping.domain";
import { getNormalBalance, isIndependentJournalApprover, isIndependentJournalPoster, validateDoubleEntryLines } from "./accounting.domain";

type Meta = { ipAddress?: string; userAgent?: string };
type LineInput = { accountId: string; description?: string; debit: string; credit: string };
function decimal(value: string | Prisma.Decimal) {
  try { return new Prisma.Decimal(value); }
  catch { throw new AppError("Journal amounts must be valid decimal values", 422); }
}
function assertBalanced(lines: LineInput[]) {
  try { return validateDoubleEntryLines(lines); }
  catch (error) { throw new AppError(error instanceof Error ? error.message : "Journal is not balanced", 422); }
}
function dateOnly(value: string) {
  if (!parseDateKey(value)) throw new AppError("Journal date must be a valid YYYY-MM-DD date", 422);
  return new Date(value + "T00:00:00.000Z");
}
function entryNumber(date: string) {
  return "JE-" + date.replaceAll("-", "") + "-" + randomUUID().slice(0, 8).toUpperCase();
}
async function getJournal(institutionId: string, id: string) {
  const row = await prisma.accountingJournalEntry.findFirst({
    where: { institutionId, id },
    include: {
      lines: { include: { account: { select: { id: true, code: true, name: true, accountType: true, normalBalance: true } } }, orderBy: { lineNumber: "asc" } },
      createdBy: { select: { id: true, firstName: true, lastName: true } },
      submittedBy: { select: { id: true, firstName: true, lastName: true } },
      approvedBy: { select: { id: true, firstName: true, lastName: true } },
      postedBy: { select: { id: true, firstName: true, lastName: true } },
      reversalOf: { select: { id: true, entryNumber: true, status: true } },
      reversalEntry: { select: { id: true, entryNumber: true, status: true } },
    },
  });
  if (!row) throw new AppError("Accounting journal entry not found", 404);
  return row;
}
async function appendEvent(
  tx: Prisma.TransactionClient,
  input: { institutionId: string; journalEntryId: string; fromStatus: string | null; toStatus: string; changedById: string; note?: string | null },
) {
  await tx.accountingJournalEvent.create({
    data: {
      institutionId: input.institutionId, journalEntryId: input.journalEntryId,
      fromStatus: input.fromStatus, toStatus: input.toStatus,
      changedById: input.changedById, note: input.note ?? null,
    },
  });
}
async function assertActiveAccounts(institutionId: string, lines: LineInput[]) {
  const ids = [...new Set(lines.map((line) => line.accountId))];
  const accounts = await prisma.accountingAccount.findMany({
    where: { institutionId, id: { in: ids }, isActive: true },
    select: { id: true },
  });
  if (accounts.length !== ids.length) throw new AppError("Every journal line must reference an active account in this institution", 422);
}

export async function listAccounts(institutionId: string, filters: { accountType?: string; activeOnly?: boolean }) {
  return prisma.accountingAccount.findMany({
    where: {
      institutionId,
      ...(filters.accountType ? { accountType: filters.accountType } : {}),
      ...(filters.activeOnly ? { isActive: true } : {}),
    },
    include: { parent: { select: { id: true, code: true, name: true } }, _count: { select: { children: true, journalLines: true } } },
    orderBy: [{ code: "asc" }],
  });
}

export async function createAccount(
  institutionId: string, actor: AuthenticatedUser,
  input: { code: string; name: string; accountType: string; parentId?: string; description?: string },
  meta: Meta,
) {
  const normalBalance = getNormalBalance(input.accountType);
  if (!normalBalance) throw new AppError("Unsupported account type", 422);
  if (input.parentId) {
    const parent = await prisma.accountingAccount.findFirst({
      where: { institutionId, id: input.parentId, isActive: true },
      select: { id: true, accountType: true },
    });
    if (!parent) throw new AppError("Parent account must exist and be active in this institution", 422);
    if (parent.accountType !== input.accountType) throw new AppError("A child account must use the same account type as its parent", 422);
  }
  try {
    const account = await prisma.accountingAccount.create({
      data: {
        institutionId, code: input.code.trim().toUpperCase(),
        name: input.name.trim(), accountType: input.accountType,
        normalBalance, parentId: input.parentId,
        description: input.description?.trim() || null,
        createdById: actor.id,
      },
    });
    await recordAuditLog({
      institutionId, userId: actor.id, action: "accounting.account.created",
      entityType: "AccountingAccount", entityId: account.id,
      metadata: { code: account.code, accountType: account.accountType, parentId: account.parentId }, ...meta,
    });
    return account;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new AppError("An account with this code already exists", 409);
    }
    throw error;
  }
}

export async function updateAccount(
  institutionId: string, actor: AuthenticatedUser, id: string,
  input: { name?: string; description?: string; parentId?: string | null; isActive?: boolean }, meta: Meta,
) {
  const account = await prisma.accountingAccount.findFirst({ where: { institutionId, id } });
  if (!account) throw new AppError("Account not found", 404);
  if (account.isSystem && input.isActive === false) throw new AppError("System accounts cannot be deactivated", 409);
  if (input.parentId) {
    if (input.parentId === id) throw new AppError("An account cannot be its own parent", 422);
    const parent = await prisma.accountingAccount.findFirst({
      where: { institutionId, id: input.parentId, isActive: true },
      select: { id: true, accountType: true, parentId: true },
    });
    if (!parent) throw new AppError("Parent account must exist and be active in this institution", 422);
    if (parent.accountType !== account.accountType) throw new AppError("A child account must use the same account type as its parent", 422);
    let cursor: { id: string; parentId: string | null } | null = parent;
    const seen = new Set<string>();
    while (cursor) {
      if (cursor.id === id || seen.has(cursor.id)) throw new AppError("Account hierarchy cannot contain a cycle", 409);
      seen.add(cursor.id);
      cursor = cursor.parentId
        ? await prisma.accountingAccount.findFirst({ where: { institutionId, id: cursor.parentId }, select: { id: true, parentId: true } })
        : null;
    }
  }
  if (input.isActive === false) {
    const activeChildren = await prisma.accountingAccount.count({ where: { institutionId, parentId: id, isActive: true } });
    if (activeChildren > 0) throw new AppError("Deactivate active child accounts before deactivating this parent", 409);
  }
  const updated = await prisma.accountingAccount.update({
    where: { institutionId_id: { institutionId, id } },
    data: {
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.description !== undefined ? { description: input.description.trim() || null } : {}),
      ...(input.parentId !== undefined ? { parentId: input.parentId } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    },
  });
  await recordAuditLog({
    institutionId, userId: actor.id, action: "accounting.account.updated",
    entityType: "AccountingAccount", entityId: id, metadata: { changedFields: Object.keys(input) }, ...meta,
  });
  return updated;
}

export async function createJournal(
  institutionId: string, actor: AuthenticatedUser,
  input: { entryDate: string; description: string; referenceType?: string; referenceNumber?: string; lines: LineInput[] },
  meta: Meta,
) {
  const totals = assertBalanced(input.lines);
  await assertActiveAccounts(institutionId, input.lines);
  const journal = await prisma.$transaction(async (tx) => {
    const created = await tx.accountingJournalEntry.create({
      data: {
        institutionId, entryNumber: entryNumber(input.entryDate),
        entryDate: dateOnly(input.entryDate), description: input.description.trim(),
        referenceType: input.referenceType?.trim() || null,
        referenceNumber: input.referenceNumber?.trim() || null,
        status: "DRAFT", createdById: actor.id,
        lines: {
          create: input.lines.map((line, index) => ({
            institutionId, accountId: line.accountId, lineNumber: index + 1,
            description: line.description?.trim() || null,
            debit: decimal(line.debit), credit: decimal(line.credit),
          })),
        },
      },
    });
    await appendEvent(tx, {
      institutionId, journalEntryId: created.id, fromStatus: null, toStatus: "DRAFT",
      changedById: actor.id, note: "Journal created; debit and credit totals " + totals.debitTotal,
    });
    return created;
  });
  await recordAuditLog({
    institutionId, userId: actor.id, action: "accounting.journal.created",
    entityType: "AccountingJournalEntry", entityId: journal.id,
    metadata: { entryNumber: journal.entryNumber, ...totals, lineCount: input.lines.length }, ...meta,
  });
  return getJournal(institutionId, journal.id);
}

export async function listJournals(
  institutionId: string, pagination: PaginationParams,
  filters: { status?: string; dateFrom?: string; dateTo?: string },
) {
  const where: Prisma.AccountingJournalEntryWhereInput = {
    institutionId,
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.dateFrom || filters.dateTo ? {
      entryDate: {
        ...(filters.dateFrom ? { gte: dateOnly(filters.dateFrom) } : {}),
        ...(filters.dateTo ? { lte: dateOnly(filters.dateTo) } : {}),
      },
    } : {}),
  };
  const [items, total] = await Promise.all([
    prisma.accountingJournalEntry.findMany({
      where, include: { lines: { include: { account: { select: { code: true, name: true, accountType: true } } } },
        createdBy: { select: { id: true, firstName: true, lastName: true } },
        approvedBy: { select: { id: true, firstName: true, lastName: true } },
        postedBy: { select: { id: true, firstName: true, lastName: true } },
      },
      orderBy: [{ entryDate: "desc" }, { createdAt: "desc" }],
      skip: pagination.skip, take: pagination.take,
    }),
    prisma.accountingJournalEntry.count({ where }),
  ]);
  return { items, total };
}

export async function submitJournal(institutionId: string, actor: AuthenticatedUser, id: string, note: string, meta: Meta) {
  const existing = await getJournal(institutionId, id);
  if (existing.status !== "DRAFT") throw new AppError("Only draft journals can be submitted", 409);
  if (existing.createdById !== actor.id) throw new AppError("Only the journal creator can submit this entry", 403);
  const lines = existing.lines.map((line) => ({ accountId: line.accountId, debit: line.debit.toString(), credit: line.credit.toString() }));
  const totals = assertBalanced(lines);
  if (!existing.reversalOfId) await assertActiveAccounts(institutionId, lines);
  const updated = await prisma.$transaction(async (tx) => {
    const changed = await tx.accountingJournalEntry.updateMany({
      where: { id, institutionId, status: "DRAFT", updatedAt: existing.updatedAt },
      data: { status: "PENDING_APPROVAL", submittedById: actor.id, submittedAt: new Date() },
    });
    if (changed.count !== 1) throw new AppError("Journal changed concurrently; refresh and retry", 409);
    await appendEvent(tx, { institutionId, journalEntryId: id, fromStatus: "DRAFT", toStatus: "PENDING_APPROVAL", changedById: actor.id, note: note.trim() });
    return tx.accountingJournalEntry.findFirstOrThrow({ where: { id, institutionId } });
  });
  await recordAuditLog({ institutionId, userId: actor.id, action: "accounting.journal.submitted", entityType: "AccountingJournalEntry", entityId: id, metadata: totals, ...meta });
  return updated;
}

export async function approveJournal(institutionId: string, actor: AuthenticatedUser, id: string, note: string, meta: Meta) {
  const existing = await getJournal(institutionId, id);
  if (existing.status !== "PENDING_APPROVAL") throw new AppError("Only submitted journals can be approved", 409);
  if (!isIndependentJournalApprover(existing.createdById, existing.submittedById, actor.id)) throw new AppError("The creator and submitter cannot approve their own journal", 403);
  const lines = existing.lines.map((line) => ({ accountId: line.accountId, debit: line.debit.toString(), credit: line.credit.toString() }));
  const totals = assertBalanced(lines);
  if (!existing.reversalOfId) await assertActiveAccounts(institutionId, lines);
  const updated = await prisma.$transaction(async (tx) => {
    const changed = await tx.accountingJournalEntry.updateMany({
      where: { id, institutionId, status: "PENDING_APPROVAL", updatedAt: existing.updatedAt },
      data: { status: "APPROVED", approvedById: actor.id, approvedAt: new Date() },
    });
    if (changed.count !== 1) throw new AppError("Journal changed concurrently; refresh and retry", 409);
    await appendEvent(tx, { institutionId, journalEntryId: id, fromStatus: "PENDING_APPROVAL", toStatus: "APPROVED", changedById: actor.id, note: note.trim() });
    return tx.accountingJournalEntry.findFirstOrThrow({ where: { id, institutionId } });
  });
  await recordAuditLog({ institutionId, userId: actor.id, action: "accounting.journal.approved", entityType: "AccountingJournalEntry", entityId: id, metadata: totals, ...meta });
  return updated;
}

export async function postJournal(institutionId: string, actor: AuthenticatedUser, id: string, note: string, meta: Meta) {
  const existing = await getJournal(institutionId, id);
  if (existing.status !== "APPROVED") throw new AppError("Only approved journals can be posted", 409);
  if (!isIndependentJournalPoster(existing.createdById, existing.approvedById, actor.id)) throw new AppError("The creator or approver cannot post this journal", 403);
  const lines = existing.lines.map((line) => ({ accountId: line.accountId, debit: line.debit.toString(), credit: line.credit.toString() }));
  const totals = assertBalanced(lines);
  if (!existing.reversalOfId) await assertActiveAccounts(institutionId, lines);
  const updated = await prisma.$transaction(async (tx) => {
    const changed = await tx.accountingJournalEntry.updateMany({
      where: { id, institutionId, status: "APPROVED", updatedAt: existing.updatedAt },
      data: { status: "POSTED", postedById: actor.id, postedAt: new Date() },
    });
    if (changed.count !== 1) throw new AppError("Journal changed concurrently; refresh and retry", 409);
    await appendEvent(tx, { institutionId, journalEntryId: id, fromStatus: "APPROVED", toStatus: "POSTED", changedById: actor.id, note: note.trim() });
    if (existing.reversalOfId) {
      const original = await tx.accountingJournalEntry.findFirst({
        where: { id: existing.reversalOfId, institutionId, status: "POSTED" },
      });
      if (!original) throw new AppError("The original posted journal is no longer eligible for reversal", 409);
      const reversed = await tx.accountingJournalEntry.updateMany({
        where: { id: original.id, institutionId, status: "POSTED" },
        data: { status: "REVERSED", reversedById: actor.id, reversedAt: new Date() },
      });
      if (reversed.count !== 1) throw new AppError("Original journal changed concurrently; refresh and retry", 409);
      await appendEvent(tx, { institutionId, journalEntryId: original.id, fromStatus: "POSTED", toStatus: "REVERSED", changedById: actor.id, note: "Reversed by " + existing.entryNumber });
    }
    return tx.accountingJournalEntry.findFirstOrThrow({ where: { id, institutionId } });
  });
  await recordAuditLog({ institutionId, userId: actor.id, action: "accounting.journal.posted", entityType: "AccountingJournalEntry", entityId: id, metadata: { ...totals, reversalOfId: existing.reversalOfId }, ...meta });
  return updated;
}

export async function createReversalJournal(institutionId: string, actor: AuthenticatedUser, id: string, reason: string, meta: Meta) {
  const original = await getJournal(institutionId, id);
  if (original.status !== "POSTED") throw new AppError("Only posted journals can be reversed", 409);
  if (original.reversalEntry) throw new AppError("A reversal journal already exists for this entry", 409);
  if (!reason.trim()) throw new AppError("A reversal reason is required", 422);
  const reversalLines = original.lines.map((line) => ({ accountId: line.accountId, debit: line.credit.toString(), credit: line.debit.toString() }));
  assertBalanced(reversalLines);
  const reversal = await prisma.$transaction(async (tx) => {
    const created = await tx.accountingJournalEntry.create({
      data: {
        institutionId, entryNumber: entryNumber(original.entryDate.toISOString().slice(0, 10)),
        entryDate: original.entryDate, description: "Reversal: " + original.description,
        referenceType: "REVERSAL", referenceNumber: original.entryNumber,
        status: "DRAFT", createdById: actor.id, reversalOfId: original.id,
        lines: {
          create: original.lines.map((line, index) => ({
            institutionId, accountId: line.accountId, lineNumber: index + 1,
            description: "Reversal of " + original.entryNumber,
            debit: line.credit, credit: line.debit,
          })),
        },
      },
    });
    await appendEvent(tx, { institutionId, journalEntryId: created.id, fromStatus: null, toStatus: "DRAFT", changedById: actor.id, note: reason.trim() });
    return created;
  });
  await recordAuditLog({ institutionId, userId: actor.id, action: "accounting.journal.reversal_created", entityType: "AccountingJournalEntry", entityId: reversal.id, metadata: { originalJournalId: id, reason }, ...meta });
  return getJournal(institutionId, reversal.id);
}

export async function trialBalance(
  institutionId: string, filters: { dateFrom?: string; dateTo?: string },
) {
  if (filters.dateFrom && filters.dateTo && filters.dateFrom > filters.dateTo) {
    throw new AppError("Trial balance start date cannot be after its end date", 422);
  }
  const entryDate = filters.dateFrom || filters.dateTo ? {
    ...(filters.dateFrom ? { gte: dateOnly(filters.dateFrom) } : {}),
    ...(filters.dateTo ? { lte: dateOnly(filters.dateTo) } : {}),
  } : undefined;
  const [accounts, lines] = await Promise.all([
    prisma.accountingAccount.findMany({
      where: { institutionId },
      select: { id: true, code: true, name: true, accountType: true, normalBalance: true },
      orderBy: { code: "asc" },
    }),
    prisma.accountingJournalLine.findMany({
      where: {
        institutionId,
        journalEntry: { status: "POSTED", ...(entryDate ? { entryDate } : {}) },
      },
      select: { accountId: true, debit: true, credit: true },
    }),
  ]);
  const totals = new Map<string, { debit: Prisma.Decimal; credit: Prisma.Decimal }>();
  for (const line of lines) {
    const current = totals.get(line.accountId) ?? { debit: new Prisma.Decimal(0), credit: new Prisma.Decimal(0) };
    totals.set(line.accountId, {
      debit: current.debit.plus(line.debit),
      credit: current.credit.plus(line.credit),
    });
  }
  let debitGrandTotal = new Prisma.Decimal(0);
  let creditGrandTotal = new Prisma.Decimal(0);
  const rows = accounts.map((account) => {
    const total = totals.get(account.id) ?? { debit: new Prisma.Decimal(0), credit: new Prisma.Decimal(0) };
    debitGrandTotal = debitGrandTotal.plus(total.debit);
    creditGrandTotal = creditGrandTotal.plus(total.credit);
    const balance = account.normalBalance === "DEBIT" ? total.debit.minus(total.credit) : total.credit.minus(total.debit);
    return {
      ...account,
      debit: total.debit.toFixed(2),
      credit: total.credit.toFixed(2),
      balance: balance.toFixed(2),
      balanceSide: balance.isNegative() ? (account.normalBalance === "DEBIT" ? "CREDIT" : "DEBIT") : account.normalBalance,
    };
  });
  return {
    rows,
    totals: { debit: debitGrandTotal.toFixed(2), credit: creditGrandTotal.toFixed(2) },
    balanced: debitGrandTotal.equals(creditGrandTotal),
    period: { from: filters.dateFrom ?? null, to: filters.dateTo ?? null },
  };
}


export async function financialStatements(
  institutionId: string, filters: { dateFrom?: string; dateTo?: string },
) {
  const today = new Date().toISOString().slice(0, 10);
  const dateTo = filters.dateTo ?? today;
  const dateFrom = filters.dateFrom ?? dateTo.slice(0, 4) + "-01-01";
  if (!parseDateKey(dateFrom) || !parseDateKey(dateTo) || dateFrom > dateTo) {
    throw new AppError("Financial statement period must be a valid ordered YYYY-MM-DD range", 422);
  }
  const fromDate = dateOnly(dateFrom);
  const toDate = dateOnly(dateTo);
  const [accounts, periodLines, allLinesThroughEnd] = await Promise.all([
    prisma.accountingAccount.findMany({
      where: { institutionId },
      select: { id: true, code: true, name: true, accountType: true, normalBalance: true },
      orderBy: { code: "asc" },
    }),
    prisma.accountingJournalLine.findMany({
      where: { institutionId, journalEntry: { status: "POSTED", entryDate: { gte: fromDate, lte: toDate } } },
      select: { accountId: true, debit: true, credit: true },
    }),
    prisma.accountingJournalLine.findMany({
      where: { institutionId, journalEntry: { status: "POSTED", entryDate: { lte: toDate } } },
      select: { accountId: true, debit: true, credit: true, journalEntry: { select: { entryDate: true } } },
    }),
  ]);
  type Balance = { debit: Prisma.Decimal; credit: Prisma.Decimal };
  const period = new Map<string, Balance>();
  const throughEnd = new Map<string, Balance>();
  const beforeStart = new Map<string, Balance>();
  const add = (map: Map<string, Balance>, accountId: string, debit: Prisma.Decimal, credit: Prisma.Decimal) => {
    const current = map.get(accountId) ?? { debit: new Prisma.Decimal(0), credit: new Prisma.Decimal(0) };
    map.set(accountId, { debit: current.debit.plus(debit), credit: current.credit.plus(credit) });
  };
  for (const line of periodLines) add(period, line.accountId, line.debit, line.credit);
  for (const line of allLinesThroughEnd) {
    add(throughEnd, line.accountId, line.debit, line.credit);
    if (line.journalEntry.entryDate < fromDate) add(beforeStart, line.accountId, line.debit, line.credit);
  }
  const amountFor = (map: Map<string, Balance>, account: { id: string; normalBalance: string }) => {
    const row = map.get(account.id) ?? { debit: new Prisma.Decimal(0), credit: new Prisma.Decimal(0) };
    return account.normalBalance === "DEBIT" ? row.debit.minus(row.credit) : row.credit.minus(row.debit);
  };
  const byType = (type: string, balanceMap: Map<string, Balance>) => accounts
    .filter(account => account.accountType === type)
    .map(account => {
      const balance = amountFor(balanceMap, account);
      return { code: account.code, name: account.name, balance: balance.toFixed(2) };
    })
    .filter(row => new Prisma.Decimal(row.balance).abs().gt(0));

  const incomeRows = byType("INCOME", period);
  const expenseRows = byType("EXPENSE", period);
  const totalIncome = incomeRows.reduce((sum, row) => sum.plus(row.balance), new Prisma.Decimal(0));
  const totalExpenses = expenseRows.reduce((sum, row) => sum.plus(row.balance), new Prisma.Decimal(0));
  const netSurplus = totalIncome.minus(totalExpenses);

  const assets = byType("ASSET", throughEnd);
  const liabilities = byType("LIABILITY", throughEnd);
  const equity = byType("EQUITY", throughEnd);
  const totalAssets = assets.reduce((sum, row) => sum.plus(row.balance), new Prisma.Decimal(0));
  const totalLiabilities = liabilities.reduce((sum, row) => sum.plus(row.balance), new Prisma.Decimal(0));
  const totalEquity = equity.reduce((sum, row) => sum.plus(row.balance), new Prisma.Decimal(0));
  const equityWithCurrentSurplus = totalEquity.plus(netSurplus);
  const balanceDifference = totalAssets.minus(totalLiabilities).minus(equityWithCurrentSurplus);

  const cashAccounts = accounts.filter(account =>
    account.accountType === "ASSET" &&
    (account.code.toUpperCase().startsWith("1000") || /cash|bank|clearing/i.test(account.name))
  );
  const cashOpening = cashAccounts.reduce((sum, account) => sum.plus(amountFor(beforeStart, account)), new Prisma.Decimal(0));
  const cashMovement = cashAccounts.reduce((sum, account) => sum.plus(amountFor(period, account)), new Prisma.Decimal(0));
  const cashClosing = cashOpening.plus(cashMovement);

  return {
    basis: "POSTED_GENERAL_LEDGER",
    period: { from: dateFrom, to: dateTo },
    incomeStatement: {
      income: incomeRows,
      expenses: expenseRows,
      totalIncome: totalIncome.toFixed(2),
      totalExpenses: totalExpenses.toFixed(2),
      netSurplus: netSurplus.toFixed(2),
      netResult: netSurplus.isNegative() ? "DEFICIT" : "SURPLUS",
    },
    balanceSheet: {
      asOf: dateTo,
      assets, liabilities, equity,
      currentPeriodSurplus: netSurplus.toFixed(2),
      totalAssets: totalAssets.toFixed(2),
      totalLiabilities: totalLiabilities.toFixed(2),
      totalEquityIncludingCurrentSurplus: equityWithCurrentSurplus.toFixed(2),
      difference: balanceDifference.toFixed(2),
      balanced: balanceDifference.abs().lte("0.01"),
    },
    cashMovementSummary: {
      openingCashAndBank: cashOpening.toFixed(2),
      periodNetMovement: cashMovement.toFixed(2),
      closingCashAndBank: cashClosing.toFixed(2),
      cashAccountCount: cashAccounts.length,
      note: "Cash and bank accounts are identified by account codes beginning 1000 or account names containing Cash, Bank or Clearing. This is a ledger movement summary, not a classified statutory cash-flow statement. Map institution-specific cash accounts before relying on it.",
    },
    completeness: {
      postedJournalLineCount: periodLines.length,
      accountCount: accounts.length,
      unclassifiedAccountCount: accounts.filter(account =>
        !["ASSET", "LIABILITY", "EQUITY", "INCOME", "EXPENSE"].includes(account.accountType)
      ).length,
      note: "Management statements from posted journals only. Unposted drafts, unrecorded accruals and unreconciled source records are excluded.",
    },
  };
}

export async function listJournalEvents(institutionId: string, id: string, pagination: PaginationParams) {
  await getJournal(institutionId, id);
  const where = { institutionId, journalEntryId: id };
  const [items, total] = await Promise.all([
    prisma.accountingJournalEvent.findMany({
      where, include: { changedBy: { select: { id: true, firstName: true, lastName: true } } },
      orderBy: { createdAt: "desc" }, skip: pagination.skip, take: pagination.take,
    }),
    prisma.accountingJournalEvent.count({ where }),
  ]);
  return { items, total };
}
