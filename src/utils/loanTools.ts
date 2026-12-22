import {
  type LoanInput,
  type RepaymentFrequency,
  type SavedLoanProfile,
} from "../types/loan";
import { type LoanReminder } from "../types/reminder";
import {
  calculateBaseRepayment,
  calculateLoan,
  calculateWithOneOff,
  normalizeInput,
  type OneOffPayment,
} from "./loanMath";
import { rateAsOf, repaymentAsOf } from "./reminderMath";

const PERIODS_PER_YEAR: Record<RepaymentFrequency, number> = {
  yearly: 1,
  quarterly: 4,
  monthly: 12,
  fortnightly: 26,
  weekly: 52,
};

const periodRateOf = (ratePercent: number, periodsPerYear: number): number =>
  ratePercent / 100 / periodsPerYear;

export interface BorrowingPower {
  amount: number;
  totalRepaid: number;
  totalInterest: number;
}

/**
 * The loan a repayment can carry: the calculator's repayment formula solved
 * for the amount instead. `null` until there is a repayment and a term.
 */
export const calculateBorrowingPower = ({
  repayment,
  frequency,
  ratePercent,
  years,
}: {
  repayment: number;
  frequency: RepaymentFrequency;
  ratePercent: number;
  years: number;
}): BorrowingPower | null => {
  if (repayment <= 0 || years <= 0) {
    return null;
  }
  const periodsPerYear = PERIODS_PER_YEAR[frequency];
  const periods = Math.max(1, Math.round(years * periodsPerYear));
  const perDollar = calculateBaseRepayment(
    1,
    periodRateOf(ratePercent, periodsPerYear),
    periods
  );
  const amount = repayment / perDollar;
  const totalRepaid = repayment * periods;
  return { amount, totalRepaid, totalInterest: Math.max(0, totalRepaid - amount) };
};

export interface RefinanceTerms {
  balance: number;
  currentRatePercent: number;
  yearsLeft: number;
  newRatePercent: number;
  newYears: number;
  /** Everything it costs to change: exit, application and legal fees. */
  switchCost: number;
}

export interface RefinanceResult {
  currentRepayment: number;
  newRepayment: number;
  /** Interest left to pay on each loan from today. */
  currentInterest: number;
  newInterest: number;
  /** Interest saved over the whole loan, less the cost. Negative is a loss. */
  lifetimeSaving: number;
  /** Months until the interest saved covers the cost; `null` when it never does. */
  breakEvenMonths: number | null;
}

/** Interest charged in each month of a level monthly loan. */
const monthlyInterest = (balance: number, ratePercent: number, years: number) => {
  const months = Math.max(1, Math.round(years * 12));
  const rate = periodRateOf(ratePercent, 12);
  const repayment = calculateBaseRepayment(balance, rate, months);
  const interest: number[] = [];
  let owing = balance;
  for (let month = 0; month < months; month += 1) {
    const charged = owing * rate;
    interest.push(charged);
    owing = Math.max(0, owing + charged - repayment);
  }
  return { repayment, interest };
};

const sum = (values: number[]): number => values.reduce((total, value) => total + value, 0);

/**
 * Compares interest rather than repayments. A longer new term always lowers
 * the repayment, so judged by that alone a dearer loan looks like a saving.
 */
export const calculateRefinance = (terms: RefinanceTerms): RefinanceResult | null => {
  if (terms.balance <= 0 || terms.yearsLeft <= 0 || terms.newYears <= 0) {
    return null;
  }
  const current = monthlyInterest(
    terms.balance,
    terms.currentRatePercent,
    terms.yearsLeft
  );
  const next = monthlyInterest(terms.balance, terms.newRatePercent, terms.newYears);
  const currentInterest = sum(current.interest);
  const newInterest = sum(next.interest);

  let saved = 0;
  let breakEvenMonths: number | null = null;
  const months = Math.max(current.interest.length, next.interest.length);
  for (let month = 0; month < months && breakEvenMonths === null; month += 1) {
    saved += (current.interest[month] ?? 0) - (next.interest[month] ?? 0);
    if (saved > 0 && saved >= terms.switchCost) {
      breakEvenMonths = month + 1;
    }
  }

  return {
    currentRepayment: current.repayment,
    newRepayment: next.repayment,
    currentInterest,
    newInterest,
    lifetimeSaving: currentInterest - newInterest - terms.switchCost,
    breakEvenMonths,
  };
};

/**
 * Where a saved loan stands today, to start a refinance check from. A reminder
 * that tracks the loan knows its real balance and rate; without one the loan is
 * taken as it was saved.
 */
export const refinanceStart = (
  profile: SavedLoanProfile,
  reminders: LoanReminder[],
  todayIso: string
): Pick<RefinanceTerms, "balance" | "currentRatePercent" | "yearsLeft"> => {
  const input = normalizeInput(profile.input);
  const reminder = reminders.find(
    (item) => item.status === "active" && item.linkedProfileId === profile.id
  );
  if (!reminder || reminder.remainingBalance <= 0) {
    return {
      balance: input.amountBorrowed,
      currentRatePercent: input.annualInterestRatePercent,
      yearsLeft: input.loanLengthYears,
    };
  }
  const currentRatePercent = rateAsOf(reminder, todayIso);
  const periodsPerYear = PERIODS_PER_YEAR[reminder.repaymentFrequency];
  const rate = periodRateOf(currentRatePercent, periodsPerYear);
  const repayment = repaymentAsOf(reminder, todayIso);
  // How many more repayments of this size clear the balance.
  const periods =
    rate > 0
      ? -Math.log(1 - (reminder.remainingBalance * rate) / repayment) / Math.log(1 + rate)
      : reminder.remainingBalance / repayment;
  return {
    balance: reminder.remainingBalance,
    currentRatePercent,
    // Repayments that never clear the loan have no answer: use the saved term.
    yearsLeft:
      Number.isFinite(periods) && periods > 0
        ? Math.max(1 / 12, periods / periodsPerYear)
        : input.loanLengthYears,
  };
};

/** The same loan with a regular extra repayment starting straight away. */
export const withExtraRepayment = (
  input: LoanInput,
  amount: number,
  frequency: RepaymentFrequency
): LoanInput => ({
  ...input,
  extraRepayment: {
    enabled: amount > 0,
    amount,
    frequency,
    startAfterValue: 0,
    startAfterUnit: "months",
  },
});

export interface ExtraRepaymentEffect {
  interestWithout: number;
  interestWith: number;
  interestSaved: number;
  yearsWithout: number;
  yearsWith: number;
  yearsSaved: number;
}

/**
 * What paying extra, regularly or once, does to a loan. Everything else about the loan,
 * offset and rate changes included, is the same on both sides, so the
 * difference is down to the extra money alone.
 */
export const calculateExtraEffect = (
  input: LoanInput,
  amount: number,
  frequency: RepaymentFrequency,
  oneOff: OneOffPayment = { amount: 0, afterYears: 0 }
): ExtraRepaymentEffect | null => {
  if (input.amountBorrowed <= 0 || input.loanLengthYears <= 0) {
    return null;
  }
  const loan = normalizeInput(input);
  const without = calculateLoan(withExtraRepayment(loan, 0, frequency)).activeSchedule.summary;
  const withIt = calculateWithOneOff(
    withExtraRepayment(loan, amount, frequency),
    oneOff
  ).summary;
  return {
    interestWithout: without.totalInterestPaid,
    interestWith: withIt.totalInterestPaid,
    interestSaved: Math.max(0, without.totalInterestPaid - withIt.totalInterestPaid),
    yearsWithout: without.payoffYears,
    yearsWith: withIt.payoffYears,
    yearsSaved: Math.max(0, without.payoffYears - withIt.payoffYears),
  };
};
