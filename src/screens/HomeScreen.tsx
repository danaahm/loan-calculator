import { useMemo } from "react";
import { Ionicons } from "@expo/vector-icons";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { DueChip } from "../components/DueChip";
import { LoanTypeIcon } from "../components/LoanType";
import { useTranslation } from "../i18n/LocaleProvider";
import { useTheme } from "../theme/ThemeProvider";
import { type ThemeColors } from "../theme/tokens";
import { type LoanInput, type SavedLoanProfile } from "../types/loan";
import { type LoanReminder } from "../types/reminder";
import { formatDisplayDate } from "../utils/dateIso";
import { formatCurrency, formatCurrencyWhole } from "../utils/format";
import { reminderCategory } from "../utils/loanCategory";
import { type LoansOverview } from "../utils/loanOverview";
import { type UpcomingRepayment } from "../utils/reminderMath";

/** Longer lists live on the Reminders screen, one tap away. */
const MAX_ROWS = 5;

interface HomeScreenProps {
  overview: LoansOverview[];
  /** One entry per tracked loan, soonest first. */
  repayments: UpcomingRepayment[];
  profiles: SavedLoanProfile[];
  draft: LoanInput | null;
  /** Nothing worked out or saved yet, so Home leads with starting a loan. */
  firstRun: boolean;
  canCompare: boolean;
  bottomSpace: number;
  onNewLoan: () => void;
  onCompare: () => void;
  onExtraRepayment: () => void;
  onBorrowingPower: () => void;
  onResumeDraft: () => void;
  onOpenReminders: () => void;
  onOpenReminder: (reminder: LoanReminder) => void;
}

export const HomeScreen = ({
  overview,
  repayments,
  profiles,
  draft,
  firstRun,
  canCompare,
  bottomSpace,
  onNewLoan,
  onCompare,
  onExtraRepayment,
  onBorrowingPower,
  onResumeDraft,
  onOpenReminders,
  onOpenReminder,
}: HomeScreenProps) => {
  const { colors } = useTheme();
  const t = useTranslation();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const shortcuts: {
    key: string;
    icon: keyof typeof Ionicons.glyphMap;
    onPress: () => void;
  }[] = [
    { key: "newLoan", icon: "add", onPress: onNewLoan },
    { key: "extra", icon: "trending-down", onPress: onExtraRepayment },
    { key: "borrow", icon: "wallet-outline", onPress: onBorrowingPower },
    ...(canCompare
      ? [{ key: "compare", icon: "git-compare-outline" as const, onPress: onCompare }]
      : []),
  ];

  return (
    <ScrollView
      style={styles.page}
      contentContainerStyle={[styles.content, { paddingBottom: bottomSpace + 24 }]}
      showsVerticalScrollIndicator={false}
    >
      {overview.length > 0 ? (
        overview.map((total) => <OverviewCard key={total.currencyCode} total={total} />)
      ) : (
        <View style={styles.hero}>
          <Text style={styles.emptyTitle}>{t(firstRun ? "home.firstTitle" : "home.emptyTitle")}</Text>
          <Text style={styles.heroDetail}>{t(firstRun ? "home.firstBody" : "home.emptyBody")}</Text>
          <Pressable
            style={({ pressed }) => [styles.heroButton, pressed && styles.pressed]}
            onPress={firstRun ? onNewLoan : onOpenReminders}
            accessibilityRole="button"
          >
            <Text style={styles.heroButtonText}>
              {t(firstRun ? "home.firstAction" : "home.addReminder")}
            </Text>
          </Pressable>
        </View>
      )}

      {draft ? (
        <Pressable
          style={({ pressed }) => [styles.draft, pressed && styles.pressed]}
          onPress={onResumeDraft}
          accessibilityRole="button"
        >
          <View style={styles.draftDot} />
          <Text style={styles.draftText} numberOfLines={1}>
            <Text style={styles.draftTitle}>{t("drafts.unsavedLoan")}</Text>
            {"  "}
            {draft.amountBorrowed > 0
              ? formatCurrencyWhole(draft.amountBorrowed, draft.currencyCode)
              : t("drafts.notFinished")}
          </Text>
          <Text style={styles.link}>{t("home.resume")}</Text>
        </Pressable>
      ) : null}

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.shortcuts}
        contentContainerStyle={styles.shortcutsContent}
      >
        {shortcuts.map((shortcut) => (
          <Pressable
            key={shortcut.key}
            style={({ pressed }) => [styles.shortcut, pressed && styles.pressed]}
            onPress={shortcut.onPress}
            accessibilityRole="button"
          >
            <Ionicons name={shortcut.icon} size={18} color={colors.accentTextStrong} />
            <Text style={styles.shortcutText}>{t(`home.shortcut.${shortcut.key}`)}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {repayments.length > 0 ? (
        <View>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle} accessibilityRole="header">
              {t("home.nextRepayments")}
            </Text>
            <Pressable onPress={onOpenReminders} hitSlop={10} accessibilityRole="button">
              <Text style={styles.link}>{t("home.allReminders")}</Text>
            </Pressable>
          </View>
          <View style={styles.list}>
            {repayments.slice(0, MAX_ROWS).map((item, index) => (
              <Pressable
                key={item.key}
                style={({ pressed }) => [
                  styles.row,
                  index > 0 && styles.rowDivider,
                  pressed && styles.rowPressed,
                ]}
                onPress={() => onOpenReminder(item.reminder)}
                accessibilityRole="button"
              >
                <LoanTypeIcon category={reminderCategory(item.reminder, profiles)} />
                <View style={styles.rowMain}>
                  <Text style={styles.rowName} numberOfLines={1}>
                    {item.reminder.name}
                  </Text>
                  <Text style={styles.rowDate}>
                    {t("upcoming.due", { date: formatDisplayDate(item.date) })}
                  </Text>
                </View>
                <View style={styles.rowEnd}>
                  <Text style={styles.rowAmount}>
                    {formatCurrency(item.amountDue, item.reminder.currencyCode)}
                  </Text>
                  <DueChip dateIso={item.date} status={item.reminder.status} />
                </View>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}
    </ScrollView>
  );
};

const OverviewCard = ({ total }: { total: LoansOverview }) => {
  const { colors } = useTheme();
  const t = useTranslation();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const paid = total.original > 0 ? 1 - total.remaining / total.original : 0;
  const percent = Math.round(Math.min(1, Math.max(0, paid)) * 100);
  return (
    <View style={styles.hero}>
      <Text style={styles.heroLabel}>{t("home.monthlyRepayments")}</Text>
      <Text
        style={styles.heroValue}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.6}
      >
        {formatCurrency(total.monthlyRepayments, total.currencyCode)}
      </Text>
      <View style={styles.heroTrack}>
        {/* Never thinner than a dot, so the first few percent can be seen. */}
        <View style={[styles.heroFill, { width: `${percent}%` }]} />
      </View>
      <View style={styles.heroRow}>
        <Text style={styles.heroDetail}>
          {t("home.remaining", {
            amount: formatCurrencyWhole(total.remaining, total.currencyCode),
          })}
        </Text>
        <Text style={styles.heroDetail}>
          {t("progress.percentLabel", { percent, label: t("progress.paid") })}
        </Text>
      </View>
      {total.planSavings >= 1 ? (
        <View style={styles.heroPill}>
          <Ionicons name="trending-down" size={14} color={colors.heroText} />
          <Text style={styles.heroPillText}>
            {t("home.planSavings", {
              amount: formatCurrencyWhole(total.planSavings, total.currencyCode),
            })}
          </Text>
        </View>
      ) : null}
    </View>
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
      gap: 14,
    },
    pressed: {
      opacity: 0.75,
    },
    hero: {
      padding: 18,
      borderRadius: 18,
      // The solid colour shows wherever a gradient cannot be drawn.
      backgroundColor: colors.heroGradientStart,
      backgroundImage: `linear-gradient(135deg, ${colors.heroGradientStart} 0%, ${colors.heroGradientEnd} 100%)`,
    },
    heroLabel: {
      fontSize: 14,
      fontWeight: "600",
      color: colors.heroTextMuted,
    },
    heroValue: {
      marginTop: 4,
      fontSize: 34,
      fontWeight: "800",
      color: colors.heroText,
    },
    heroTrack: {
      height: 8,
      marginTop: 14,
      borderRadius: 999,
      overflow: "hidden",
      backgroundColor: colors.heroDivider,
    },
    heroFill: {
      height: 8,
      minWidth: 8,
      borderRadius: 999,
      backgroundColor: colors.heroText,
    },
    heroRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "space-between",
      columnGap: 12,
      marginTop: 8,
    },
    heroDetail: {
      fontSize: 14,
      lineHeight: 20,
      fontWeight: "600",
      color: colors.heroTextMuted,
    },
    heroPill: {
      flexDirection: "row",
      alignItems: "center",
      alignSelf: "flex-start",
      gap: 6,
      marginTop: 12,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: colors.heroPillBorder,
      backgroundColor: colors.heroPillBg,
    },
    heroPillText: {
      flexShrink: 1,
      fontSize: 13,
      fontWeight: "700",
      color: colors.heroText,
    },
    emptyTitle: {
      marginBottom: 6,
      fontSize: 20,
      fontWeight: "800",
      color: colors.heroText,
    },
    heroButton: {
      alignSelf: "flex-start",
      marginTop: 14,
      paddingHorizontal: 16,
      paddingVertical: 11,
      borderRadius: 12,
      backgroundColor: colors.heroText,
    },
    heroButtonText: {
      fontSize: 15,
      fontWeight: "700",
      // The button is white in both themes, so its text cannot follow them.
      color: colors.heroGradientStart,
    },
    draft: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      paddingHorizontal: 14,
      paddingVertical: 13,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.cardBorder,
      backgroundColor: colors.card,
    },
    draftDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: colors.dueDotSoon,
    },
    draftText: {
      flex: 1,
      fontSize: 15,
      color: colors.textSecondary,
    },
    draftTitle: {
      fontWeight: "700",
      color: colors.text,
    },
    link: {
      fontSize: 14,
      fontWeight: "700",
      color: colors.accentTextStrong,
    },
    shortcuts: {
      flexGrow: 0,
      marginHorizontal: -16,
    },
    shortcutsContent: {
      paddingHorizontal: 16,
      gap: 8,
    },
    shortcut: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      minHeight: 44,
      paddingHorizontal: 14,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: colors.cardBorder,
      backgroundColor: colors.card,
    },
    shortcutText: {
      fontSize: 14,
      fontWeight: "700",
      color: colors.text,
    },
    sectionHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 8,
      paddingHorizontal: 2,
    },
    sectionTitle: {
      fontSize: 17,
      fontWeight: "800",
      color: colors.text,
    },
    list: {
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.cardBorder,
      backgroundColor: colors.card,
      overflow: "hidden",
    },
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingHorizontal: 14,
      paddingVertical: 13,
    },
    rowDivider: {
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    rowPressed: {
      backgroundColor: colors.inputBg,
    },
    rowMain: {
      flex: 1,
      minWidth: 0,
    },
    rowName: {
      fontSize: 16,
      fontWeight: "700",
      color: colors.text,
    },
    rowDate: {
      marginTop: 3,
      fontSize: 14,
      color: colors.textMuted,
    },
    rowEnd: {
      alignItems: "flex-end",
      gap: 5,
    },
    rowAmount: {
      fontSize: 16,
      fontWeight: "800",
      color: colors.text,
    },
  });
