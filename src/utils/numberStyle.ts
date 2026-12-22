import * as Localization from "expo-localization";

/**
 * How numbers are written: 1,234.5 in some places, 1.234,5 in others.
 *
 * This follows the phone's region, not the app's language. The number pad
 * offers the region's decimal mark, so reading anything else would turn a
 * typed "6,25" into 625.
 */
export interface NumberStyle {
  decimal: "." | ",";
  group: string;
}

const GROUP_MARKS = [",", ".", "'", "’"];

const detectNumberStyle = (): NumberStyle => {
  let locale: Localization.Locale | undefined;
  try {
    locale = Localization.getLocales()[0];
  } catch {
    // No locale to go on: fall through to 1,234.5.
  }
  const decimal = locale?.decimalSeparator === "," ? "," : ".";
  const group = locale?.digitGroupingSeparator ?? "";
  if (/^\s$/.test(group)) {
    // Whichever space the region uses, one that never breaks across lines.
    return { decimal, group: "\u00A0" };
  }
  if (GROUP_MARKS.includes(group) && group !== decimal) {
    return { decimal, group };
  }
  return { decimal, group: decimal === "," ? "." : "," };
};

/**
 * Read once: text already in a field was written in this style, so changing it
 * underneath would misread what is there. A new region applies on next launch.
 */
let activeStyle: NumberStyle | null = null;

export const getNumberStyle = (): NumberStyle => {
  activeStyle ??= detectNumberStyle();
  return activeStyle;
};

/** For tests, which switch regions within one run. */
export const resetNumberStyle = (): void => {
  activeStyle = null;
};

/** Plain digits such as "1234.5", with or without grouping, as the phone writes them. */
export const styleNumberText = (raw: string, grouped = true): string => {
  const { decimal, group } = getNumberStyle();
  const [integer, decimals] = raw.split(".");
  const whole = grouped ? integer.replace(/\B(?=(\d{3})+(?!\d))/g, group) : integer;
  return decimals === undefined ? whole : `${whole}${decimal}${decimals}`;
};

export const formatDecimal = (value: number, digits: number): string =>
  styleNumberText((Number.isFinite(value) ? value : 0).toFixed(digits));

/**
 * Rewrites the numbers inside a sentence from the catalogues, which all write
 * them the English way ("10,000", "6.25"), so an example matches the phone.
 * Years and other undivided numbers are left alone.
 */
export const localizeNumbers = (text: string): string => {
  const { decimal, group } = getNumberStyle();
  if (decimal === "." && group === ",") {
    return text;
  }
  return text.replace(/\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+\.\d+/g, (number) =>
    styleNumberText(number.replace(/,/g, ""), number.includes(","))
  );
};
