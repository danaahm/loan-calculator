import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { FrequencySelector } from "../components/FrequencySelector";
import {
  LoanChips,
  ToolButton,
  ToolCard,
  ToolComparison,
  ToolField,
  ToolFieldRow,
  ToolNote,
  ToolPage,
  ToolResult,
  fieldNumber,
} from "../components/ToolKit";
import { useTranslation } from "../i18n/LocaleProvider";
import { useTheme } from "../theme/ThemeProvider";
import {
  type LoanInput,
  type RepaymentFrequency,
  type SavedLoanProfile,
} from "../types/loan";
import {
  formatCurrencyWhole,
  formatLoanLengthLabel,
  getCurrencySymbol,
} from "../utils/format";
import { emptyInput } from "../utils/loanDrafts";
import { calculateExtraEffect, withExtraRepayment } from "../utils/loanTools";
import { formatGroupedNumberValueOrBlank } from "../utils/numberInput";

const QUICK_ADDS = [50, 100, 500];
const STARTING_EXTRA = "100";

interface ExtraRepaymentScreenProps {
  profiles: SavedLoanProfile[];
  currencyCode: string;
  onBack: () => void;
  /** Puts the extra repayment on a saved loan, as an unsaved change. */
  onApply: (profile: SavedLoanProfile, input: LoanInput) => void;
  onStartLoan: (input: LoanInput) => void;
}

export const ExtraRepaymentScreen = ({
  profiles,
  currencyCode: defaultCurrencyCode,
  onBack,
  onApply,
  onStartLoan,
}: ExtraRepaymentScreenProps) => {
  const { colors } = useTheme();
  const t = useTranslation();

  const extraOf = (profile: SavedLoanProfile | null) =>
    profile?.input.extraRepayment?.enabled
      ? {
          amount: formatGroupedNumberValueOrBlank(profile.input.extraRepayment.amount, 2),
          frequency: profile.input.extraRepayment.frequency,
        }
      : {
          amount: STARTING_EXTRA,
          frequency: profile?.input.repaymentFrequency ?? ("monthly" as RepaymentFrequency),
        };

  const [profile, setProfile] = useState<SavedLoanProfile | null>(profiles[0] ?? null);
  const [extra, setExtra] = useState(() => extraOf(profile));
  const [oneOffAmount, setOneOffAmount] = useState("");
  const [oneOffAfter, setOneOffAfter] = useState("");
  const [amount, setAmount] = useState("");
  const [rate, setRate] = useState("6");
  const [years, setYears] = useState("30");

  const loan = useMemo<LoanInput>(
    () =>
      profile?.input ?? {
        ...emptyInput(defaultCurrencyCode),
        amountBorrowed: fieldNumber(amount),
        annualInterestRatePercent: fieldNumber(rate),
        loanLengthYears: Math.min(100, fieldNumber(years)),
      },
    [amount, defaultCurrencyCode, profile, rate, years]
  );
  const extraAmount = fieldNumber(extra.amount);
  const oneOff = fieldNumber(oneOffAmount);
  const afterYears = fieldNumber(oneOffAfter);
  const effect = useMemo(
    () =>
      calculateExtraEffect(loan, extraAmount, extra.frequency, {
        amount: oneOff,
        afterYears,
      }),
    [afterYears, extra.frequency, extraAmount, loan, oneOff]
  );

  const symbol = getCurrencySymbol(loan.currencyCode);
  const money = (value: number) => formatCurrencyWhole(value, loan.currencyCode);
  const canUse = effect !== null && extraAmount > 0;

  return (
    <ToolPage title={t("tools.extra.title")} onBack={onBack}>
      <LoanChips
        profiles={profiles}
        selectedId={profile?.id ?? null}
        onSelect={(next) => {
          setProfile(next);
          setExtra(extraOf(next));
        }}
      />
      <ToolResult
        label={t("tools.extra.result")}
        value={effect ? money(effect.interestSaved) : t("common.emptyValue")}
        detail={
          !effect
            ? t("tools.extra.empty")
            : effect.yearsSaved > 0
              ? t("tools.extra.sooner", { time: formatLoanLengthLabel(effect.yearsSaved) })
              : undefined
        }
      />
      {profile ? null : (
        <ToolCard>
          <ToolField
            label={t("loanForm.amountBorrowed")}
            value={amount}
            onChange={setAmount}
            prefix={symbol}
            money
          />
          <ToolFieldRow>
            <ToolField label={t("tools.rate")} value={rate} onChange={setRate} suffix="%" />
            <ToolField label={t("tools.years")} value={years} onChange={setYears} />
          </ToolFieldRow>
        </ToolCard>
      )}
      <ToolCard>
        <ToolField
          label={t("tools.extra.amount")}
          value={extra.amount}
          onChange={(value) => setExtra((current) => ({ ...current, amount: value }))}
          prefix={symbol}
          money
        />
        <View style={styles.quickAdds}>
          {QUICK_ADDS.map((step) => (
            <Pressable
              key={step}
              style={[
                styles.quickAdd,
                { backgroundColor: colors.inputBg, borderColor: colors.borderStrong },
              ]}
              onPress={() =>
                setExtra((current) => ({
                  ...current,
                  amount: formatGroupedNumberValueOrBlank(
                    fieldNumber(current.amount) + step,
                    2
                  ),
                }))
              }
              accessibilityRole="button"
            >
              <Text style={[styles.quickAddText, { color: colors.accentTextStrong }]}>
                +{step}
              </Text>
            </Pressable>
          ))}
        </View>
        <FrequencySelector
          value={extra.frequency}
          onChange={(frequency) => setExtra((current) => ({ ...current, frequency }))}
          accessibilityLabel={t("loanForm.extraFrequency")}
        />
      </ToolCard>
      <ToolCard>
        <ToolFieldRow>
          <ToolField
            label={t("tools.extra.oneOff")}
            value={oneOffAmount}
            onChange={setOneOffAmount}
            prefix={symbol}
            money
          />
          <ToolField
            label={t("tools.extra.oneOffAfter")}
            value={oneOffAfter}
            onChange={setOneOffAfter}
            placeholder="0"
          />
        </ToolFieldRow>
      </ToolCard>
      {effect ? (
        <ToolComparison
          columns={[t("tools.extra.without"), t("tools.extra.with")]}
          rows={[
            {
              label: t("tools.extra.paidOffIn"),
              values: [
                formatLoanLengthLabel(effect.yearsWithout),
                formatLoanLengthLabel(effect.yearsWith) || t("common.emptyValue"),
              ],
            },
            {
              label: t("compare.row.totalInterest"),
              values: [money(effect.interestWithout), money(effect.interestWith)],
            },
          ]}
        />
      ) : null}
      {oneOff > 0 ? <ToolNote text={t("tools.extra.oneOffNote")} /> : null}
      {canUse ? (
        <ToolButton
          label={
            profile
              ? t(oneOff > 0 ? "tools.extra.applyRegular" : "tools.extra.apply", {
                  name: profile.name,
                })
              : t("tools.extra.open")
          }
          onPress={() => {
            const next = withExtraRepayment(loan, extraAmount, extra.frequency);
            if (profile) {
              onApply(profile, next);
            } else {
              onStartLoan(next);
            }
          }}
        />
      ) : null}
    </ToolPage>
  );
};

const styles = StyleSheet.create({
  quickAdds: {
    flexDirection: "row",
    gap: 8,
  },
  quickAdd: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  quickAddText: {
    fontSize: 14,
    fontWeight: "700",
  },
});
