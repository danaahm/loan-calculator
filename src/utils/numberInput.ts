import { getNumberStyle, styleNumberText } from "./numberStyle";

/**
 * Shared formatting for the app's numeric text inputs.
 *
 * Fields show and accept numbers the way the phone writes them, so a field's
 * text may read "1.234,5". Only `parseNumberInput` should turn it back into a
 * number: `Number()` would misread it.
 *
 * Derived values (e.g. original amount minus remaining balance) come out of
 * float arithmetic as 12.000000000000455, so anything written back into an
 * input goes through here first: round to at most MAX_INPUT_DECIMALS and drop
 * trailing zeros so short values stay short.
 */

export const MAX_INPUT_DECIMALS = 3;

/** Number -> digits with a "." whatever the phone uses, for code to read. */
export const toPlainNumberText = (
  value: number,
  decimals: number = MAX_INPUT_DECIMALS
): string => {
  if (!Number.isFinite(value)) {
    return "";
  }
  const fixed = value.toFixed(decimals);
  return fixed.includes(".") ? fixed.replace(/\.?0+$/, "") : fixed;
};

/** Number -> input text, at most `decimals` decimals, trailing zeros trimmed. */
export const formatNumberForInput = (
  value: number,
  decimals: number = MAX_INPUT_DECIMALS
): string => styleNumberText(toPlainNumberText(value, decimals), false);

/** Zero means "not filled in yet", so show an empty field rather than "0". */
export const formatNumberForInputOrBlank = (
  value: number,
  decimals: number = MAX_INPUT_DECIMALS
): string => (Number.isFinite(value) && value > 0 ? formatNumberForInput(value, decimals) : "");

/** A field's text with grouping removed and "." as the decimal mark. */
const toPlainText = (text: string): string => {
  const { decimal, group } = getNumberStyle();
  const ungrouped = text.split(group).join("").replace(/\s/g, "");
  return decimal === "," ? ungrouped.replace(/,/g, ".") : ungrouped;
};

/** The number in a field's text. Blank is 0 and unreadable text is NaN. */
export const parseNumberInput = (text: string): number => Number(toPlainText(text));

/** Keeps digits and the first ".", which may still be waiting for decimals. */
const sanitize = (plain: string, decimals: number): string => {
  const cleaned = plain.replace(/[^\d.]/g, "");
  if (!cleaned) {
    return "";
  }
  const [integerRaw, ...rest] = cleaned.split(".");
  const integer = integerRaw.replace(/^0+(?=\d)/, "") || "0";
  return rest.length > 0 && decimals > 0
    ? `${integer}.${rest.join("").slice(0, decimals)}`
    : integer;
};

/**
 * Sanitise typed text: strip non-numeric characters, group the integer part,
 * and keep at most `decimals` decimal digits. A trailing decimal mark is
 * preserved so the user can keep typing.
 */
export const formatGroupedNumberInput = (
  value: string,
  decimals: number = MAX_INPUT_DECIMALS
): string => styleNumberText(sanitize(toPlainText(value), decimals));

/** Number -> grouped input text (rounded and trimmed like the typed path). */
export const formatGroupedNumberValue = (
  value: number,
  decimals: number = MAX_INPUT_DECIMALS
): string => styleNumberText(sanitize(toPlainNumberText(value, decimals), decimals));

/** Number -> grouped input text, blank when the value is zero/unset. */
export const formatGroupedNumberValueOrBlank = (
  value: number,
  decimals: number = MAX_INPUT_DECIMALS
): string => (Number.isFinite(value) && value > 0 ? formatGroupedNumberValue(value, decimals) : "");

/**
 * Sanitise typed text without grouping (rates, percentages). With no grouping
 * to confuse it with, a comma and a dot both mean the decimal mark, whichever
 * of them the number pad offers.
 */
export const formatPlainNumberInput = (
  value: string,
  decimals: number = MAX_INPUT_DECIMALS
): string => styleNumberText(sanitize(value.replace(/,/g, "."), decimals), false);
