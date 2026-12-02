export interface JournalAmountLine { debit: string; credit: string; }
function minorUnits(value: string): bigint {
  if (!/^\d{1,16}(?:\.\d{1,2})?$/.test(value)) throw new Error("Journal amounts must use decimal values with at most two fraction digits");
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole) * 100n + BigInt((fraction + "00").slice(0, 2));
}
function formatMinor(value: bigint) {
  const absolute = value < 0n ? -value : value;
  return (value < 0n ? "-" : "") + (absolute / 100n).toString() + "." + (absolute % 100n).toString().padStart(2, "0");
}
export function validateDoubleEntryLines(lines: JournalAmountLine[]) {
  if (lines.length < 2 || lines.length > 100) throw new Error("A journal entry requires between 2 and 100 lines");
  let debitTotal = 0n;
  let creditTotal = 0n;
  for (const line of lines) {
    const debit = minorUnits(line.debit);
    const credit = minorUnits(line.credit);
    if (debit < 0n || credit < 0n) throw new Error("Journal line amounts must be nonnegative");
    if ((debit > 0n) === (credit > 0n)) throw new Error("Each journal line must contain either a positive debit or a positive credit, never both");
    debitTotal += debit;
    creditTotal += credit;
  }
  if (debitTotal <= 0n || debitTotal !== creditTotal) throw new Error("Journal entries must balance exactly: total debits must equal total credits");
  return { debitTotal: formatMinor(debitTotal), creditTotal: formatMinor(creditTotal) };
}
export function isIndependentJournalApprover(creatorId: string, submitterId: string | null, approverId: string) {
  return approverId !== creatorId && approverId !== submitterId;
}
export function isIndependentJournalPoster(creatorId: string, approverId: string | null, posterId: string) {
  return posterId !== creatorId && posterId !== approverId;
}
export function getNormalBalance(accountType: string): "DEBIT" | "CREDIT" | null {
  if (accountType === "ASSET" || accountType === "EXPENSE") return "DEBIT";
  if (accountType === "LIABILITY" || accountType === "EQUITY" || accountType === "INCOME") return "CREDIT";
  return null;
}
