import { useMemo, useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { LoanTypeIcon } from "../components/LoanType";
import { SegmentedOptions } from "../components/SegmentedOptions";
import {
  ToolCard,
  ToolComparison,
  ToolField,
  ToolNote,
  ToolPage,
  ToolResult,
  fieldNumber,
} from "../components/ToolKit";
import { useTranslation } from "../i18n/LocaleProvider";
import { useTheme } from "../theme/ThemeProvider";
import { type ThemeColors } from "../theme/tokens";
import {
  formatCurrencyWhole,
  formatLoanLengthLabel,
  formatPercent,
  getCurrencySymbol,
} from "../utils/format";
import {
  comparePayoffPlans,
  isGrowing,
  planCurrencies,
  type PayoffOrder,
  type PlanDebt,
} from "../utils/payoffPlan";

const STARTING_EXTRA = "200";

interface PayoffPlanScreenProps {
  debts: PlanDebt[];
  onBack: () => void;
}

export const PayoffPlanScreen = ({ debts, onBack }: PayoffPlanScreenProps) => {
  const { colors } = useTheme();
  const t = useTranslation();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const currencies = useMemo(() => planCurrencies(debts), [debts]);
  const [currencyCode, setCurrencyCode] = useState(currencies[0]);
  // A saved loan with no reminder may only be an offer being compared, so it
  // starts unticked unless there are too few tracked loans to plan with.
  const [included, setIncluded] = useState<Set<string>>(() => {
    const ids = currencies.flatMap((code) => {
      const inCurrency = debts.filter((debt) => debt.currencyCode === code);
      const tracked = inCurrency.filter((debt) => debt.tracked);
      return (tracked.length >= 2 ? tracked : inCurrency).map((debt) => debt.id);
    });
    return new Set(ids);
  });
  const [extra, setExtra] = useState(STARTING_EXTRA);
  const [order, setOrder] = useState<PayoffOrder>("highestRate");

  const listed = debts.filter((debt) => debt.currencyCode === currencyCode);
  const chosen = listed.filter((debt) => included.has(debt.id));
  const growing = chosen.find(isGrowing);
  const comparison = comparePayoffPlans(chosen, fieldNumber(extra));
  const plan = comparison?.[order];

  const money = (value: number) => formatCurrencyWhole(value, currencyCode);
  const time = (months: number) => formatLoanLengthLabel(months / 12);

  const toggle = (id: string) =>
    setIncluded((current) => {
      const next = new Set(current);
      if (!next.delete(id)) {
        next.add(id);
      }
      return next;
    });

  const detail = (() => {
    if (!comparison || !plan) {
      return t(chosen.length < 2 ? "tools.payoff.pickTwo" : "tools.payoff.noPlan");
    }
    const saved = comparison.separate.interest - plan.interest;
    const sooner = comparison.separate.months - plan.months;
    if (saved < 1) {
      return undefined;
    }
    return sooner > 0
      ? t("tools.payoff.savesTime", { amount: money(saved), time: time(sooner) })
      : t("tools.payoff.saves", { amount: money(saved) });
  })();

  const verdict = (() => {
    if (!comparison) {
      return null;
    }
    const { highestRate, smallestBalance } = comparison;
    const difference = smallestBalance.interest - highestRate.interest;
    if (Math.abs(difference) < 1) {
      return t("tools.payoff.same");
    }
    const soonerWin = highestRate.cleared[0].month - smallestBalance.cleared[0].month;
    return difference > 0 && soonerWin > 0
      ? t("tools.payoff.tradeOff", { amount: money(difference), time: time(soonerWin) })
      : t(difference > 0 ? "tools.payoff.rateWins" : "tools.payoff.smallestWins", {
          amount: money(Math.abs(difference)),
        });
  })();

  return (
    <ToolPage title={t("tools.payoff.title")} onBack={onBack}>
      <ToolResult
        label={t("tools.payoff.result")}
        value={plan ? time(plan.months) : t("common.emptyValue")}
        detail={detail}
      />
      {growing ? (
        <ToolNote text={t("tools.payoff.growing", { name: growing.name })} warning />
      ) : null}
      <ToolCard>
        <ToolField
          label={t("tools.payoff.extra")}
          value={extra}
          onChange={setExtra}
          prefix={getCurrencySymbol(currencyCode)}
          money
        />
        <SegmentedOptions
          equalWidths
          options={[
            { value: "highestRate", label: t("tools.payoff.highestRate") },
            { value: "smallestBalance", label: t("tools.payoff.smallestBalance") },
          ]}
          value={order}
          onChange={setOrder}
          accessibilityLabel={t("tools.payoff.order")}
        />
        <Text style={styles.hint}>{t(`tools.payoff.${order}Hint`)}</Text>
      </ToolCard>

      <ToolCard>
        <Text style={styles.heading} accessibilityRole="header">
          {t("tools.payoff.loans")}
        </Text>
        {currencies.length > 1 ? (
          <SegmentedOptions
            options={currencies.map((code) => ({ value: code, label: code }))}
            value={currencyCode}
            onChange={setCurrencyCode}
            accessibilityLabel={t("loanForm.currency")}
          />
        ) : null}
        {listed.map((debt) => {
          const checked = included.has(debt.id);
          const cleared = checked
            ? plan?.cleared.find((item) => item.id === debt.id)
            : undefined;
          return (
            <Pressable
              key={debt.id}
              style={styles.row}
              onPress={() => toggle(debt.id)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked }}
            >
              <Ionicons
                name={checked ? "checkbox" : "square-outline"}
                size={24}
                color={checked ? colors.primary : colors.textMuted}
              />
              <LoanTypeIcon category={debt.category} size={34} />
              <View style={styles.rowText}>
                <Text style={styles.rowName} numberOfLines={1}>
                  {debt.name}
                </Text>
                <Text style={styles.rowMeta}>
                  {t("tools.payoff.loanLine", {
                    balance: money(debt.balance),
                    rate: formatPercent(debt.ratePercent),
                    repayment: money(debt.repayment),
                  })}
                </Text>
                {cleared ? (
                  <Text style={styles.rowCleared}>
                    {t("tools.payoff.clearedIn", { time: time(cleared.month) })}
                  </Text>
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </ToolCard>

      {comparison ? (
        <ToolComparison
          columns={[t("tools.payoff.highestRate"), t("tools.payoff.smallestBalance")]}
          rows={[
            {
              label: t("tools.payoff.allPaid"),
              values: [
                time(comparison.highestRate.months),
                time(comparison.smallestBalance.months),
              ],
            },
            {
              label: t("tools.payoff.firstPaid"),
              values: [
                time(comparison.highestRate.cleared[0].month),
                time(comparison.smallestBalance.cleared[0].month),
              ],
            },
            {
              label: t("compare.row.totalInterest"),
              values: [
                money(comparison.highestRate.interest),
                money(comparison.smallestBalance.interest),
              ],
            },
          ]}
        />
      ) : null}
      {verdict ? <ToolNote text={verdict} /> : null}
      <Text style={styles.assumptions}>{t("tools.payoff.assumptions")}</Text>
    </ToolPage>
  );
};

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    heading: {
      fontSize: 16,
      fontWeight: "800",
      color: colors.text,
    },
    hint: {
      fontSize: 14,
      lineHeight: 19,
      color: colors.textMuted,
    },
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      paddingVertical: 4,
    },
    rowText: {
      flex: 1,
      minWidth: 0,
    },
    rowName: {
      fontSize: 15,
      fontWeight: "700",
      color: colors.text,
    },
    rowMeta: {
      marginTop: 2,
      fontSize: 13,
      lineHeight: 18,
      color: colors.textMuted,
    },
    rowCleared: {
      marginTop: 2,
      fontSize: 13,
      fontWeight: "700",
      color: colors.extraText,
    },
    assumptions: {
      paddingHorizontal: 4,
      fontSize: 12,
      lineHeight: 17,
      color: colors.textMuted,
    },
  });
