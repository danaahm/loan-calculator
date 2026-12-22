import { type RepaymentFrequency, type SavedLoanProfile } from "../types/loan";
import { type LoanReminder } from "../types/reminder";
import { calculateLoan, normalizeInput } from "./loanMath";
import {
  amountDueForReminder,
  buildUpcomingRepayments,
  safeRound,
  type UpcomingRepayment,
} from "./reminderMath";

const PER_YEAR: Record<RepaymentFrequency, number> = {
  yearly: 1,
  quarterly: 4,
  monthly: 12,
  fortnightly: 26,
  weekly: 52,
};

/** Every tracked loan in one currency, added together. */
export interface LoansOverview {
  currencyCode: string;
  loanCount: number;
  /** Repayments and fees as a monthly figure, whatever each loan's frequency. */
  monthlyRepayments: number;
  remaining: number;
  original: number;
  /** What the extra repayments and offsets on these loans save, if anything. */
  planSavings: number;
}

const monthlyCost = (reminder: LoanReminder): number => {
  // The fee is added at its own yearly rate: in the amount due, a yearly fee
  // would count twelve times over in the month it lands and not at all after.
  const repayment = amountDueForReminder({ ...reminder, accountFee: 0 });
  return (
    (repayment * PER_YEAR[reminder.repaymentFrequency] +
      reminder.accountFee * PER_YEAR[reminder.accountFeeFrequency]) /
    12
  );
};

const planSavingsOf = (profile: SavedLoanProfile | undefined): number =>
  profile
    ? Math.max(0, calculateLoan(normalizeInput(profile.input)).savings.moneySaved)
    : 0;

/**
 * Totals across active reminders. Money in different currencies cannot be
 * added up, so each currency has a total of its own, the most used one first.
 */
export const buildLoansOverview = (
  reminders: LoanReminder[],
  profiles: SavedLoanProfile[]
): LoansOverview[] => {
  const byCurrency = new Map<string, LoansOverview>();
  const countedProfiles = new Set<string>();
  for (const reminder of reminders) {
    if (reminder.status !== "active") {
      continue;
    }
    const total = byCurrency.get(reminder.currencyCode) ?? {
      currencyCode: reminder.currencyCode,
      loanCount: 0,
      monthlyRepayments: 0,
      remaining: 0,
      original: 0,
      planSavings: 0,
    };
    total.loanCount += 1;
    total.monthlyRepayments += monthlyCost(reminder);
    total.remaining += reminder.remainingBalance;
    total.original += Math.max(reminder.originalAmount, reminder.remainingBalance);
    const { linkedProfileId } = reminder;
    if (linkedProfileId && !countedProfiles.has(linkedProfileId)) {
      countedProfiles.add(linkedProfileId);
      const profile = profiles.find((item) => item.id === linkedProfileId);
      if (profile?.input.currencyCode === reminder.currencyCode) {
        total.planSavings += planSavingsOf(profile);
      }
    }
    byCurrency.set(reminder.currencyCode, total);
  }
  return [...byCurrency.values()]
    .map((total) => ({
      ...total,
      monthlyRepayments: safeRound(total.monthlyRepayments),
      remaining: safeRound(total.remaining),
      original: safeRound(total.original),
      planSavings: safeRound(total.planSavings),
    }))
    .sort((left, right) => right.loanCount - left.loanCount);
};

/**
 * The active reminder that follows a saved loan, if it has one. Where there are
 * several, one that sends alerts comes first.
 */
export const reminderForProfile = (
  reminders: LoanReminder[],
  profileId: string
): LoanReminder | null => {
  const linked = reminders.filter(
    (reminder) =>
      reminder.status === "active" && reminder.linkedProfileId === profileId
  );
  return linked.find((reminder) => reminder.notificationsEnabled) ?? linked[0] ?? null;
};

/** The next repayment of each tracked loan, soonest first: one row per loan. */
export const buildNextRepayments = (reminders: LoanReminder[]): UpcomingRepayment[] =>
  reminders
    .flatMap((reminder) => buildUpcomingRepayments([reminder], 1))
    .sort(
      (left, right) =>
        left.date.localeCompare(right.date) ||
        left.reminder.name.localeCompare(right.reminder.name)
    );
