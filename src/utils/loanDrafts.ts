import { type LoanInput, type SavedLoanProfile } from "../types/loan";
import { MIN_LOAN_LENGTH_YEARS, normalizeInput } from "./loanMath";

/**
 * Work the user has not saved yet. A new loan and each saved loan have a slot
 * of their own, so opening one never touches what was typed into another.
 */
export interface LoanDrafts {
  /** The loan being worked out that is not in the saved list. */
  newLoan: LoanInput | null;
  /** Changes to saved loans that have not been saved, by profile id. */
  edits: Record<string, LoanInput>;
}

export const NO_DRAFTS: LoanDrafts = { newLoan: null, edits: {} };

const FORM_DEFAULTS: LoanInput = {
  currencyCode: "AUD",
  amountBorrowed: 0,
  annualInterestRatePercent: 0,
  rateChanges: { enabled: false, changes: [] },
  interestOnly: { enabled: false, lengthValue: 5, lengthUnit: "years" },
  repaymentFrequency: "monthly",
  loanLengthYears: 0,
  loanTermMode: "length",
  loanStartDate: null,
  loanEndDate: null,
  accountFeeEnabled: false,
  accountFee: 8,
  accountFeeFrequency: "monthly",
  extraRepayment: {
    enabled: false,
    amount: 200,
    frequency: "monthly",
    startAfterValue: 12,
    startAfterUnit: "months",
  },
  lumpSum: { enabled: false, amount: 0 },
  offsetSavings: {
    enabled: false,
    amount: 0,
    contribution: { enabled: false, amount: 200, frequency: "monthly" },
  },
};

/**
 * A brand-new loan starts blank in the mandatory fields. Optional sections keep
 * their prefill so they are not empty the moment a user switches one on.
 */
export const emptyInput = (currencyCode: string): LoanInput => ({
  ...FORM_DEFAULTS,
  currencyCode,
});

/**
 * Reads a stored draft into today's shape. Unlike `normalizeInput` it leaves a
 * loan length that has not been filled in blank, rather than raising it to the
 * one-month minimum: a half-typed loan has to come back exactly as it was.
 */
export const reviveDraft = (raw: Partial<LoanInput>): LoanInput => {
  const input = normalizeInput(raw);
  const lengthLeftBlank =
    raw.loanLengthYears === 0 && input.loanLengthYears === MIN_LOAN_LENGTH_YEARS;
  return lengthLeftBlank ? { ...input, loanLengthYears: 0 } : input;
};

/** Two inputs with the same hash describe the same loan. */
export const loanHash = (input: LoanInput): string => JSON.stringify(reviveDraft(input));

/** Nothing typed yet, so there is nothing to keep. */
export const isBlankLoan = (input: LoanInput): boolean =>
  input.amountBorrowed <= 0 &&
  input.annualInterestRatePercent <= 0 &&
  input.loanLengthYears <= 0;

/** Empties one slot: a saved loan's edits, or the new loan when `null`. */
export const clearDraft = (drafts: LoanDrafts, profileId: string | null): LoanDrafts => {
  if (profileId === null) {
    return drafts.newLoan === null ? drafts : { ...drafts, newLoan: null };
  }
  if (!(profileId in drafts.edits)) {
    return drafts;
  }
  const { [profileId]: _dropped, ...edits } = drafts.edits;
  return { ...drafts, edits };
};

/**
 * Keeps what is on the form in the slot it belongs to. Returns the same object
 * when nothing changed, so callers can skip writing it to storage.
 */
export const keepDraft = (
  drafts: LoanDrafts,
  profile: SavedLoanProfile | null,
  input: LoanInput
): LoanDrafts => {
  const nothingToKeep = profile
    ? loanHash(input) === loanHash(profile.input)
    : isBlankLoan(input);
  if (nothingToKeep) {
    return clearDraft(drafts, profile?.id ?? null);
  }
  const current = profile ? drafts.edits[profile.id] : drafts.newLoan;
  if (current && loanHash(current) === loanHash(input)) {
    return drafts;
  }
  return profile
    ? { ...drafts, edits: { ...drafts.edits, [profile.id]: input } }
    : { ...drafts, newLoan: input };
};

/**
 * Drafts as they were stored, checked against the saved loans. Versions before
 * 1.11 had one slot holding whichever loan was last on the form, so a stored
 * loan identical to a saved one is that saved loan and not a draft.
 */
export const restoreDrafts = (
  storedInput: Partial<LoanInput> | null,
  storedEdits: Record<string, Partial<LoanInput>>,
  profiles: SavedLoanProfile[]
): LoanDrafts => {
  const stored = storedInput ? reviveDraft(storedInput) : null;
  const isDraft =
    stored !== null &&
    !isBlankLoan(stored) &&
    !profiles.some((profile) => loanHash(profile.input) === loanHash(stored));
  return profiles.reduce<LoanDrafts>(
    (drafts, profile) => {
      const edited = storedEdits[profile.id];
      return edited ? keepDraft(drafts, profile, reviveDraft(edited)) : drafts;
    },
    { newLoan: isDraft ? stored : null, edits: {} }
  );
};

/** `base`, or `base 2`, `base 3`… so two saved loans never start out alike. */
export const uniqueLoanName = (base: string, profiles: SavedLoanProfile[]): string => {
  const taken = new Set(profiles.map((profile) => profile.name.trim().toLowerCase()));
  let name = base;
  for (let suffix = 2; taken.has(name.toLowerCase()); suffix += 1) {
    name = `${base} ${suffix}`;
  }
  return name;
};
