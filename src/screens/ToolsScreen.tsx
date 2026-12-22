import { useMemo } from "react";
import { Ionicons } from "@expo/vector-icons";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { useTranslation } from "../i18n/LocaleProvider";
import { useTheme } from "../theme/ThemeProvider";
import { type ThemeColors } from "../theme/tokens";

export type ToolId =
  | "borrow"
  | "extra"
  | "refinance"
  | "payoff"
  | "goal"
  | "compare"
  | "basic";

const TOOLS: { id: ToolId; icon: keyof typeof Ionicons.glyphMap }[] = [
  { id: "extra", icon: "trending-down-outline" },
  { id: "borrow", icon: "wallet-outline" },
  { id: "refinance", icon: "swap-horizontal-outline" },
  { id: "payoff", icon: "flag-outline" },
  { id: "goal", icon: "trophy-outline" },
  { id: "compare", icon: "git-compare-outline" },
  { id: "basic", icon: "calculator-outline" },
];

interface ToolsScreenProps {
  /** Tools that need more loans first, with the text that says so. */
  unavailable: Partial<Record<ToolId, string>>;
  onOpen: (tool: ToolId) => void;
  bottomSpace: number;
}

export const ToolsScreen = ({ unavailable, onOpen, bottomSpace }: ToolsScreenProps) => {
  const { colors } = useTheme();
  const t = useTranslation();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <ScrollView
      style={styles.page}
      contentContainerStyle={[styles.content, { paddingBottom: bottomSpace + 24 }]}
      showsVerticalScrollIndicator={false}
    >
      <Text style={styles.heading} accessibilityRole="header">
        {t("tools.title")}
      </Text>
      {TOOLS.map((tool) => {
        const reason = unavailable[tool.id];
        const disabled = reason !== undefined;
        return (
          <Pressable
            key={tool.id}
            style={({ pressed }) => [
              styles.card,
              pressed && styles.cardPressed,
              disabled && styles.cardDisabled,
            ]}
            onPress={() => onOpen(tool.id)}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityState={{ disabled }}
          >
            <View style={styles.icon}>
              <Ionicons name={tool.icon} size={22} color={colors.accentTextStrong} />
            </View>
            <View style={styles.copy}>
              <Text style={styles.title}>{t(`tools.${tool.id}.title`)}</Text>
              <Text style={styles.hint}>
                {reason ?? t(`tools.${tool.id}.hint`)}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </Pressable>
        );
      })}
    </ScrollView>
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
      gap: 10,
    },
    heading: {
      marginBottom: 4,
      fontSize: 22,
      fontWeight: "800",
      color: colors.text,
    },
    card: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      padding: 14,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.cardBorder,
      backgroundColor: colors.card,
    },
    cardPressed: {
      backgroundColor: colors.inputBg,
    },
    cardDisabled: {
      opacity: 0.55,
    },
    icon: {
      width: 44,
      height: 44,
      borderRadius: 12,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.headerTint,
    },
    copy: {
      flex: 1,
    },
    title: {
      fontSize: 16,
      fontWeight: "800",
      color: colors.text,
    },
    hint: {
      marginTop: 2,
      fontSize: 14,
      lineHeight: 19,
      color: colors.textMuted,
    },
  });
