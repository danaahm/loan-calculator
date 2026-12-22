import { useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { useLocale } from "../i18n/LocaleProvider";
import { useTheme } from "../theme/ThemeProvider";
import { type ThemeColors } from "../theme/tokens";
import { type LoanInput } from "../types/loan";
import { formatMonthYear } from "../utils/dateFormat";
import {
  formatCurrencyWhole,
  formatPercent,
  getCurrencySymbol,
} from "../utils/format";
import {
  calculateIncomeBorrowing,
  roundDownEstimate,
  sharePercent,
  usesGrossIncome,
  type BorrowingLimitKind,
} from "../utils/incomeBorrowing";
import {
  LENDING_RULES,
  LENDING_RULES_CHECKED,
  lendingRuleFor,
  startingCountry,
} from "../utils/lendingRules";
import { emptyInput } from "../utils/loanDrafts";
import { type LoansOverview } from "../utils/loanOverview";
import { homeRegion } from "../utils/locale";
import {
  formatGroupedNumberValueOrBlank,
  formatNumberForInput,
} from "../utils/numberInput";
import { CountryPicker } from "./CountryPicker";
import {
  ToolButton,
  ToolCard,
  ToolField,
  ToolFieldRow,
  ToolNote,
  ToolResult,
  fieldNumber,
} from "./ToolKit";

const COUNTRY_CODES = LENDING_RULES.map((rule) => rule.code);

interface IncomeBorrowingProps {
  currencyCode: string;
  /** Totals of the loans with reminders, offered as the existing debts. */
  trackedLoans: LoansOverview[];
  onStartLoan: (input: LoanInput) => void;
}

/**
 * Borrowing power from income, costs and debts, by one country's rules.
 * What is typed here is income and spending, so it is deliberately never
 * stored: it lives in this component and is gone when the tool closes.
 */
export const IncomeBorrowing = ({
  currencyCode: appCurrency,
  trackedLoans,
  onStartLoan,
}: IncomeBorrowingProps) => {
  const { colors } = useTheme();
  const { t, languageSetting } = useLocale();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [country, setCountry] = useState(() =>
    startingCountry(homeRegion(languageSetting), appCurrency)
  );
  const rule = lendingRuleFor(country);
  const currencyCode = rule.currencyCode ?? appCurrency;

  const [takeHome, setTakeHome] = useState("");
  const [grossYearly, setGrossYearly] = useState("");
  const [livingCosts, setLivingCosts] = useState("");
  const [loanRepayments, setLoanRepayments] = useState("");
  const [loansOwing, setLoansOwing] = useState("");
  const [cards, setCards] = useState("");
  const [rate, setRate] = useState("6");
  const [years, setYears] = useState("30");
  const [addedPoints, setAddedPoints] = useState(formatNumberForInput(rule.addedPoints));
  const [cardPercent, setCardPercent] = useState(formatNumberForInput(rule.card.percent));

  const chooseCountry = (code: string) => {
    const next = lendingRuleFor(code);
    setCountry(code);
    setAddedPoints(formatNumberForInput(next.addedPoints));
    setCardPercent(formatNumberForInput(next.card.percent));
  };

  const input = {
    rule,
    takeHome: fieldNumber(takeHome),
    grossYearly: fieldNumber(grossYearly),
    livingCosts: fieldNumber(livingCosts),
    loanRepayments: fieldNumber(loanRepayments),
    loansOwing: fieldNumber(loansOwing),
    cards: fieldNumber(cards),
    ratePercent: fieldNumber(rate),
    years: Math.min(100, fieldNumber(years)),
    addedPoints: fieldNumber(addedPoints),
    cardPercent: fieldNumber(cardPercent),
  };
  const result = calculateIncomeBorrowing(input);
  const withoutCards =
    result && input.cards > 0 ? calculateIncomeBorrowing({ ...input, cards: 0 }) : null;
  const cardCost = result && withoutCards ? withoutCards.amount - result.amount : 0;

  const money = (value: number) => formatCurrencyWhole(value, currencyCode);
  const symbol = getCurrencySymbol(currencyCode);
  const countryName = t(`country.${rule.code}`);
  const asksGross = usesGrossIncome(rule);
  const countsOwing = rule.incomeMultiple?.counts === "allDebt";
  const tracked = trackedLoans.find((total) => total.currencyCode === currencyCode);

  // One thing to add at a time, the one that would change the answer most.
  const missing = (() => {
    if (!result) {
      return null;
    }
    if (input.takeHome === 0) {
      return t("tools.borrow.addTakeHome");
    }
    if (input.livingCosts === 0) {
      return t("tools.borrow.addLivingCosts");
    }
    if (asksGross && input.grossYearly === 0) {
      return t("tools.borrow.addGross", { country: countryName });
    }
    return countsOwing && input.loanRepayments > 0 && input.loansOwing === 0
      ? t("tools.borrow.addOwing", { country: countryName })
      : null;
  })();

  const limitLabel = (kind: BorrowingLimitKind): string => {
    const basis = (of: string) => t(`tools.borrow.basis.${of}`);
    switch (kind) {
      case "leftOver":
        return t("tools.borrow.limit.leftOver");
      case "incomeMultiple":
        return t(`tools.borrow.limit.${rule.incomeMultiple!.counts}`, {
          times: formatNumberForInput(rule.incomeMultiple!.times),
          basis: basis(rule.incomeMultiple!.of),
        });
      default: {
        const share = rule[kind]!;
        const monthlyIncome = share.of === "gross" ? input.grossYearly / 12 : input.takeHome;
        return t(`tools.borrow.limit.${kind}`, {
          percent: sharePercent(share, monthlyIncome),
          basis: basis(share.after ?? share.of),
        });
      }
    }
  };

  const costRows: [string, number][] = [
    [t("tools.borrow.takeHome"), input.takeHome],
    [t("tools.borrow.livingCosts"), -input.livingCosts],
    [t("tools.borrow.loanRepayments"), -input.loanRepayments],
    [t("tools.borrow.cardRepayments"), -(result?.cardRepayment ?? 0)],
  ];

  return (
    <>
      <ToolResult
        label={t("tools.borrow.incomeResult")}
        value={result ? money(result.amount) : t("common.emptyValue")}
        detail={
          !result
            ? t("tools.borrow.incomeEmpty")
            : result.amount > 0
              ? t("tools.borrow.incomeDetail", {
                  amount: money(result.repayment),
                  rate: formatPercent(input.ratePercent),
                  years: result.years,
                })
              : t("tools.borrow.nothingLeft")
        }
      />
      <ToolNote text={t("tools.borrow.disclaimer")} warning />
      {missing ? <ToolNote text={missing} /> : null}

      <ToolCard>
        <CountryPicker
          codes={COUNTRY_CODES}
          value={rule.code}
          onChange={chooseCountry}
        />
        <ToolField
          label={t("tools.borrow.takeHome")}
          value={takeHome}
          onChange={setTakeHome}
          prefix={symbol}
          money
        />
        {asksGross ? (
          <ToolField
            label={t("tools.borrow.grossYearly")}
            value={grossYearly}
            onChange={setGrossYearly}
            prefix={symbol}
            money
          />
        ) : null}
        <ToolField
          label={t("tools.borrow.livingCosts")}
          value={livingCosts}
          onChange={setLivingCosts}
          prefix={symbol}
          money
        />
        <Text style={styles.hint}>{t("tools.borrow.incomeHint")}</Text>
      </ToolCard>

      <ToolCard>
        <Text style={styles.heading} accessibilityRole="header">
          {t("tools.borrow.debts")}
        </Text>
        <ToolField
          label={t("tools.borrow.loanRepayments")}
          value={loanRepayments}
          onChange={setLoanRepayments}
          prefix={symbol}
          money
        />
        {countsOwing ? (
          <ToolField
            label={t("tools.borrow.loansOwing")}
            value={loansOwing}
            onChange={setLoansOwing}
            prefix={symbol}
            money
          />
        ) : null}
        {tracked && loanRepayments === "" ? (
          <Text
            style={styles.link}
            accessibilityRole="button"
            onPress={() => {
              setLoanRepayments(formatGroupedNumberValueOrBlank(tracked.monthlyRepayments, 0));
              setLoansOwing(formatGroupedNumberValueOrBlank(tracked.remaining, 0));
            }}
          >
            {t("tools.borrow.useTracked", { amount: money(tracked.monthlyRepayments) })}
          </Text>
        ) : null}
        {tracked ? (
          <Text style={styles.hint}>{t("tools.borrow.leaveOutReplaced")}</Text>
        ) : null}
        <ToolField
          label={t(`tools.borrow.cards.${rule.card.of}`)}
          value={cards}
          onChange={setCards}
          prefix={symbol}
          money
        />
        {cardCost > 0 ? (
          <Text style={styles.hint}>
            {t("tools.borrow.cardCost", { amount: money(cardCost) })}
          </Text>
        ) : null}
      </ToolCard>

      <ToolCard>
        <Text style={styles.heading} accessibilityRole="header">
          {t("tools.borrow.newLoan")}
        </Text>
        <ToolFieldRow>
          <ToolField label={t("tools.rate")} value={rate} onChange={setRate} suffix="%" />
          <ToolField label={t("tools.years")} value={years} onChange={setYears} />
        </ToolFieldRow>
        <ToolFieldRow>
          <ToolField
            label={t("tools.borrow.addedPoints")}
            value={addedPoints}
            onChange={setAddedPoints}
            suffix="%"
          />
          <ToolField
            label={t("tools.borrow.cardPercent")}
            value={cardPercent}
            onChange={setCardPercent}
            suffix="%"
          />
        </ToolFieldRow>
        {rule.maxYears && input.years > rule.maxYears ? (
          <Text style={styles.hint}>
            {t("tools.borrow.yearsCapped", { years: rule.maxYears, country: countryName })}
          </Text>
        ) : null}
        <Text style={styles.hint}>{t("tools.borrow.assumptionsHint")}</Text>
      </ToolCard>

      {result ? (
        <ToolCard>
          <Text style={styles.heading} accessibilityRole="header">
            {t("tools.borrow.working")}
          </Text>
          {result.leftOver !== null ? (
            <>
              {costRows.map(([label, value]) =>
                value === 0 ? null : (
                  <View key={label} style={styles.row}>
                    <Text style={styles.rowLabel}>{label}</Text>
                    <Text style={styles.rowValue}>{money(value)}</Text>
                  </View>
                )
              )}
              <View style={[styles.row, styles.rowTotal]}>
                <Text style={[styles.rowLabel, styles.strong]}>
                  {t("tools.borrow.leftOver")}
                </Text>
                <Text style={[styles.rowValue, styles.strong]}>{money(result.leftOver)}</Text>
              </View>
            </>
          ) : null}
          <Text style={styles.hint}>
            {t("tools.borrow.tested", {
              rate: formatPercent(result.testRate),
              years: result.years,
            })}
          </Text>
          {result.limits.map((limit, index) => (
            <View key={limit.kind} style={[styles.row, styles.rowTotal]}>
              <View style={styles.rowText}>
                <Text style={[styles.rowLabel, index === 0 && styles.strong]}>
                  {limitLabel(limit.kind)}
                </Text>
                {index === 0 && result.limits.length > 1 ? (
                  <Text style={styles.deciding}>{t("tools.borrow.deciding")}</Text>
                ) : null}
              </View>
              <Text style={[styles.rowValue, index === 0 && styles.strong]}>
                {money(roundDownEstimate(limit.amount))}
              </Text>
            </View>
          ))}
        </ToolCard>
      ) : null}

      <ToolCard>
        <Text style={styles.heading} accessibilityRole="header">
          {t("tools.borrow.rules", { country: countryName })}
        </Text>
        <Text style={styles.body}>{t(`lendingNote.${rule.code}`)}</Text>
        {rule.card.assumed ? (
          <Text style={styles.body}>
            {t("tools.borrow.cardAssumed", { country: countryName })}
          </Text>
        ) : null}
        {rule.source ? (
          <Text style={styles.hint}>
            {t(rule.typical ? "tools.borrow.sourceTypical" : "tools.borrow.source", {
              source: rule.source,
              date: formatMonthYear(LENDING_RULES_CHECKED),
            })}
          </Text>
        ) : null}
      </ToolCard>

      {result && result.amount > 0 ? (
        <ToolButton
          label={t("tools.borrow.open")}
          onPress={() =>
            onStartLoan({
              ...emptyInput(currencyCode),
              amountBorrowed: result.amount,
              annualInterestRatePercent: input.ratePercent,
              loanLengthYears: result.years,
            })
          }
        />
      ) : null}
      <Text style={styles.hint}>{t("tools.borrow.notSaved")}</Text>
    </>
  );
};

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    heading: {
      fontSize: 16,
      fontWeight: "800",
      color: colors.text,
    },
    body: {
      fontSize: 14,
      lineHeight: 20,
      color: colors.textSecondary,
    },
    hint: {
      fontSize: 13,
      lineHeight: 18,
      color: colors.textMuted,
    },
    link: {
      paddingVertical: 6,
      fontSize: 14,
      fontWeight: "700",
      color: colors.accentTextStrong,
    },
    row: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12,
    },
    rowTotal: {
      paddingTop: 10,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    rowText: {
      flex: 1,
    },
    rowLabel: {
      flexShrink: 1,
      fontSize: 14,
      lineHeight: 19,
      color: colors.textSecondary,
    },
    rowValue: {
      fontSize: 15,
      fontWeight: "700",
      color: colors.textSecondary,
    },
    strong: {
      fontWeight: "800",
      color: colors.text,
    },
    deciding: {
      marginTop: 2,
      fontSize: 13,
      fontWeight: "700",
      color: colors.accentTextStrong,
    },
  });
