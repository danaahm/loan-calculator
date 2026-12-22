import { useMemo, type ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTranslation } from "../i18n/LocaleProvider";
import { useTheme } from "../theme/ThemeProvider";
import { type ThemeColors } from "../theme/tokens";
import { type SavedLoanProfile } from "../types/loan";
import {
  formatGroupedNumberInput,
  formatPlainNumberInput,
  parseNumberInput,
} from "../utils/numberInput";
import { ScreenHeader } from "./ScreenHeader";

const useStyles = () => {
  const { colors } = useTheme();
  return useMemo(() => createStyles(colors), [colors]);
};

/** The number in a field's text; an empty or unfinished one counts as zero. */
export const fieldNumber = (text: string): number => {
  const value = parseNumberInput(text);
  return Number.isFinite(value) ? Math.max(0, value) : 0;
};

interface ToolPageProps {
  title: string;
  onBack: () => void;
  children: ReactNode;
}

/** The frame every tool shares: header, scrolling page and the disclaimer. */
export const ToolPage = ({ title, onBack, children }: ToolPageProps) => {
  const styles = useStyles();
  const t = useTranslation();
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView
      style={styles.page}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeader title={title} onBack={onBack} />
        {children}
        <Text style={styles.disclaimer}>{t("tools.disclaimer")}</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

export const ToolCard = ({ children }: { children: ReactNode }) => {
  const styles = useStyles();
  return <View style={styles.card}>{children}</View>;
};

interface ToolResultProps {
  label: string;
  value: string;
  detail?: string;
}

/** The answer, on the same gradient as the Loan tab's live repayment. */
export const ToolResult = ({ label, value, detail }: ToolResultProps) => {
  const styles = useStyles();
  return (
    <View style={styles.result} accessible accessibilityLiveRegion="polite">
      <Text style={styles.resultLabel}>{label}</Text>
      <Text
        style={styles.resultValue}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.6}
      >
        {value}
      </Text>
      {detail ? <Text style={styles.resultDetail}>{detail}</Text> : null}
    </View>
  );
};

interface ToolFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** Money is grouped in thousands as it is typed; rates and years are not. */
  money?: boolean;
  /** Words, such as a name, instead of a number. */
  text?: boolean;
  /** Outlined in red: what stopped the form being saved. */
  invalid?: boolean;
  prefix?: string;
  suffix?: string;
  /** What a blank field counts as, where that is worth showing. */
  placeholder?: string;
}

export const ToolField = ({
  label,
  value,
  onChange,
  money = false,
  text = false,
  invalid = false,
  prefix,
  suffix,
  placeholder,
}: ToolFieldProps) => {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel} numberOfLines={1}>
        {label}
      </Text>
      <View style={[styles.inputWrap, invalid && styles.inputInvalid]}>
        {prefix ? <Text style={styles.affix}>{prefix}</Text> : null}
        <TextInput
          style={styles.input}
          value={value}
          onChangeText={(typed) => {
            if (text) {
              onChange(typed);
            } else {
              onChange(money ? formatGroupedNumberInput(typed, 2) : formatPlainNumberInput(typed));
            }
          }}
          keyboardType={text ? "default" : "decimal-pad"}
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
          accessibilityLabel={label}
          // Not on Android: React Native selects again at the next layout there,
          // so the second digit typed would replace the first.
          selectTextOnFocus={!text && Platform.OS === "ios"}
        />
        {suffix ? <Text style={styles.affix}>{suffix}</Text> : null}
      </View>
    </View>
  );
};

export const ToolFieldRow = ({ children }: { children: ReactNode }) => {
  const styles = useStyles();
  return <View style={styles.fieldRow}>{children}</View>;
};

interface ToolComparisonProps {
  /** Headings of the two value columns. */
  columns: [string, string];
  rows: { label: string; values: [string, string] }[];
}

/** Two versions of a loan side by side. */
export const ToolComparison = ({ columns, rows }: ToolComparisonProps) => {
  const styles = useStyles();
  return (
    <View style={styles.card}>
      <View style={styles.comparisonRow}>
        <View style={styles.comparisonLabel} />
        {columns.map((column) => (
          <Text key={column} style={styles.comparisonHead}>
            {column}
          </Text>
        ))}
      </View>
      {rows.map((row) => (
        <View key={row.label} style={[styles.comparisonRow, styles.comparisonDivider]}>
          <Text style={[styles.comparisonLabel, styles.comparisonLabelText]}>{row.label}</Text>
          {row.values.map((value, index) => (
            <Text
              key={index}
              style={[styles.comparisonValue, index === 1 && styles.comparisonValueNew]}
            >
              {value}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
};

interface LoanChipsProps {
  profiles: SavedLoanProfile[];
  /** `null` is the "Other loan" chip: figures typed in by hand. */
  selectedId: string | null;
  onSelect: (profile: SavedLoanProfile | null) => void;
}

/** Starts a tool from a saved loan. Hidden until there is one to start from. */
export const LoanChips = ({ profiles, selectedId, onSelect }: LoanChipsProps) => {
  const styles = useStyles();
  const t = useTranslation();
  if (profiles.length === 0) {
    return null;
  }
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.chips}
      contentContainerStyle={styles.chipsContent}
      keyboardShouldPersistTaps="handled"
    >
      {[...profiles, null].map((profile) => {
        const selected = (profile?.id ?? null) === selectedId;
        return (
          <Pressable
            key={profile?.id ?? "other"}
            onPress={() => onSelect(profile)}
            style={[styles.chip, selected && styles.chipSelected]}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
          >
            <Text
              style={[styles.chipText, selected && styles.chipTextSelected]}
              numberOfLines={1}
            >
              {profile?.name ?? t("tools.otherLoan")}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
};

export const ToolNote = ({ text, warning = false }: { text: string; warning?: boolean }) => {
  const styles = useStyles();
  return (
    <View style={[styles.note, warning && styles.noteWarning]}>
      <Text style={[styles.noteText, warning && styles.noteTextWarning]}>{text}</Text>
    </View>
  );
};

export const ToolButton = ({ label, onPress }: { label: string; onPress: () => void }) => {
  const styles = useStyles();
  return (
    <Pressable
      style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
      onPress={onPress}
      accessibilityRole="button"
    >
      <Text style={styles.buttonText}>{label}</Text>
    </Pressable>
  );
};

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    page: {
      flex: 1,
      backgroundColor: colors.page,
    },
    content: {
      padding: 16,
      paddingTop: 8,
      gap: 12,
    },
    disclaimer: {
      paddingHorizontal: 4,
      fontSize: 12,
      lineHeight: 17,
      color: colors.textMuted,
    },
    card: {
      padding: 14,
      gap: 12,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.cardBorder,
      backgroundColor: colors.card,
    },
    result: {
      paddingHorizontal: 16,
      paddingVertical: 16,
      borderRadius: 18,
      backgroundColor: colors.heroGradientStart,
      backgroundImage: `linear-gradient(135deg, ${colors.heroGradientStart} 0%, ${colors.heroGradientEnd} 100%)`,
    },
    resultLabel: {
      fontSize: 14,
      fontWeight: "600",
      color: colors.heroTextMuted,
    },
    resultValue: {
      marginTop: 4,
      fontSize: 32,
      fontWeight: "800",
      color: colors.heroText,
    },
    resultDetail: {
      marginTop: 6,
      fontSize: 14,
      lineHeight: 20,
      fontWeight: "600",
      color: colors.heroTextMuted,
    },
    fieldRow: {
      flexDirection: "row",
      gap: 12,
    },
    field: {
      flex: 1,
      minWidth: 0,
    },
    fieldLabel: {
      marginBottom: 6,
      fontSize: 14,
      fontWeight: "600",
      color: colors.textSecondary,
    },
    inputWrap: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingHorizontal: 12,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      backgroundColor: colors.inputBg,
    },
    inputInvalid: {
      borderColor: colors.errorText,
    },
    input: {
      flex: 1,
      minWidth: 0,
      paddingVertical: 11,
      fontSize: 16,
      color: colors.text,
    },
    affix: {
      fontSize: 15,
      fontWeight: "700",
      color: colors.textMuted,
    },
    comparisonRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    comparisonDivider: {
      paddingTop: 12,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    comparisonLabel: {
      flex: 1.1,
    },
    comparisonLabelText: {
      fontSize: 14,
      fontWeight: "600",
      color: colors.textSecondary,
    },
    comparisonHead: {
      flex: 1,
      textAlign: "right",
      fontSize: 13,
      fontWeight: "700",
      color: colors.textMuted,
    },
    comparisonValue: {
      flex: 1,
      textAlign: "right",
      fontSize: 15,
      fontWeight: "700",
      color: colors.textSecondary,
    },
    comparisonValueNew: {
      color: colors.text,
      fontWeight: "800",
    },
    chips: {
      flexGrow: 0,
      marginHorizontal: -16,
    },
    chipsContent: {
      paddingHorizontal: 16,
      gap: 8,
    },
    chip: {
      maxWidth: 200,
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      backgroundColor: colors.card,
    },
    chipSelected: {
      borderColor: colors.primary,
      backgroundColor: colors.primarySoft,
    },
    chipText: {
      fontSize: 14,
      fontWeight: "600",
      color: colors.textSecondary,
    },
    chipTextSelected: {
      fontWeight: "700",
      color: colors.accentTextDeep,
    },
    note: {
      paddingHorizontal: 14,
      paddingVertical: 12,
      borderRadius: 12,
      backgroundColor: colors.primarySoft,
    },
    noteWarning: {
      backgroundColor: colors.warningBg,
    },
    noteText: {
      fontSize: 14,
      lineHeight: 20,
      fontWeight: "600",
      color: colors.accentTextDeep,
    },
    noteTextWarning: {
      color: colors.warning,
    },
    button: {
      alignItems: "center",
      paddingVertical: 14,
      borderRadius: 12,
      backgroundColor: colors.primary,
    },
    buttonPressed: {
      opacity: 0.8,
    },
    buttonText: {
      fontSize: 16,
      fontWeight: "700",
      color: colors.textInverse,
    },
  });
