export type PayrollCategory = "EARNING" | "DEDUCTION";
export type PayrollCalculationType = "FIXED" | "PERCENTAGE_OF_BASIC" | "PERCENTAGE_OF_GROSS";
export type PayrollCalculationBase = "BASIC" | "GROSS" | "TAXABLE_GROSS";
export type PayrollContributionSide = "EMPLOYEE" | "EMPLOYER" | "BOTH";

export interface PayrollComponentInput {
  code: string;
  name: string;
  category: PayrollCategory;
  calculationType: PayrollCalculationType;
  amount: number;
  percentage: number | null;
  isTaxable: boolean;
}
export interface PayrollStatutoryRuleInput {
  code: string;
  name: string;
  ruleType: "PF" | "ESI" | "TDS" | "OTHER";
  contributionSide: PayrollContributionSide;
  calculationBase: PayrollCalculationBase;
  ratePercent: number;
  fixedAmount: number | null;
  calculationCap: number | null;
  isApplicable: boolean;
  verificationStatus: "DRAFT" | "VERIFIED" | "SUSPENDED";
}
export interface PayrollCalculatedItem {
  code: string;
  name: string;
  category: PayrollCategory | "EMPLOYER_CONTRIBUTION";
  amount: number;
  sourceType: "SALARY_COMPONENT" | "STATUTORY_RULE";
}
export interface PayrollCalculation {
  basicAmount: number;
  grossAmount: number;
  employeeDeduction: number;
  employerContribution: number;
  netAmount: number;
  taxableGross: number;
  items: PayrollCalculatedItem[];
}

const money = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
function componentAmount(
  type: PayrollCalculationType, amount: number, percentage: number | null,
  basic: number, gross: number,
): number {
  if (!Number.isFinite(amount) || amount < 0) throw new Error("Salary component amounts must be finite and nonnegative");
  if (type === "FIXED") return money(amount);
  if (percentage === null || !Number.isFinite(percentage) || percentage < 0 || percentage > 100) {
    throw new Error("Percentage-based salary components require a percentage between 0 and 100");
  }
  const base = type === "PERCENTAGE_OF_BASIC" ? basic : gross;
  return money(base * percentage / 100);
}

/** Calculate a monthly payroll snapshot using only explicit institution data. */
export function calculatePayroll(
  components: Array<PayrollComponentInput>,
  rules: Array<PayrollStatutoryRuleInput>,
): PayrollCalculation {
  const basicComponents = components.filter((item) => item.code === "BASIC" && item.category === "EARNING");
  if (basicComponents.length !== 1 || basicComponents[0].calculationType !== "FIXED") {
    throw new Error("Each salary structure must contain exactly one fixed BASIC earning component");
  }
  const basicAmount = money(basicComponents[0].amount);
  if (basicAmount <= 0) throw new Error("BASIC salary must be greater than zero");

  const items: PayrollCalculatedItem[] = [];
  let grossAmount = 0;
  let taxableGross = 0;
  for (const component of components.filter((item) => item.category === "EARNING")) {
    if (component.calculationType === "PERCENTAGE_OF_GROSS") {
      throw new Error("Percentage-of-gross earnings are not supported because they create circular salary calculations");
    }
    const amount = componentAmount(component.calculationType, component.amount, component.percentage, basicAmount, grossAmount);
    grossAmount = money(grossAmount + amount);
    if (component.isTaxable) taxableGross = money(taxableGross + amount);
    items.push({ code: component.code, name: component.name, category: "EARNING", amount, sourceType: "SALARY_COMPONENT" });
  }

  let employeeDeduction = 0;
  for (const component of components.filter((item) => item.category === "DEDUCTION")) {
    const amount = componentAmount(component.calculationType, component.amount, component.percentage, basicAmount, grossAmount);
    employeeDeduction = money(employeeDeduction + amount);
    items.push({ code: component.code, name: component.name, category: "DEDUCTION", amount, sourceType: "SALARY_COMPONENT" });
  }

  let employerContribution = 0;
  for (const rule of rules.filter((item) => item.isApplicable)) {
    if (!Number.isFinite(rule.ratePercent) || rule.ratePercent < 0 || rule.ratePercent > 100) {
      throw new Error("Statutory rule " + rule.code + " must have a percentage between 0 and 100");
    }
    if (rule.fixedAmount !== null && (!Number.isFinite(rule.fixedAmount) || rule.fixedAmount < 0)) {
      throw new Error("Statutory fixed amounts must be finite and nonnegative");
    }
    if (rule.calculationCap !== null && (!Number.isFinite(rule.calculationCap) || rule.calculationCap < 0)) {
      throw new Error("Statutory calculation caps must be finite and nonnegative");
    }
    if (rule.fixedAmount !== null && rule.ratePercent > 0) {
      throw new Error("Statutory rules must use either a fixed amount or a percentage, not both");
    }
    if (rule.fixedAmount === null && rule.ratePercent === 0) {
      throw new Error("Applicable statutory rules require a positive rate or a fixed amount");
    }
    if (rule.verificationStatus !== "VERIFIED") {
      throw new Error("Applicable statutory rule " + rule.code + " must be verified before payroll generation");
    }
    if (rule.ruleType === "TDS" && rule.contributionSide !== "EMPLOYEE") {
      throw new Error("TDS rules must be configured as employee-side deductions only");
    }
    let base = rule.calculationBase === "BASIC" ? basicAmount
      : rule.calculationBase === "GROSS" ? grossAmount : taxableGross;
    if (rule.calculationCap !== null) base = Math.min(base, rule.calculationCap);
    const calculated = rule.fixedAmount !== null
      ? money(rule.fixedAmount)
      : money(base * rule.ratePercent / 100);
    if (calculated < 0) throw new Error("Statutory amounts cannot be negative");
    if (rule.contributionSide === "EMPLOYEE" || rule.contributionSide === "BOTH") {
      employeeDeduction = money(employeeDeduction + calculated);
      items.push({ code: rule.code, name: rule.name, category: "DEDUCTION", amount: calculated, sourceType: "STATUTORY_RULE" });
    }
    if (rule.contributionSide === "EMPLOYER" || rule.contributionSide === "BOTH") {
      employerContribution = money(employerContribution + calculated);
      items.push({ code: rule.code + "_ER", name: rule.name + " (Employer)", category: "EMPLOYER_CONTRIBUTION", amount: calculated, sourceType: "STATUTORY_RULE" });
    }
  }

  if (employeeDeduction > grossAmount) throw new Error("Total employee deductions cannot exceed gross earnings");
  return {
    basicAmount, grossAmount, employeeDeduction, employerContribution,
    netAmount: money(grossAmount - employeeDeduction), taxableGross, items,
  };
}


export function canTransitionPayrollRun(from: string, to: string): boolean {
  const transitions: Record<string, string[]> = {
    DRAFT: ["APPROVED", "REJECTED"],
    APPROVED: ["PAID"],
    REJECTED: [],
    PAID: [],
    VOID: [],
  };
  return transitions[from]?.includes(to) ?? false;
}
