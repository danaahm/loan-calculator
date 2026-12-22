import { type SavedLoanProfile } from "../../types/loan";
import { calculateLoan } from "../loanMath";
import {
  comparePayoffPlans,
  isGrowing,
  planCurrencies,
  planDebts,
  type PlanDebt,
} from "../payoffPlan";
import { loanInput, reminder } from "./fixtures";

const TODAY = "2026-12-22";

const debt = (overrides: Partial<PlanDebt> = {}): PlanDebt => ({
  id: "a",
  name: "A",
  currencyCode: "AUD",
  balance: 1_000,
  ratePercent: 0,
  repayment: 100,
  tracked: true,
  ...overrides,
});

const profile = (overrides: Partial<SavedLoanProfile> = {}): SavedLoanProfile => ({
  id: "home",
  name: "Home",
  input: loanInput(),
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  ...overrides,
});

describe("comparePayoffPlans", () => {
  it("moves a cleared loan's repayment on to the next one", () => {
    // Without interest it is plain division: 3,000 owed at 200 a month is 15
    // months, where the larger loan alone would take 20.
    const plans = comparePayoffPlans(
      [debt({ id: "small" }), debt({ id: "large", balance: 2_000 })],
      0
    );
    expect(plans?.separate.months).toBe(20);
    expect(plans?.smallestBalance.months).toBe(15);
    expect(plans?.smallestBalance.cleared).toEqual([
      { id: "small", month: 10 },
      { id: "large", month: 15 },
    ]);
  });

  it("spends money left over in the month a loan is cleared", () => {
    // 100 + 100 + 50 extra: 'small' needs 150 in month 1, leaving 100 for
    // 'large', and month 2 has all 250 for the 200 left on it.
    const plans = comparePayoffPlans(
      [debt({ id: "small", balance: 150 }), debt({ id: "large", balance: 300 })],
      50
    );
    expect(plans?.smallestBalance.cleared).toEqual([
      { id: "small", month: 1 },
      { id: "large", month: 2 },
    ]);
  });

  it("targets the dearest loan or the smallest one", () => {
    const debts = [
      debt({ id: "cheap-small", balance: 5_000, ratePercent: 3, repayment: 100 }),
      debt({ id: "dear-large", balance: 20_000, ratePercent: 18, repayment: 400 }),
    ];
    const plans = comparePayoffPlans(debts, 500);
    expect(plans?.highestRate.cleared[0].id).toBe("dear-large");
    expect(plans?.smallestBalance.cleared[0].id).toBe("cheap-small");
    expect(plans?.highestRate.interest).toBeLessThan(plans?.smallestBalance.interest ?? 0);
    expect(plans?.smallestBalance.interest).toBeLessThan(plans?.separate.interest ?? 0);
  });

  it("agrees with the calculator on loans left to run alone", () => {
    const debts = planDebts(
      [profile(), profile({ id: "car", input: loanInput({ loanLengthYears: 5 }) })],
      [],
      TODAY
    );
    const plans = comparePayoffPlans(debts, 0);
    const interest =
      calculateLoan(loanInput()).baseline.summary.totalInterestPaid +
      calculateLoan(loanInput({ loanLengthYears: 5 })).baseline.summary.totalInterestPaid;
    expect(plans?.separate.months).toBe(360);
    expect(Math.abs((plans?.separate.interest ?? 0) - interest)).toBeLessThan(0.05);
  });

  it("has no plan for one loan, or for one that only grows", () => {
    const growing = debt({ id: "b", balance: 100_000, ratePercent: 12, repayment: 900 });
    expect(comparePayoffPlans([debt()], 100)).toBeNull();
    expect(isGrowing(growing)).toBe(true);
    expect(isGrowing(debt())).toBe(false);
    expect(comparePayoffPlans([debt(), growing], 100)).toBeNull();
  });
});

describe("planDebts", () => {
  it("uses the reminder's live figures in place of the saved loan", () => {
    const debts = planDebts(
      [profile({ category: "home" })],
      [
        reminder({
          id: "r1",
          name: "My home",
          linkedProfileId: "home",
          remainingBalance: 250_000,
          annualInterestRatePercent: 5,
          repaymentAmount: 1_200,
          repaymentFrequency: "fortnightly",
        }),
      ],
      TODAY
    );
    expect(debts).toEqual([
      {
        id: "r1",
        name: "My home",
        category: "home",
        currencyCode: "AUD",
        balance: 250_000,
        ratePercent: 5,
        repayment: 2_600,
        tracked: true,
      },
    ]);
  });

  it("leaves out a loan that is paid off, and keeps one that is only archived", () => {
    const linked = (status: "completed" | "archived") =>
      planDebts(
        [profile()],
        [reminder({ id: "r1", linkedProfileId: "home", remainingBalance: 0, status })],
        TODAY
      );
    expect(linked("completed")).toEqual([]);
    expect(linked("archived").map((item) => [item.id, item.tracked])).toEqual([
      ["home", false],
    ]);
  });
});

describe("planCurrencies", () => {
  it("lists only currencies with two loans to plan between", () => {
    expect(
      planCurrencies([
        debt({ id: "1" }),
        debt({ id: "2", currencyCode: "USD" }),
        debt({ id: "3" }),
      ])
    ).toEqual(["AUD"]);
  });
});
