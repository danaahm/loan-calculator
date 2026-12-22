import {
  type LoanCategory,
  type RepaymentFrequency,
  type SavedLoanProfile,
} from "../types/loan";
import { type LoanReminder } from "../types/reminder";
import { reminderCategory } from "./loanCategory";
import { calculateBaseRepayment, normalizeInput } from "./loanMath";
import { rateAsOf, repaymentAsOf } from "./reminderMath";

const PER_YEAR: Record<RepaymentFrequency, number> = {
  yearly: 1,
  quarterly: 4,
  monthly: 12,
  fortnightly: 26,
  weekly: 52,
};

/** A plan still running after this long is reported as never finishing. */
const MAX_MONTHS = 100 * 12;
/** Under a cent is float dust, not a debt. */
const CLEARED = 0.005;

/** A loan as the planner sees it: every figure monthly. */
export interface PlanDebt {
  id: string;
  name: string;
  category?: LoanCategory;
  currencyCode: string;
  balance: number;
  ratePercent: number;
  repayment: number;
  /** Has an active reminder, so the balance is today's and the loan is real. */
  tracked: boolean;
}

/**
 * Every loan that could go in a plan. A reminder knows the real balance and
 * repayment, so it stands in for the saved loan it tracks. A saved loan with no
 * reminder is taken as it was saved, and one that is paid off is left out.
 */
export const planDebts = (
  profiles: SavedLoanProfile[],
  reminders: LoanReminder[],
  todayIso: string
): PlanDebt[] => {
  const tracked = reminders
    .filter((item) => item.status === "active" && item.remainingBalance > CLEARED)
    .map((item) => ({
      id: item.id,
      name: item.name,
      category: reminderCategory(item, profiles),
      currencyCode: item.currencyCode,
      balance: item.remainingBalance,
      ratePercent: rateAsOf(item, todayIso),
      repayment:
        (repaymentAsOf(item, todayIso) * PER_YEAR[item.repaymentFrequency]) / 12,
      tracked: true,
    }));
  const covered = new Set(
    reminders
      .filter((item) => item.status !== "archived")
      .map((item) => item.linkedProfileId)
  );
  const saved = profiles
    .filter((profile) => !covered.has(profile.id))
    .map((profile) => ({ profile, input: normalizeInput(profile.input) }))
    .filter(({ input }) => input.amountBorrowed > 0)
    .map(({ profile, input }) => ({
      id: profile.id,
      name: profile.name,
      category: profile.category,
      currencyCode: input.currencyCode,
      balance: input.amountBorrowed,
      ratePercent: input.annualInterestRatePercent,
      repayment: calculateBaseRepayment(
        input.amountBorrowed,
        input.annualInterestRatePercent / 1200,
        Math.max(1, Math.round(input.loanLengthYears * 12))
      ),
      tracked: false,
    }));
  return [...tracked, ...saved];
};

/** Currencies with at least two loans: money in different ones cannot be shared. */
export const planCurrencies = (debts: PlanDebt[]): string[] => {
  const counts = new Map<string, number>();
  debts.forEach(({ currencyCode }) =>
    counts.set(currencyCode, (counts.get(currencyCode) ?? 0) + 1)
  );
  return [...counts].filter(([, count]) => count >= 2).map(([code]) => code);
};

export type PayoffOrder = "highestRate" | "smallestBalance";

const COMPARE: Record<PayoffOrder, (left: PlanDebt, right: PlanDebt) => number> = {
  highestRate: (left, right) =>
    right.ratePercent - left.ratePercent || left.balance - right.balance,
  smallestBalance: (left, right) =>
    left.balance - right.balance || right.ratePercent - left.ratePercent,
};

export interface PayoffPlan {
  months: number;
  interest: number;
  /** When each loan is cleared, soonest first. */
  cleared: { id: string; month: number }[];
}

/**
 * Pays the usual repayment on every loan, then puts whatever is left of the
 * budget on one loan at a time. The budget never shrinks: once a loan is gone,
 * its repayment moves on to the next one. `null` when it never finishes.
 */
const runPlan = (
  debts: PlanDebt[],
  extraPerMonth: number,
  order: PayoffOrder
): PayoffPlan | null => {
  const queue = [...debts]
    .sort(COMPARE[order])
    .map((debt) => ({ ...debt, owing: debt.balance }));
  const budget = extraPerMonth + queue.reduce((total, debt) => total + debt.repayment, 0);
  const cleared: PayoffPlan["cleared"] = [];
  let interest = 0;
  for (let month = 1; month <= MAX_MONTHS; month += 1) {
    const open = queue.filter((debt) => debt.owing > CLEARED);
    let left = budget;
    for (const debt of open) {
      const charged = (debt.owing * debt.ratePercent) / 1200;
      interest += charged;
      const paid = Math.min(debt.owing + charged, debt.repayment);
      debt.owing += charged - paid;
      left -= paid;
    }
    for (const debt of open) {
      const paid = Math.min(debt.owing, left);
      debt.owing -= paid;
      left -= paid;
      if (debt.owing <= CLEARED) {
        cleared.push({ id: debt.id, month });
      }
    }
    if (cleared.length === queue.length) {
      return { months: month, interest, cleared };
    }
  }
  return null;
};

/** Each loan left to run on its own repayment, with nothing extra. */
const runSeparately = (debts: PlanDebt[]): PayoffPlan | null => {
  const plans = debts
    .map((debt) => runPlan([debt], 0, "highestRate"))
    .filter((plan): plan is PayoffPlan => plan !== null);
  if (plans.length < debts.length) {
    return null;
  }
  return {
    months: Math.max(...plans.map((plan) => plan.months)),
    interest: plans.reduce((total, plan) => total + plan.interest, 0),
    cleared: plans
      .flatMap((plan) => plan.cleared)
      .sort((left, right) => left.month - right.month),
  };
};

/** A loan whose repayment does not cover its interest: it only ever grows. */
export const isGrowing = (debt: PlanDebt): boolean =>
  debt.repayment <= (debt.balance * debt.ratePercent) / 1200;

export interface PayoffComparison extends Record<PayoffOrder, PayoffPlan> {
  separate: PayoffPlan;
}

/** `null` with fewer than two loans, or when one of them would never be cleared. */
export const comparePayoffPlans = (
  debts: PlanDebt[],
  extraPerMonth: number
): PayoffComparison | null => {
  if (debts.length < 2) {
    return null;
  }
  const separate = runSeparately(debts);
  const highestRate = runPlan(debts, extraPerMonth, "highestRate");
  const smallestBalance = runPlan(debts, extraPerMonth, "smallestBalance");
  return separate && highestRate && smallestBalance
    ? { separate, highestRate, smallestBalance }
    : null;
};
