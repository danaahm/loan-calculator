import { type SavedLoanProfile } from "../../types/loan";
import { addDays, todayLocalIso } from "../dateIso";
import { calculateLoan } from "../loanMath";
import { buildLoansOverview, buildNextRepayments } from "../loanOverview";
import {
  calculateBorrowingPower,
  calculateExtraEffect,
  calculateRefinance,
  refinanceStart,
} from "../loanTools";
import { loanInput, reminder } from "./fixtures";

const profile = (overrides: Partial<SavedLoanProfile> = {}): SavedLoanProfile => ({
  id: "home",
  name: "Home",
  input: loanInput(),
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  ...overrides,
});

describe("calculateBorrowingPower", () => {
  it("undoes the calculator's own repayment", () => {
    const first = calculateLoan(loanInput()).baseline.periodRows[0];
    const power = calculateBorrowingPower({
      repayment: first.principalPaid + first.interestPaid,
      frequency: "monthly",
      ratePercent: 6,
      years: 30,
    });
    // The repayment is rounded to a cent, which is under a dollar of loan.
    expect(Math.abs((power?.amount ?? 0) - 300_000)).toBeLessThan(1);
  });

  it("matches the known answer for $3,000 a month at 6% over 30 years", () => {
    const power = calculateBorrowingPower({
      repayment: 3_000,
      frequency: "monthly",
      ratePercent: 6,
      years: 30,
    });
    expect(power?.amount).toBeCloseTo(500_374.84, 1);
    expect(power?.totalRepaid).toBe(1_080_000);
  });

  it("handles an interest-free loan", () => {
    const power = calculateBorrowingPower({
      repayment: 100,
      frequency: "weekly",
      ratePercent: 0,
      years: 1,
    });
    expect(power?.amount).toBeCloseTo(5_200);
    expect(power?.totalInterest).toBeCloseTo(0);
  });

  it("has no answer without a repayment or a term", () => {
    const base = { frequency: "monthly" as const, ratePercent: 6 };
    expect(calculateBorrowingPower({ ...base, repayment: 0, years: 30 })).toBeNull();
    expect(calculateBorrowingPower({ ...base, repayment: 500, years: 0 })).toBeNull();
  });
});

describe("calculateRefinance", () => {
  const terms = {
    balance: 500_000,
    currentRatePercent: 6.2,
    yearsLeft: 25,
    newRatePercent: 5.75,
    newYears: 25,
    switchCost: 1_200,
  };

  it("breaks even once the interest saved covers the cost", () => {
    const result = calculateRefinance(terms);
    // About 0.45% of 500,000 a year, so roughly 187 a month: 7 months.
    expect(result?.breakEvenMonths).toBe(7);
    expect(result?.lifetimeSaving).toBeGreaterThan(30_000);
  });

  it("agrees with the calculator on interest left to pay", () => {
    const loan = calculateLoan(
      loanInput({
        amountBorrowed: 500_000,
        annualInterestRatePercent: 6.2,
        loanLengthYears: 25,
      })
    );
    const difference =
      (calculateRefinance(terms)?.currentInterest ?? 0) -
      loan.activeSchedule.summary.totalInterestPaid;
    expect(Math.abs(difference)).toBeLessThan(5);
  });

  it("does not call a longer, dearer loan a saving because repayments drop", () => {
    const result = calculateRefinance({ ...terms, yearsLeft: 15, newYears: 30 });
    expect(result!.newRepayment).toBeLessThan(result!.currentRepayment);
    expect(result!.lifetimeSaving).toBeLessThan(0);
  });

  it("never breaks even on a higher rate, even when switching is free", () => {
    const result = calculateRefinance({ ...terms, newRatePercent: 6.5, switchCost: 0 });
    expect(result?.breakEvenMonths).toBeNull();
  });
});

describe("refinanceStart", () => {
  it("uses the tracked balance, and the years its repayments still need", () => {
    const tracked = reminder({
      linkedProfileId: "home",
      remainingBalance: 200_000,
      annualInterestRatePercent: 6,
      repaymentAmount: 1_798.65,
    });
    const start = refinanceStart(profile(), [tracked], "2026-01-01");
    expect(start.balance).toBe(200_000);
    expect(start.yearsLeft).toBeGreaterThan(13);
    expect(start.yearsLeft).toBeLessThan(14);
  });

  it("falls back to the saved loan when it is not tracked or never clears", () => {
    const saved = { balance: 300_000, currentRatePercent: 6, yearsLeft: 30 };
    expect(refinanceStart(profile(), [], "2026-01-01")).toEqual(saved);
    const stuck = reminder({
      linkedProfileId: "home",
      remainingBalance: 300_000,
      annualInterestRatePercent: 6,
      repaymentAmount: 100,
    });
    expect(refinanceStart(profile(), [stuck], "2026-01-01").yearsLeft).toBe(30);
  });
});

describe("calculateExtraEffect", () => {
  it("matches the calculator's own saving on a plain loan", () => {
    const expected = calculateLoan(
      loanInput({ extraRepayment: { enabled: true, amount: 500, startAfterValue: 0 } })
    ).savings;
    const effect = calculateExtraEffect(loanInput(), 500, "monthly");
    expect(effect?.interestSaved).toBeCloseTo(expected.interestSaved, 1);
    expect(effect?.yearsSaved).toBeCloseTo(expected.yearsSaved);
  });

  it("measures the whole extra, not the change from one already set up", () => {
    const already = loanInput({
      extraRepayment: { enabled: true, amount: 300, startAfterValue: 0 },
    });
    expect(calculateExtraEffect(already, 500, "monthly")).toEqual(
      calculateExtraEffect(loanInput(), 500, "monthly")
    );
  });

  it("shortens an interest-free loan by exactly what a one-off payment covers", () => {
    // 300,000 over 30 years is 833.33 a month; 100,000 is ten years of that.
    const loan = loanInput({ annualInterestRatePercent: 0 });
    for (const afterYears of [0, 5]) {
      const effect = calculateExtraEffect(loan, 0, "monthly", {
        amount: 100_000,
        afterYears,
      });
      expect(effect?.yearsSaved).toBeCloseTo(10);
      expect(effect?.interestSaved).toBe(0);
    }
  });

  it("keeps the repayment the same after a one-off payment", () => {
    // Repayments left on 250,000 at the 300,000 loan's own repayment.
    const repayment = (300_000 * 0.005) / (1 - 1.005 ** -360);
    const months = Math.ceil(
      -Math.log(1 - (250_000 * 0.005) / repayment) / Math.log(1.005)
    );
    const effect = calculateExtraEffect(loanInput(), 0, "monthly", {
      amount: 50_000,
      afterYears: 0,
    });
    expect(effect?.yearsWith).toBeCloseTo(months / 12);
  });

  it("saves less the later a one-off payment is made, and nothing once it is repaid", () => {
    const savedAfter = (afterYears: number) =>
      calculateExtraEffect(loanInput(), 0, "monthly", { amount: 50_000, afterYears })
        ?.interestSaved ?? 0;
    expect(savedAfter(0)).toBeGreaterThan(savedAfter(10));
    expect(savedAfter(10)).toBeGreaterThan(0);
    expect(savedAfter(40)).toBe(0);
  });

  it("copes with a one-off payment larger than the loan", () => {
    const effect = calculateExtraEffect(loanInput(), 0, "monthly", {
      amount: 900_000,
      afterYears: 0,
    });
    expect(effect).toMatchObject({ interestWith: 0, yearsWith: 0 });
  });

  it("changes nothing when the extra is zero", () => {
    expect(calculateExtraEffect(loanInput(), 0, "monthly")?.interestSaved).toBe(0);
  });
});

describe("buildLoansOverview", () => {
  it("adds loans up as monthly figures, each currency apart", () => {
    const totals = buildLoansOverview(
      [
        reminder({ id: "a", repaymentAmount: 1_000, remainingBalance: 90_000 }),
        reminder({ id: "b", repaymentAmount: 300, repaymentFrequency: "fortnightly" }),
        reminder({ id: "c", currencyCode: "USD", repaymentAmount: 50 }),
        reminder({ id: "d", status: "archived" }),
      ],
      []
    );
    expect(totals.map((item) => item.currencyCode)).toEqual(["AUD", "USD"]);
    expect(totals[0].loanCount).toBe(2);
    expect(totals[0].monthlyRepayments).toBe(1_650);
    expect(totals[0].remaining).toBe(190_000);
  });

  it("rounds a monthly figure that does not come out even to the cent", () => {
    const [total] = buildLoansOverview(
      [reminder({ repaymentAmount: 355, repaymentFrequency: "fortnightly" })],
      []
    );
    expect(total.monthlyRepayments).toBe(769.17);
  });

  it("spreads a yearly fee over the year", () => {
    const [total] = buildLoansOverview(
      [reminder({ accountFee: 120, accountFeeFrequency: "yearly" })],
      []
    );
    expect(total.monthlyRepayments).toBeCloseTo(1_010);
  });

  it("counts a loan's plan savings once", () => {
    const saved = profile({
      input: loanInput({
        extraRepayment: { enabled: true, amount: 500, startAfterValue: 0 },
      }),
    });
    const linked = { linkedProfileId: "home" };
    const [one] = buildLoansOverview([reminder({ id: "a", ...linked })], [saved]);
    const [two] = buildLoansOverview(
      [reminder({ id: "a", ...linked }), reminder({ id: "b", ...linked })],
      [saved]
    );
    expect(one.planSavings).toBeGreaterThan(0);
    expect(two.planSavings).toBe(one.planSavings);
  });
});

describe("buildNextRepayments", () => {
  it("lists each loan once, soonest first", () => {
    const today = todayLocalIso();
    const rows = buildNextRepayments([
      reminder({ id: "late", nextPaymentDate: addDays(today, 17) }),
      reminder({ id: "soon", nextPaymentDate: addDays(today, 9) }),
    ]);
    expect(rows.map((row) => row.reminder.id)).toEqual(["soon", "late"]);
  });
});
