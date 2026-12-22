import { t } from "../i18n/translate";
import { type RepaymentFrequency } from "../types/loan";
import { formatDecimal } from "./numberStyle";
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

export const formatCurrency = (value: number, currencyCode: string): string => {
  const safeValue = Number.isFinite(value) ? value : 0;
  try {
    const [formatted] = formatWithLibrary({
      amount: safeValue,
      code: currencyCode,
    });
    return formatted;
  } catch {
    return `${currencyCode} ${safeValue.toFixed(2)}`;
  }
};

/**
 * A rounded amount without its cents, for figures shown side by side where the
 * decimals would not fit. The currency's own grouping and symbol are kept: the
 * fraction is cut from the library's output, not rebuilt here.
 */
export const formatCurrencyWhole = (value: number, currencyCode: string): string => {
  const rounded = Math.round(Number.isFinite(value) ? value : 0);
  if (rounded < 0) {
    // The library writes the sign apart from the number, which hides the cents.
    return `-${formatCurrencyWhole(-rounded, currencyCode)}`;
  }
  try {
    const [formatted, numberPart] = formatWithLibrary({
      amount: rounded,
      code: currencyCode,
    });
    // How many decimals this currency prints, read off a sample. A currency
    // with none (the yen) has no separator left to match.
    const [, sample] = formatWithLibrary({ amount: 1.5, code: currencyCode });
    const fraction = /\D(\d+)$/.exec(sample);
    if (!fraction) {
      return formatted;
    }
    const whole = numberPart.slice(0, -(fraction[1].length + 1));
    return formatted.replace(numberPart, whole);
  } catch {
    return `${currencyCode} ${rounded}`;
  }
};

export const formatPercent = (value: number): string =>
  t("format.percent", { value: formatDecimal(value, 2) });

export const formatFrequencyLabel = (frequency: RepaymentFrequency): string => {
  return t(`frequency.${frequency}`);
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
