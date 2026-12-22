import {
  calculateIncomeBorrowing,
  roundDownEstimate,
  sharePercent,
  usesGrossIncome,
  type IncomeBorrowingInput,
  type LendingRule,
} from "../incomeBorrowing";

const plain: LendingRule = {
  code: "TEST",
  currencyCode: "AUD",
  addedPoints: 3,
  card: { percent: 3.8, of: "limit" },
};

const estimate = (
  overrides: Partial<IncomeBorrowingInput> = {},
  rule: Partial<LendingRule> = {}
) =>
  calculateIncomeBorrowing({
    rule: { ...plain, ...rule },
    takeHome: 8_000,
    grossYearly: 0,
    livingCosts: 3_500,
    loanRepayments: 500,
    loansOwing: 0,
    cards: 10_000,
    ratePercent: 6,
    years: 30,
    addedPoints: 3,
    cardPercent: 3.8,
    ...overrides,
  });

/** What 1 a month carries over 30 years, from the standard annuity formula. */
const factor = (ratePercent: number) => {
  const rate = ratePercent / 1200;
  return (1 - (1 + rate) ** -360) / rate;
};

describe("calculateIncomeBorrowing", () => {
  it("lends against what is left each month, at the test rate", () => {
    const result = estimate();
    expect(result?.cardRepayment).toBeCloseTo(380);
    expect(result?.leftOver).toBeCloseTo(3_620);
    expect(result?.testRate).toBe(9);
    expect(result?.limits[0].amount).toBeCloseTo(3_620 * factor(9), 0);
    expect(result?.amount).toBe(449_000);
    // The repayment is at the loan's own 6%, not at the test rate.
    expect(result?.repayment).toBeCloseTo(449_000 / factor(6), 1);
  });

  it("counts every debt against a share of income, but not against housing alone", () => {
    const shares: Partial<LendingRule> = {
      debtShare: { percent: 44, of: "gross" },
      housingShare: { percent: 39, of: "gross" },
    };
    const income = { takeHome: 0, grossYearly: 120_000, addedPoints: 0, cards: 0 };
    const debtFree = estimate({ ...income, loanRepayments: 0 }, shares);
    expect(debtFree?.limits.map((limit) => limit.kind)).toEqual(["housingShare", "debtShare"]);
    expect(debtFree?.limits[0].amount).toBeCloseTo(3_900 * factor(6), 0);

    const indebted = estimate({ ...income, loanRepayments: 2_000 }, shares);
    expect(indebted?.limits[0].kind).toBe("debtShare");
    expect(indebted?.limits[0].amount).toBeCloseTo(2_400 * factor(6), 0);
  });

  it("measures a share against take-home pay where the country does", () => {
    const result = estimate(
      { livingCosts: 0, loanRepayments: 0, cards: 0, grossYearly: 500_000 },
      { debtShare: { percent: 40, of: "net" } }
    );
    expect(result?.limits[0].kind).toBe("debtShare");
    expect(result?.limits[0].amount).toBeCloseTo(3_200 * factor(9), 0);
  });

  it("caps what is owed at a multiple of income", () => {
    const income = {
      takeHome: 50_000,
      grossYearly: 100_000,
      cards: 10_000,
      loansOwing: 40_000,
    };
    const loanOnly = estimate(income, {
      incomeMultiple: { times: 4.5, of: "gross", counts: "newLoan" },
    });
    expect(loanOnly?.amount).toBe(450_000);
    const allDebt = estimate(income, {
      incomeMultiple: { times: 5, of: "gross", counts: "allDebt" },
    });
    expect(allDebt?.amount).toBe(450_000);
    expect(allDebt?.limits[0].kind).toBe("incomeMultiple");
  });

  it("never tests below the country's lowest rate, or past its longest term", () => {
    const result = estimate({ ratePercent: 2 }, { lowestTestRate: 7, maxYears: 25 });
    expect(result?.testRate).toBe(7);
    expect(result?.years).toBe(25);
    expect(estimate({ years: 20 }, { maxYears: 25 })?.years).toBe(20);
  });

  it("stops adding points at a ceiling, and never tests below the loan's own rate", () => {
    const capped = { addedPointsCeiling: 6 };
    expect(estimate({ ratePercent: 3, addedPoints: 2 }, capped)?.testRate).toBe(5);
    expect(estimate({ ratePercent: 5, addedPoints: 2 }, capped)?.testRate).toBe(6);
    expect(estimate({ ratePercent: 7, addedPoints: 2 }, capped)?.testRate).toBe(7);
  });

  it("uses the share for the income's own band", () => {
    const share = { percent: 75, of: "net" as const, bands: [{ below: 5_000, percent: 40 }] };
    expect(sharePercent(share, 4_999)).toBe(40);
    expect(sharePercent(share, 5_000)).toBe(75);
  });

  it("takes debts off the income first where the country does", () => {
    const result = estimate(
      { livingCosts: 0, loanRepayments: 1_000, cards: 0, addedPoints: 0 },
      { housingShare: { percent: 50, of: "net", after: "debts" } }
    );
    expect(result?.limits[0].kind).toBe("housingShare");
    expect(result?.limits[0].amount).toBeCloseTo(3_500 * factor(6), 0);
  });

  it("offers nothing, not a negative loan, when costs use up the income", () => {
    const result = estimate({ livingCosts: 9_000 });
    expect(result?.amount).toBe(0);
    expect(result?.repayment).toBe(0);
    expect(result?.leftOver).toBeLessThan(0);
  });

  it("has no answer without an income or a term", () => {
    expect(estimate({ takeHome: 0 })).toBeNull();
    expect(estimate({ years: 0 })).toBeNull();
    // Income before tax alone is no use to a country with no limit on it.
    expect(estimate({ takeHome: 0, grossYearly: 90_000 })).toBeNull();
  });

  it("falls as debts, cards, costs or the rate rise", () => {
    const amount = (overrides: Partial<IncomeBorrowingInput>) =>
      estimate(overrides)?.amount ?? 0;
    const start = amount({});
    expect(amount({ loanRepayments: 800 })).toBeLessThan(start);
    expect(amount({ cards: 20_000 })).toBeLessThan(start);
    expect(amount({ livingCosts: 4_000 })).toBeLessThan(start);
    expect(amount({ ratePercent: 7 })).toBeLessThan(start);
    expect(amount({ takeHome: 9_000 })).toBeGreaterThan(start);
  });
});

describe("roundDownEstimate", () => {
  it.each([
    [449_912.4, 449_000],
    [450_000, 450_000],
    [1_239_999, 1_230_000],
    [87_654, 87_600],
    [950, 950],
    [0, 0],
    [-20, 0],
  ])("%p becomes %p", (amount, expected) => {
    expect(roundDownEstimate(amount)).toBe(expected);
  });
});

describe("usesGrossIncome", () => {
  it("asks for income before tax only when a limit needs it", () => {
    expect(usesGrossIncome(plain)).toBe(false);
    expect(usesGrossIncome({ ...plain, debtShare: { percent: 40, of: "net" } })).toBe(false);
    expect(
      usesGrossIncome({
        ...plain,
        incomeMultiple: { times: 6, of: "gross", counts: "allDebt" },
      })
    ).toBe(true);
  });
});
