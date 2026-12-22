import { type SavedLoanProfile } from "../../types/loan";
import {
  NO_DRAFTS,
  clearDraft,
  emptyInput,
  isBlankLoan,
  keepDraft,
  restoreDrafts,
  reviveDraft,
  uniqueLoanName,
} from "../loanDrafts";
import { loanInput } from "./fixtures";

const profile = (id: string, overrides: Partial<SavedLoanProfile> = {}): SavedLoanProfile => ({
  id,
  name: id,
  input: loanInput(),
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  ...overrides,
});

const home = profile("home");
const car = profile("car", { input: loanInput({ amountBorrowed: 30_000 }) });
const draft = loanInput({ amountBorrowed: 25_000 });
const edited = loanInput({ amountBorrowed: 310_000 });

describe("keepDraft", () => {
  it("leaves a new loan alone when a saved loan is opened and edited", () => {
    const withNew = keepDraft(NO_DRAFTS, null, draft);
    const opened = keepDraft(withNew, home, home.input);
    const withEdits = keepDraft(opened, home, edited);

    expect(withEdits.newLoan).toEqual(draft);
    expect(withEdits.edits).toEqual({ home: edited });
  });

  it("keeps the edits of each saved loan apart", () => {
    const first = keepDraft(NO_DRAFTS, home, edited);
    const both = keepDraft(first, car, loanInput({ amountBorrowed: 31_000 }));

    expect(both.edits.home.amountBorrowed).toBe(310_000);
    expect(both.edits.car.amountBorrowed).toBe(31_000);
  });

  it("stores nothing for a saved loan that has not changed", () => {
    expect(keepDraft(NO_DRAFTS, home, home.input)).toBe(NO_DRAFTS);
  });

  it("drops the edits once they are typed back to the saved values", () => {
    const withEdits = keepDraft(NO_DRAFTS, home, edited);
    expect(keepDraft(withEdits, home, home.input).edits).toEqual({});
  });

  it("stores nothing for an untouched new loan, and forgets a cleared one", () => {
    const blank = emptyInput("AUD");
    expect(keepDraft(NO_DRAFTS, null, blank)).toBe(NO_DRAFTS);
    expect(keepDraft({ newLoan: draft, edits: {} }, null, blank).newLoan).toBeNull();
  });

  it("returns the same object when the draft is already up to date", () => {
    const drafts = keepDraft(NO_DRAFTS, null, draft);
    expect(keepDraft(drafts, null, { ...draft })).toBe(drafts);
  });

  it("keeps a half-typed loan", () => {
    const partial = { ...emptyInput("AUD"), amountBorrowed: 25_000 };
    expect(keepDraft(NO_DRAFTS, null, partial).newLoan).toEqual(partial);
  });
});

describe("clearDraft", () => {
  it("empties only the slot it is given", () => {
    const drafts = { newLoan: draft, edits: { home: edited, car: edited } };
    expect(clearDraft(drafts, "home")).toEqual({ newLoan: draft, edits: { car: edited } });
    expect(clearDraft(drafts, null)).toEqual({ newLoan: null, edits: drafts.edits });
  });
});

describe("reviveDraft", () => {
  it("leaves a loan length that was never filled in blank", () => {
    const partial = { ...emptyInput("AUD"), amountBorrowed: 25_000 };
    expect(reviveDraft(partial).loanLengthYears).toBe(0);
    expect(isBlankLoan(reviveDraft(emptyInput("AUD")))).toBe(true);
  });

  it("keeps a real one-month loan", () => {
    const oneMonth = loanInput({ loanLengthYears: 1 / 12 });
    expect(reviveDraft(oneMonth).loanLengthYears).toBeCloseTo(1 / 12);
  });
});

describe("restoreDrafts", () => {
  it("brings back the new loan and the edits", () => {
    expect(restoreDrafts(draft, { home: edited }, [home, car])).toEqual({
      newLoan: draft,
      edits: { home: edited },
    });
  });

  it("does not mistake a saved loan left by an older version for a draft", () => {
    expect(restoreDrafts(home.input, {}, [home]).newLoan).toBeNull();
  });

  it("drops edits to loans that no longer exist", () => {
    expect(restoreDrafts(null, { gone: edited }, [home]).edits).toEqual({});
  });
});

describe("uniqueLoanName", () => {
  it("numbers a name that is taken", () => {
    expect(uniqueLoanName("My loan", [])).toBe("My loan");
    expect(uniqueLoanName("My loan", [profile("a", { name: "my loan " })])).toBe("My loan 2");
    expect(
      uniqueLoanName("My loan", [
        profile("a", { name: "My loan" }),
        profile("b", { name: "My loan 2" }),
      ])
    ).toBe("My loan 3");
  });
});
