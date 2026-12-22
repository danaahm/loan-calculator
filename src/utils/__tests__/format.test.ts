import * as Localization from "expo-localization";

import { formatCurrency, formatCurrencyWhole } from "../format";
import { resetNumberStyle } from "../numberStyle";

jest.mock("expo-localization", () => ({ getLocales: jest.fn(() => []) }));

const phone = (decimalSeparator: string, digitGroupingSeparator: string) => {
  (Localization.getLocales as jest.Mock).mockReturnValue([
    { decimalSeparator, digitGroupingSeparator },
  ]);
  resetNumberStyle();
};

/** Amounts use a space that never wraps; compare them as they read. */
const read = (text: string) => text.replace(/\u00A0/g, " ");

describe("money", () => {
  it.each([
    // Euros read in Ireland, Germany and France.
    [".", ",", "EUR", "€1,234,567.50", "€1,234,568"],
    [",", ".", "EUR", "€1.234.567,50", "€1.234.568"],
    [",", "\u202F", "EUR", "€1 234 567,50", "€1 234 568"],
    [",", ".", "AUD", "$ 1.234.567,50", "$ 1.234.568"],
    [".", ",", "BRL", "R$ 1,234,567.50", "R$ 1,234,568"],
    [".", ",", "SEK", "1,234,567.50 kr", "1,234,568 kr"],
    // The symbol's own full stop is not a decimal mark.
    [".", "’", "CHF", "fr. 1’234’567.50", "fr. 1’234’568"],
  ])("with %j and %j writes %s as %s", (decimal, group, code, full, whole) => {
    phone(decimal, group);
    expect(read(formatCurrency(1234567.5, code))).toBe(full);
    expect(read(formatCurrencyWhole(1234567.5, code))).toBe(whole);
  });

  it("keeps the currency's own number of decimals", () => {
    phone(",", ".");
    expect(read(formatCurrency(1234567, "JPY"))).toBe("¥ 1.234.567");
    expect(read(formatCurrencyWhole(1234567, "JPY"))).toBe("¥ 1.234.567");
    expect(read(formatCurrency(1234.5, "KWD"))).toContain("1.234,500");
    expect(read(formatCurrencyWhole(1234.5, "KWD"))).toMatch(/1\.235$/);
  });

  it("keeps the sign, and drops it from nothing", () => {
    phone(",", ".");
    expect(read(formatCurrency(-1234.5, "AUD"))).toBe("-$ 1.234,50");
    expect(read(formatCurrencyWhole(-1234.5, "AUD"))).toBe("-$ 1.234");
    expect(read(formatCurrencyWhole(-0.3, "AUD"))).toBe("$ 0");
    expect(read(formatCurrency(Number.NaN, "AUD"))).toBe("$ 0,00");
  });
});
