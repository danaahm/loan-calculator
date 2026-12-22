import {
  LOAN_CATEGORIES,
  type LoanCategory,
  type SavedLoanProfile,
} from "../types/loan";
import { type LoanReminder } from "../types/reminder";

export const isLoanCategory = (value: unknown): value is LoanCategory =>
  LOAN_CATEGORIES.includes(value as LoanCategory);

/** A reminder has no type of its own: it takes that of the loan it tracks. */
export const reminderCategory = (
  reminder: LoanReminder,
  profiles: SavedLoanProfile[]
): LoanCategory | undefined =>
  reminder.linkedProfileId
    ? profiles.find((profile) => profile.id === reminder.linkedProfileId)?.category
    : undefined;
