import en from "../../i18n/locales/en.json";
import { formatCurrencyWhole, getAvailableCurrencies } from "../format";
import { calculateIncomeBorrowing, type IncomeBorrowingInput } from "../incomeBorrowing";
import { LENDING_RULES, lendingRuleFor, startingCountry } from "../lendingRules";

const estimate = (code: string, overrides: Partial<IncomeBorrowingInput> = {}) => {
  const rule = lendingRuleFor(code);
  return calculateIncomeBorrowing({
    rule,
    takeHome: 0,
    grossYearly: 0,
    livingCosts: 0,
    loanRepayments: 0,
    loansOwing: 0,
    cards: 0,
    ratePercent: 5,
    years: 30,
    addedPoints: rule.addedPoints,
    cardPercent: rule.card.percent,
    ...overrides,
  });
};

const limitOf = (result: ReturnType<typeof estimate>, kind: string) =>
  result?.limits.find((limit) => limit.kind === kind)?.amount ?? NaN;

describe("LENDING_RULES", () => {
  const currencies = new Set(getAvailableCurrencies().map((item) => item.code));

  it("lists each country once", () => {
    const codes = LENDING_RULES.map((rule) => rule.code);
    expect(new Set(codes).size).toBe(codes.length);
    expect(codes.length).toBeGreaterThan(30);
  });

  it.each(LENDING_RULES.map((rule) => [rule.code, rule] as const))(
    "%s is complete and plausible",
    (code, rule) => {
      expect(en.country).toHaveProperty(code);
      expect(en.lendingNote).toHaveProperty(code);
      if (code !== "OTHER") {
        expect(rule.source).toBeTruthy();
        expect(currencies.has(rule.currencyCode ?? "")).toBe(true);
      }

      const shares = [rule.debtShare, rule.housingShare].filter((share) => !!share);
      expect(shares.length > 0 || !!rule.incomeMultiple).toBe(true);
      for (const share of shares) {
        const percents = [share.percent, ...(share.bands ?? []).map((band) => band.percent)];
        percents.forEach((percent) => {
          expect(percent).toBeGreaterThanOrEqual(25);
          expect(percent).toBeLessThanOrEqual(75);
        });
        const edges = (share.bands ?? []).map((band) => band.below);
        expect(edges).toEqual([...edges].sort((left, right) => left - right));
      }
      expect(rule.addedPoints).toBeLessThanOrEqual(3);
      expect(rule.card.percent).toBeGreaterThan(0);
      expect(rule.card.percent).toBeLessThanOrEqual(10);
    }
  );
});

describe("formatCurrencyWhole", () => {
  it("drops the cents from a negative amount too", () => {
    expect(formatCurrencyWhole(-3_500, "AUD")).toBe(`-${formatCurrencyWhole(3_500, "AUD")}`);
    expect(formatCurrencyWhole(-3_500, "AUD")).not.toContain(".00");
  });
});

describe("published examples", () => {
  it("matches the Slovak central bank's worked example", () => {
    // nbs.sk: 2,400 net, a minimum living amount of 770.78, 3.7% over 30 years.
    const result = estimate("SK", { takeHome: 2_400, livingCosts: 770.78, ratePercent: 3.7 });
    expect(result?.testRate).toBeCloseTo(5.7);
    expect(result?.limits[0].kind).toBe("debtShare");
    expect(limitOf(result, "debtShare")).toBeCloseTo(168_423.72, 0);
  });

  it("applies Norway's five times income, less what is owed", () => {
    const result = estimate("NO", { grossYearly: 800_000, loansOwing: 300_000 });
    expect(limitOf(result, "incomeMultiple")).toBe(3_700_000);
  });

  it("gives Irish first-time buyers four times income and others three and a half", () => {
    expect(estimate("IE_FIRST", { grossYearly: 80_000 })?.amount).toBe(320_000);
    expect(estimate("IE", { grossYearly: 80_000 })?.amount).toBe(280_000);
  });

  it("tests at each country's own rate", () => {
    const rateIn = (code: string, ratePercent: number) =>
      estimate(code, { takeHome: 5_000, grossYearly: 90_000, ratePercent })?.testRate;
    expect(rateIn("AU", 6)).toBe(9);
    expect(rateIn("CA", 3)).toBe(5.25);
    expect(rateIn("CA", 4.5)).toBe(6.5);
    expect(rateIn("SG", 2.5)).toBe(4);
    expect(rateIn("NZ", 5)).toBe(7.1);
    expect(rateIn("NO", 5)).toBe(8);
    expect(rateIn("US", 6)).toBe(6);
  });

  it("changes the share with income in Hungary, Japan and Saudi Arabia", () => {
    const ratio = (code: string, low: object, high: object) =>
      limitOf(estimate(code, high), "debtShare") / limitOf(estimate(code, low), "debtShare");
    expect(ratio("HU", { takeHome: 400_000 }, { takeHome: 800_000 })).toBeCloseTo(2 * (60 / 50));
    expect(
      ratio("JP", { grossYearly: 3_000_000 }, { grossYearly: 6_000_000 })
    ).toBeCloseTo(2 * (35 / 30));
    expect(ratio("SA", { grossYearly: 120_000 }, { grossYearly: 240_000 })).toBeCloseTo(
      2 * (65 / 55)
    );
  });
});

describe("startingCountry", () => {
  it.each([
    ["AU", "AUD", "AU"],
    ["FR", "EUR", "FR"],
    // A phone left on US settings, used in Australia.
    ["US", "AUD", "AU"],
    [null, "NZD", "NZ"],
    // The euro alone does not say which country.
    [null, "EUR", "OTHER"],
    ["NL", "EUR", "OTHER"],
    ["AR", "ARS", "OTHER"],
  ])("region %p with %p opens on %p", (region, currency, expected) => {
    expect(startingCountry(region, currency)).toBe(expected);
  });
});
