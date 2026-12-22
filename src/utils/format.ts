import { t } from "../i18n/translate";
import { type RepaymentFrequency } from "../types/loan";
import { formatDecimal, getNumberStyle } from "./numberStyle";
import {
  formatCurrency as formatWithLibrary,
  getSupportedCurrencies,
} from "react-native-format-currency";

const FALLBACK_CURRENCIES = ["AUD", "USD", "CNY", "EUR", "GBP", "JPY"];

export interface CurrencyOption {
  code: string;
  symbol: string;
  label: string;
}

export const getCurrencySymbol = (currencyCode: string): string => {
  try {
    const [, , symbol] = formatWithLibrary({
      amount: 0,
      code: currencyCode,
    });
    return symbol || currencyCode;
  } catch {
    return currencyCode;
  }
};

export const getAvailableCurrencies = (): CurrencyOption[] => {
  try {
    return getSupportedCurrencies()
      .map((currency) => {
        const symbol = getCurrencySymbol(currency.code);
        return {
          code: currency.code,
          symbol,
          label: `${currency.code} (${symbol})`,
        };
      })
      .sort((a, b) => a.code.localeCompare(b.code));
  } catch {
    return FALLBACK_CURRENCIES.map((code) => {
      const symbol = getCurrencySymbol(code);
      return {
        code,
        symbol,
        label: `${code} (${symbol})`,
      };
    });
  }
};

const fractionDigits = new Map<string, number>();

/** How many decimals the currency prints: two for most, none for the yen. */
const getFractionDigits = (currencyCode: string): number => {
  let digits = fractionDigits.get(currencyCode);
  if (digits === undefined) {
    const [, sample] = formatWithLibrary({ amount: 1.5, code: currencyCode });
    digits = /\D(\d+)$/.exec(sample)?.[1].length ?? 0;
    fractionDigits.set(currencyCode, digits);
  }
  return digits;
};

/**
 * The library writes each currency one fixed way (euros always "1.234,50"),
 * whoever is reading. The symbol and where it goes are kept; the number is
 * rewritten the way the phone writes every other number, so an amount never
 * disagrees with the field it was typed into.
 */
const formatMoney = (value: number, currencyCode: string, cents: boolean): string => {
  const [formatted, numberPart] = formatWithLibrary({
    amount: value,
    code: currencyCode,
  });
  const { decimal, group } = getNumberStyle();
  const digits = getFractionDigits(currencyCode);
  // The sign may stand apart from the number, in front of the symbol.
  const unsigned = numberPart.replace(/^\D+/, "");
  const whole = (digits > 0 ? unsigned.slice(0, -(digits + 1)) : unsigned).replace(
    /(\d)\D(?=\d)/g,
    (_match, digit: string) => digit + group
  );
  const fraction = digits > 0 && cents ? decimal + unsigned.slice(-digits) : "";
  return (
    formatted
      .replace(unsigned, () => whole + fraction)
      // Keeps the symbol on the same line as its amount.
      .replace(/\s/g, "\u00A0")
  );
};

export const formatCurrency = (value: number, currencyCode: string): string => {
  const safeValue = Number.isFinite(value) ? value : 0;
  try {
    return formatMoney(safeValue, currencyCode, true);
  } catch {
    return `${currencyCode} ${formatDecimal(safeValue, 2)}`;
  }
};

/**
 * A rounded amount without its cents, for figures shown side by side where the
 * decimals would not fit.
 */
export const formatCurrencyWhole = (value: number, currencyCode: string): string => {
  // "|| 0" turns a rounded -0 into a plain 0.
  const rounded = Math.round(Number.isFinite(value) ? value : 0) || 0;
  try {
    return formatMoney(rounded, currencyCode, false);
  } catch {
    return `${currencyCode} ${formatDecimal(rounded, 0)}`;
  }
};

export const formatPercent = (value: number): string =>
  t("format.percent", { value: formatDecimal(value, 2) });

export const formatFrequencyLabel = (frequency: RepaymentFrequency): string => {
  return t(`frequency.${frequency}`);
};

/**
 * The same, for the middle of a line ("$200 monthly"). A text of its own rather
 * than the label in lower case, which would misspell German nouns.
 */
export const formatFrequencyInline = (frequency: RepaymentFrequency): string => {
  return t(`frequencyInline.${frequency}`);
};

export const formatYearsAndPeriods = (
  years: number,
  periods: number,
  periodsPerYear: number
): string => {
  if (periods <= 0 || periodsPerYear <= 0) {
    return t("duration.noTimeSaved");
  }

  const wholeYears = Math.floor(years);
  const remainingPeriods = Math.max(0, periods - wholeYears * periodsPerYear);
  const monthsPerPeriod = 12 / periodsPerYear;
  const remainingMonths = Math.max(
    0,
    Math.round(remainingPeriods * monthsPerPeriod)
  );

  if (wholeYears === 0) {
    return t("duration.months", { count: remainingMonths });
  }

  return t("duration.yearsAndMonths", {
    years: t("duration.years", { count: wholeYears }),
    months: t("duration.months", { count: remainingMonths }),
  });
};

export const formatMonthAnchorLabel = (
  anchor: "onDate" | "startOfMonth" | "endOfMonth"
): string => {
  return t(`monthAnchor.${anchor}`);
};

export interface LoanLengthParts {
  years: number;
  months: number;
}

export const composeLoanYears = (years: number, months: number): number => {
  return (Math.max(0, years) * 12 + Math.max(0, months)) / 12;
};

/**
 * Split decimal years into whole years and months. Rounding the *total* months
 * is deliberate: 30 + 7 / 12 is 30.583333333333332, so flooring the fractional
 * remainder would yield 6 months instead of 7.
 */
export const decomposeLoanYears = (value: number): LoanLengthParts => {
  if (!Number.isFinite(value) || value <= 0) {
    return { years: 0, months: 0 };
  }
  const totalMonths = Math.max(0, Math.round(value * 12));
  return { years: Math.floor(totalMonths / 12), months: totalMonths % 12 };
};

export const formatLoanLengthLabel = (loanLengthYears: number): string => {
  const { years, months } = decomposeLoanYears(loanLengthYears);

  if (years === 0 && months === 0) {
    return "";
  }
  if (years === 0) {
    return t("duration.months", { count: months });
  }
  if (months === 0) {
    return t("duration.years", { count: years });
  }
  return t("duration.yearsMonths", {
    years: t("duration.years", { count: years }),
    months: t("duration.months", { count: months }),
  });
};

export const formatDurationLabel = (loanLengthYears: number): string => {
  const label = formatLoanLengthLabel(loanLengthYears);
  return label
    ? t("duration.overLength", { length: label })
    : t("duration.overLoanTerm");
};
