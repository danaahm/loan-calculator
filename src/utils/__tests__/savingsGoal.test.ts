import { calculateSavingsGoal, type SavingsGoalTerms } from "../savingsGoal";

const goal = (overrides: Partial<SavingsGoalTerms> = {}) =>
  calculateSavingsGoal({
    target: 50_000,
    saved: 0,
    contribution: 1_000,
    frequency: "monthly",
    ratePercent: 0,
    ...overrides,
  });

describe("calculateSavingsGoal", () => {
  it("is plain division without interest", () => {
    expect(goal()).toEqual({ months: 50, contributed: 50_000, interest: 0 });
    expect(goal({ saved: 12_000 })).toEqual({
      months: 38,
      contributed: 38_000,
      interest: 0,
    });
  });

  it("matches the annuity formula with interest", () => {
    // n = ln(1 + 50000 * 0.005 / 1000) / ln(1.005) = 44.7, so the 45th deposit.
    const result = goal({ ratePercent: 6 });
    expect(result).toMatchObject({ months: 45, contributed: 45_000 });
    const balance = 1_000 * ((1.005 ** 45 - 1) / 0.005);
    expect((result as { interest: number }).interest).toBeCloseTo(balance - 45_000, 4);
  });

  it("rounds other frequencies up to whole months", () => {
    // 50 weekly deposits is 11.5 months.
    expect(goal({ frequency: "weekly" })).toMatchObject({ months: 12 });
    expect(goal({ frequency: "yearly", contribution: 25_000 })).toMatchObject({
      months: 24,
    });
  });

  it("knows when the target is already met, or never will be", () => {
    expect(goal({ saved: 50_000 })).toMatchObject({ months: 0, interest: 0 });
    expect(goal({ contribution: 0 })).toBe("never");
    expect(goal({ contribution: 1 })).toBe("never");
    expect(goal({ target: 0 })).toBeNull();
  });

  it("grows on interest alone when nothing is added", () => {
    // Doubling at 6% a year, monthly: ln 2 / ln 1.005 = 138.98 months.
    expect(goal({ saved: 25_000, contribution: 0, ratePercent: 6 })).toMatchObject({
      months: 139,
    });
  });
});
