import { Ionicons } from "@expo/vector-icons";
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { useTranslation } from "../i18n/LocaleProvider";
import { useTheme } from "../theme/ThemeProvider";
import { groupCalcText, type CalcKey } from "../utils/basicCalc";
import { getNumberStyle } from "../utils/numberStyle";

const KEYPAD: { key: CalcKey; label: string }[][] = [
  [
    { key: "C", label: "C" },
    { key: "⌫", label: "⌫" },
    { key: "%", label: "%" },
    { key: "÷", label: "÷" },
  ],
  [
    { key: "7", label: "7" },
    { key: "8", label: "8" },
    { key: "9", label: "9" },
    { key: "×", label: "×" },
  ],
  [
    { key: "4", label: "4" },
    { key: "5", label: "5" },
    { key: "6", label: "6" },
    { key: "-", label: "−" },
  ],
  [
    { key: "1", label: "1" },
    { key: "2", label: "2" },
    { key: "3", label: "3" },
    { key: "+", label: "+" },
  ],
  [
    { key: "±", label: "±" },
    { key: "0", label: "0" },
    { key: ".", label: "." },
    { key: "=", label: "=" },
  ],
];

type KeyKind = "number" | "op" | "fn" | "equals";

const keyKind = (key: CalcKey): KeyKind => {
  if (key === "=") {
    return "equals";
  }
  if (key === "+" || key === "-" || key === "×" || key === "÷") {
    return "op";
  }
  if (key === "C" || key === "⌫" || key === "%" || key === "±") {
    return "fn";
  }
  return "number";
};

/** Grouped for reading, with a true minus sign for the operator. */
export const showCalcText = (text: string): string =>
  groupCalcText(text).replace(/ -(?= |$)/g, " −");

interface CalcKeypadProps {
  onKey: (key: CalcKey) => void;
  /** The rows share this height, so it has to be given one. */
  style?: StyleProp<ViewStyle>;
}

export const CalcKeypad = ({ onKey, style }: CalcKeypadProps) => {
  const { colors } = useTheme();
  const t = useTranslation();

  const keyColors = (kind: KeyKind) => {
    switch (kind) {
      case "equals":
        return { backgroundColor: colors.keyEqualsBg, color: colors.keyEqualsText };
      case "op":
        return { backgroundColor: colors.keyOpBg, color: colors.keyOpText };
      case "fn":
        return { backgroundColor: colors.keyFnBg, color: colors.keyFnText };
      default:
        return { backgroundColor: colors.keyNumberBg, color: colors.keyNumberText };
    }
  };

  return (
    <View style={[styles.keypad, style]}>
      {KEYPAD.map((row) => (
        <View key={row.map((item) => item.key).join("-")} style={styles.keyRow}>
          {row.map((item) => {
            const palette = keyColors(keyKind(item.key));
            const label = item.key === "." ? getNumberStyle().decimal : item.label;
            return (
              <Pressable
                key={item.key}
                onPress={() => onKey(item.key)}
                style={({ pressed }) => [
                  styles.key,
                  { backgroundColor: palette.backgroundColor, opacity: pressed ? 0.72 : 1 },
                ]}
                accessibilityRole="button"
                accessibilityLabel={item.key === "⌫" ? t("basicCalc.backspace") : label}
              >
                {item.key === "⌫" ? (
                  <Ionicons name="backspace-outline" size={26} color={palette.color} />
                ) : (
                  <Text style={[styles.keyLabel, { color: palette.color }]}>{label}</Text>
                )}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  keypad: {
    gap: 8,
  },
  keyRow: {
    flex: 1,
    flexDirection: "row",
    gap: 8,
  },
  key: {
    flex: 1,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  keyLabel: {
    fontSize: 26,
    fontWeight: "500",
  },
});
