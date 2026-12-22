import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useTranslation } from "../i18n/LocaleProvider";
import { useTheme } from "../theme/ThemeProvider";
import { loanTypeTints } from "../theme/tokens";
import { LOAN_CATEGORIES, type LoanCategory } from "../types/loan";

const ICONS: Record<LoanCategory, keyof typeof Ionicons.glyphMap> = {
  home: "home",
  investment: "business",
  car: "car-sport",
  solar: "sunny",
  personal: "person",
  other: "pricetag",
};

interface LoanTypeIconProps {
  /** Left out for a loan whose type was never picked: a plain grey document. */
  category?: LoanCategory;
  size?: number;
}

/** Decorative: the loan's name is always beside it, so it is not read out. */
export const LoanTypeIcon = ({ category, size = 38 }: LoanTypeIconProps) => {
  const { colors, isDark } = useTheme();
  const tint = category ? loanTypeTints[isDark ? "dark" : "light"][category] : undefined;
  return (
    <View
      style={[
        styles.icon,
        {
          width: size,
          height: size,
          borderRadius: size * 0.3,
          backgroundColor: tint?.background ?? colors.segmentTrack,
        },
      ]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Ionicons
        name={(category && ICONS[category]) ?? "document-text"}
        size={size * 0.5}
        color={tint?.icon ?? colors.textMuted}
      />
    </View>
  );
};

interface LoanTypePickerProps {
  value: LoanCategory | undefined;
  /** `undefined` when the selected type is tapped again to clear it. */
  onChange: (value: LoanCategory | undefined) => void;
}

export const LoanTypePicker = ({ value, onChange }: LoanTypePickerProps) => {
  const { colors } = useTheme();
  const t = useTranslation();
  return (
    <View style={styles.picker}>
      <Text style={[styles.pickerLabel, { color: colors.textSecondary }]}>
        {t("loanType.label")}
      </Text>
      <View style={styles.choices}>
        {LOAN_CATEGORIES.map((category) => {
          const selected = category === value;
          return (
            <Pressable
              key={category}
              style={[
                styles.choice,
                {
                  borderColor: selected ? colors.primary : colors.borderStrong,
                  backgroundColor: selected ? colors.primarySoft : colors.card,
                },
              ]}
              onPress={() => onChange(selected ? undefined : category)}
              accessibilityRole="button"
              accessibilityState={{ selected }}
            >
              <LoanTypeIcon category={category} size={30} />
              <Text
                style={[
                  styles.choiceText,
                  { color: selected ? colors.accentTextDeep : colors.textSecondary },
                ]}
                numberOfLines={1}
              >
                {t(`loanType.${category}.label`)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  icon: {
    alignItems: "center",
    justifyContent: "center",
  },
  picker: {
    marginBottom: 14,
  },
  pickerLabel: {
    marginBottom: 6,
    fontSize: 14,
    fontWeight: "600",
  },
  choices: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  choice: {
    // Three to a row at any width.
    flexBasis: "30%",
    flexGrow: 1,
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 4,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
  },
  choiceText: {
    fontSize: 13,
    fontWeight: "700",
  },
});
