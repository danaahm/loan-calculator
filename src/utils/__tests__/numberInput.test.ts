import * as Localization from "expo-localization";

import { t } from "../../i18n/translate";
import { groupCalcText } from "../basicCalc";
import { formatPercent } from "../format";
import {
  formatGroupedNumberInput,
  formatGroupedNumberValue,
  formatNumberForInput,
  formatPlainNumberInput,
  parseNumberInput,
  toPlainNumberText,
} from "../numberInput";
import { formatDecimal, localizeNumbers, resetNumberStyle } from "../numberStyle";

jest.mock("expo-localization", () => ({ getLocales: jest.fn() }));

const phone = (decimalSeparator: string | null, digitGroupingSeparator: string | null) => {
  (Localization.getLocales as jest.Mock).mockReturnValue([
    { decimalSeparator, digitGroupingSeparator },
  ]);
  resetNumberStyle();
};

/** What a field ends up holding when text is typed one key at a time. */
const type = (keys: string, format: (text: string) => string) =>
  [...keys].reduce((text, key) => format(text + key), "");

const money = (text: string) => formatGroupedNumberInput(text, 2);
const rate = (text: string) => formatPlainNumberInput(text);

describe("on a phone that writes 1,234.5", () => {
  beforeEach(() => phone(".", ","));

  it("groups money and reads it back", () => {
    expect(type("1234567.891", money)).toBe("1,234,567.89");
    expect(parseNumberInput("1,234,567.89")).toBe(1_234_567.89);
  });

  it("takes a rate typed with either mark", () => {
    expect(type("6.25", rate)).toBe("6.25");
    expect(type("6,25", rate)).toBe("6.25");
  });

  it("leaves catalogue numbers as they are", () => {
    expect(localizeNumbers("e.g. 10,000 or 6.25%")).toBe("e.g. 10,000 or 6.25%");
  });
});

describe("on a phone that writes 1.234,5", () => {
  beforeEach(() => phone(",", "."));

  it("reads a rate of 6,25 as 6.25, not 625", () => {
    const typed = type("6,25", rate);
    expect(typed).toBe("6,25");
    expect(parseNumberInput(typed)).toBe(6.25);
    // Some Android number pads only offer a dot.
    expect(parseNumberInput(type("6.25", rate))).toBe(6.25);
  });

  it("groups money and keeps its decimals", () => {
    const typed = type("1234567,89", money);
    expect(typed).toBe("1.234.567,89");
    expect(parseNumberInput(typed)).toBe(1_234_567.89);
    // A dot typed as the thousands mark does not make a small number.
    expect(parseNumberInput(type("300.000", money))).toBe(300_000);
  });

  it("keeps a trailing decimal mark while typing", () => {
    expect(money("1.234,")).toBe("1.234,");
    expect(rate("6,")).toBe("6,");
  });

  it("regroups as digits are deleted", () => {
    expect(money("1.23")).toBe("123");
    expect(money("12.34")).toBe("1.234");
  });

  it("writes values into fields the same way", () => {
    expect(formatGroupedNumberValue(650_000.5)).toBe("650.000,5");
    expect(formatNumberForInput(6.25)).toBe("6,25");
    expect(parseNumberInput(formatGroupedNumberValue(650_000.5))).toBe(650_000.5);
    // The calculator reads its display as code does, so it needs a dot.
    expect(toPlainNumberText(1_234.5)).toBe("1234.5");
  });

  it("shows numbers the same way everywhere else", () => {
    expect(formatPercent(6.25)).toBe("6,25%");
    expect(formatDecimal(1_234.56, 1)).toBe("1.234,6");
    expect(groupCalcText("1234.5 × 6.2%")).toBe("1.234,5 × 6,2%");
    expect(t("loanForm.lumpSumPlaceholder")).toBe("e.g. 10.000");
    expect(localizeNumbers("4.5 times since 2024, over 650,000.50")).toBe(
      "4,5 times since 2024, over 650.000,50"
    );
  });
});

describe("other regions", () => {
  it("groups with a space in France, whichever space the phone reports", () => {
    phone(",", "\u202F");
    expect(type("1234567,5", money)).toBe("1\u00A0234\u00A0567,5");
    expect(parseNumberInput("1\u00A0234\u00A0567,5")).toBe(1_234_567.5);
    expect(parseNumberInput("1 234,5")).toBe(1_234.5);
  });

  it("groups with an apostrophe in Switzerland", () => {
    phone(".", "’");
    expect(type("1234.5", money)).toBe("1’234.5");
    expect(parseNumberInput("1’234.5")).toBe(1_234.5);
  });

  it.each([
    [null, null],
    ["٫", "٬"],
    [".", "."],
  ])("falls back to 1,234.5 for %p and %p", (decimal, group) => {
    phone(decimal, group);
    expect(type("1234.5", money)).toBe("1,234.5");
  });
});
