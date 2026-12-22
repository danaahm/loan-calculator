import { type RepaymentFrequency } from "../types/loan";

const PER_YEAR: Record<RepaymentFrequency, number> = {
  yearly: 1,
  quarterly: 4,
  monthly: 12,
  fortnightly: 26,
  weekly: 52,
};

const MAX_YEARS = 100;

export interface SavingsGoalTerms {
  target: number;
  saved: number;
  contribution: number;
  frequency: RepaymentFrequency;
  ratePercent: number;
}

export interface SavingsGoalResult {
  /** Whole months until the target is reached, rounded up. 0 when it already is. */
  months: number;
  contributed: number;
  interest: number;
}

/**
 * How long savings take to reach a target. Each deposit goes in at the end of
 * its period, after that period's interest. `"never"` when the target is over
 * 100 years away, and `null` until there is a target.
 */
export const calculateSavingsGoal = ({
  target,
  saved,
  contribution,
  frequency,
  ratePercent,
}: SavingsGoalTerms): SavingsGoalResult | "never" | null => {
  if (target <= 0) {
    return null;
  }
  const perYear = PER_YEAR[frequency];
  const rate = ratePercent / 100 / perYear;
  let balance = saved;
  let interest = 0;
  let periods = 0;
  // Half a cent of slack, so float dust cannot cost a whole extra deposit.
  while (balance < target - 0.005) {
    if (periods >= MAX_YEARS * perYear) {
      return "never";
    }
    const earned = balance * rate;
    interest += earned;
    balance += earned + contribution;
    periods += 1;
  }
  return {
    // The slack keeps 12.000000001 at 12 months.
    months: Math.max(0, Math.ceil((periods * 12) / perYear - 1e-9)),
    contributed: periods * contribution,
    interest,
  };
};
