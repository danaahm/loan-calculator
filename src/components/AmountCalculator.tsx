import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTranslation } from "../i18n/LocaleProvider";
import { useTheme } from "../theme/ThemeProvider";
import {
  amountFromCalc,
  applyCalcKey,
  chainText,
  createInitialCalcState,
  recallCalcValue,
  type CalcState,
} from "../utils/basicCalc";
import { formatCurrency } from "../utils/format";
import { formatNumberForInput } from "../utils/numberInput";
import { BottomSheet } from "./BottomSheet";
import { CalcKeypad, showCalcText } from "./CalcKeypad";

interface AmountCalculatorProps {
  visible: boolean;
  /** What the field holds, to start the sum from. */
  amount: number;
  currencyCode: string;
  onClose: () => void;
  onUse: (amount: number) => void;
}

const startFrom = (amount: number): CalcState =>
  amount > 0
    ? recallCalcValue(createInitialCalcState(), formatNumberForInput(amount, 2))
    : createInitialCalcState();

/**
 * A sum worked out on the way to an amount, such as a price less a deposit.
 * The phone's number pad has no operators, so the field needs its own keys.
 */
export const AmountCalculator = ({
  visible,
  amount,
  currencyCode,
  onClose,
  onUse,
}: AmountCalculatorProps) => {
  const { colors } = useTheme();
  const t = useTranslation();
  const insets = useSafeAreaInsets();
  const [calc, setCalc] = useState<CalcState>(() => startFrom(amount));

  useEffect(() => {
    if (visible) {
      setCalc(startFrom(amount));
    }
    // Only opening starts a sum afresh; the amount cannot change underneath.
  }, [visible]);

  const result = amountFromCalc(calc);
  const chain = showCalcText(chainText(calc) || calc.lastExpression);

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      style={[
        styles.sheet,
        { backgroundColor: colors.card, paddingBottom: insets.bottom + 16 },
      ]}
    >
      <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
        {t("amountCalc.title")}
      </Text>
      <Text style={[styles.hint, { color: colors.textMuted }]}>{t("amountCalc.hint")}</Text>
      <View
        style={[
          styles.display,
          { backgroundColor: colors.inputBg, borderColor: colors.border },
        ]}
      >
        <Text
          style={[styles.chain, { color: colors.textMuted }]}
          numberOfLines={1}
          ellipsizeMode="head"
        >
          {chain}
        </Text>
        <Text
          style={[styles.value, { color: calc.error ? colors.errorText : colors.text }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.5}
        >
          {showCalcText(calc.display)}
        </Text>
      </View>
      <CalcKeypad
        style={styles.keypad}
        onKey={(key) => setCalc((current) => applyCalcKey(current, key))}
      />
      <Pressable
        style={({ pressed }) => [
          styles.use,
          { backgroundColor: colors.primary, opacity: result === null ? 0.45 : pressed ? 0.8 : 1 },
        ]}
        disabled={result === null}
        onPress={() => {
          if (result !== null) {
            onUse(result);
          }
        }}
        accessibilityRole="button"
        accessibilityState={{ disabled: result === null }}
      >
        <Text style={[styles.useText, { color: colors.textInverse }]} numberOfLines={1}>
          {result === null
            ? t("amountCalc.useNothing")
            : t("amountCalc.use", { amount: formatCurrency(result, currencyCode) })}
        </Text>
      </Pressable>
    </BottomSheet>
  );
};

const styles = StyleSheet.create({
  sheet: {
    paddingHorizontal: 16,
    paddingTop: 18,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
  },
  title: {
    fontSize: 18,
    fontWeight: "800",
  },
  hint: {
    marginTop: 2,
    fontSize: 14,
    lineHeight: 19,
  },
  display: {
    marginVertical: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
  },
  chain: {
    minHeight: 20,
    fontSize: 15,
    fontWeight: "600",
    textAlign: "right",
  },
  value: {
    fontSize: 34,
    fontWeight: "400",
    textAlign: "right",
  },
  keypad: {
    height: 288,
  },
  use: {
    alignItems: "center",
    marginTop: 14,
    paddingVertical: 14,
    borderRadius: 12,
  },
  useText: {
    fontSize: 16,
    fontWeight: "700",
  },
});
