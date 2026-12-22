import { calculateBorrowingPower } from "./loanTools";

/** Which income a limit is measured against: before tax, or take-home. */
export type IncomeBasis = "gross" | "net";

export interface IncomeShare {
  percent: number;
  of: IncomeBasis;
  /** Other percentages for lower incomes, by monthly income, lowest first. */
  bands?: { below: number; percent: number }[];
  /** What comes off the income before the percentage is taken. */
  after?: "livingCosts" | "debts";
}

/**
 * How one country decides what someone can borrow. Every limit is optional:
 * countries use different ones, and the lowest that applies wins.
 */
export interface LendingRule {
  /** ISO country code, or "OTHER" for a country without rules of its own here. */
  code: string;
  /** `null` uses the app's own currency. */
  currencyCode: string | null;
  /** Who sets or describes these limits, shown with the estimate. */
  source?: string;
  /** What banks usually do, where no official limit exists. */
  typical?: boolean;
  /** The most of the income that all debt repayments together may take, in %. */
  debtShare?: IncomeShare;
  /** The most of the income that the new loan alone may take, in %. */
  housingShare?: IncomeShare;
  /** The most that may be owed, as a multiple of a year's income. */
  incomeMultiple?: { times: number; of: IncomeBasis; counts: "allDebt" | "newLoan" };
  /** Percentage points added to the rate when testing the repayment. */
  addedPoints: number;
  /** The lowest rate a repayment is tested at, whatever the loan's own rate. */
  lowestTestRate?: number;
  /** The added points stop here; a loan already dearer is tested at its own rate. */
  addedPointsCeiling?: number;
  /** The longest term allowed or counted. */
  maxYears?: number;
  /** The monthly repayment assumed on a credit card. */
  card: {
    percent: number;
    of: "limit" | "balance";
    /** No source was found, so the percentage is this app's own guess. */
    assumed?: boolean;
  };
}

export interface IncomeBorrowingInput {
  rule: LendingRule;
  /** Monthly take-home pay. Zero is "not given". */
  takeHome: number;
  /** Yearly income before tax. Zero is "not given". */
  grossYearly: number;
  livingCosts: number;
  loanRepayments: number;
  /** What is still owed on those loans; only income multiples use it. */
  loansOwing: number;
  /** Credit card limits or balances, whichever the country counts. */
  cards: number;
  ratePercent: number;
  years: number;
  /** The user's own values for the two assumptions that can be changed. */
  addedPoints: number;
  cardPercent: number;
}

export type BorrowingLimitKind =
  | "leftOver"
  | "debtShare"
  | "housingShare"
  | "incomeMultiple";

export interface BorrowingLimit {
  kind: BorrowingLimitKind;
  /** The largest loan this limit alone would allow. */
  amount: number;
}

export interface IncomeBorrowing {
  amount: number;
  /** The monthly repayment on `amount` at the loan's own rate. */
  repayment: number;
  /** Every limit that could be worked out, the tightest first. */
  limits: BorrowingLimit[];
  testRate: number;
  /** The term used, which a country may cap below the one asked for. */
  years: number;
  cardRepayment: number;
  /** Take-home pay less costs and debts. `null` without a take-home figure. */
  leftOver: number | null;
}

/** An estimate shown to the dollar looks like a promise, so keep three figures. */
export const roundDownEstimate = (amount: number): number => {
  if (!(amount > 0)) {
    return 0;
  }
  const step = 10 ** Math.max(0, Math.floor(Math.log10(amount)) - 2);
  // The nudge keeps 450,000 from becoming 449,000 over a floating point crumb.
  return Math.floor(amount / step + 1e-9) * step;
};

/** True when the country has a limit that needs the income before tax. */
export const usesGrossIncome = (rule: LendingRule): boolean =>
  [rule.debtShare, rule.housingShare, rule.incomeMultiple].some(
    (limit) => limit?.of === "gross"
  );

/** The percentage that applies to this income, which some countries vary by band. */
export const sharePercent = (share: IncomeShare, monthlyIncome: number): number =>
  share.bands?.find((band) => monthlyIncome < band.below)?.percent ?? share.percent;

const testRateFor = (rule: LendingRule, ratePercent: number, addedPoints: number): number => {
  const raised = Math.min(ratePercent + addedPoints, rule.addedPointsCeiling ?? Infinity);
  return Math.max(ratePercent, raised, rule.lowestTestRate ?? 0);
};

/**
 * What a lender might offer on an income. Each limit gives the largest loan it
 * would allow, and the smallest of those is the answer. `null` until there is
 * an income and a term to work with.
 */
export const calculateIncomeBorrowing = (
  input: IncomeBorrowingInput
): IncomeBorrowing | null => {
  const { rule, takeHome, grossYearly, livingCosts, loanRepayments, ratePercent } = input;
  const years = Math.min(input.years, rule.maxYears ?? input.years);
  if (years <= 0) {
    return null;
  }
  const testRate = testRateFor(rule, ratePercent, input.addedPoints);
  const loanFor = (repayment: number): number =>
    calculateBorrowingPower({
      repayment,
      frequency: "monthly",
      ratePercent: testRate,
      years,
    })?.amount ?? 0;

  const cardRepayment = (input.cards * input.cardPercent) / 100;
  const debts = loanRepayments + cardRepayment;
  const monthlyIncome = (basis: IncomeBasis): number =>
    basis === "gross" ? grossYearly / 12 : takeHome;
  const shareOfIncome = (share: IncomeShare): number => {
    const income = monthlyIncome(share.of);
    const taken = share.after === "debts" ? debts : share.after ? livingCosts : 0;
    return (Math.max(0, income - taken) * sharePercent(share, income)) / 100;
  };

  const limits: BorrowingLimit[] = [];
  const leftOver = takeHome > 0 ? takeHome - livingCosts - debts : null;
  if (leftOver !== null) {
    limits.push({ kind: "leftOver", amount: loanFor(leftOver) });
  }
  const { debtShare, housingShare, incomeMultiple } = rule;
  if (debtShare && monthlyIncome(debtShare.of) > 0) {
    limits.push({ kind: "debtShare", amount: loanFor(shareOfIncome(debtShare) - debts) });
  }
  if (housingShare && monthlyIncome(housingShare.of) > 0) {
    limits.push({ kind: "housingShare", amount: loanFor(shareOfIncome(housingShare)) });
  }
  if (incomeMultiple && monthlyIncome(incomeMultiple.of) > 0) {
    const most = monthlyIncome(incomeMultiple.of) * 12 * incomeMultiple.times;
    const owed = incomeMultiple.counts === "allDebt" ? input.loansOwing + input.cards : 0;
    limits.push({ kind: "incomeMultiple", amount: Math.max(0, most - owed) });
  }
  if (limits.length === 0) {
    return null;
  }

  limits.sort((left, right) => left.amount - right.amount);
  const amount = roundDownEstimate(limits[0].amount);
  const perUnit = calculateBorrowingPower({
    repayment: 1,
    frequency: "monthly",
    ratePercent,
    years,
  });
  return {
    amount,
    repayment: perUnit ? amount / perUnit.amount : 0,
    limits,
    testRate,
    years,
    cardRepayment,
    leftOver,
  };
};
