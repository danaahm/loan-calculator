import { useState } from "react";

import { FrequencySelector } from "../components/FrequencySelector";
import {
  ToolCard,
  ToolField,
  ToolFieldRow,
  ToolNote,
  ToolPage,
  ToolResult,
  fieldNumber,
} from "../components/ToolKit";
import { useTranslation } from "../i18n/LocaleProvider";
import { type RepaymentFrequency } from "../types/loan";
import {
  addMonthsClamped,
  formatDisplayDate,
  parseIsoDate,
  todayLocalIso,
} from "../utils/dateIso";
import {
  formatCurrencyWhole,
  formatLoanLengthLabel,
  getCurrencySymbol,
} from "../utils/format";
import { calculateSavingsGoal } from "../utils/savingsGoal";

/** The "what if you saved a bit more" step, as a share of each deposit. */
const BOOST = 0.2;

interface SavingsGoalScreenProps {
  currencyCode: string;
  onBack: () => void;
}

export const SavingsGoalScreen = ({ currencyCode, onBack }: SavingsGoalScreenProps) => {
  const t = useTranslation();
  const [target, setTarget] = useState("");
  const [saved, setSaved] = useState("");
  const [contribution, setContribution] = useState("");
  const [frequency, setFrequency] = useState<RepaymentFrequency>("monthly");
  const [rate, setRate] = useState("4");

  const terms = {
    target: fieldNumber(target),
    saved: fieldNumber(saved),
    contribution: fieldNumber(contribution),
    frequency,
    ratePercent: fieldNumber(rate),
  };
  // A target alone is not a question yet: there is nothing to reach it with.
  const started = terms.saved > 0 || terms.contribution > 0;
  const result = started ? calculateSavingsGoal(terms) : null;
  const more = Math.round(terms.contribution * BOOST);
  const boosted =
    more > 0
      ? calculateSavingsGoal({ ...terms, contribution: terms.contribution + more })
      : null;

  const symbol = getCurrencySymbol(currencyCode);
  const money = (value: number) => formatCurrencyWhole(value, currencyCode);

  const answer = (() => {
    if (result === null) {
      return { value: t("common.emptyValue"), detail: t("tools.goal.empty") };
    }
    if (result === "never") {
      return { value: t("common.emptyValue"), detail: t("tools.goal.never") };
    }
    if (result.months === 0) {
      return { value: t("tools.goal.already"), detail: undefined };
    }
    const today = todayLocalIso();
    return {
      value: formatLoanLengthLabel(result.months / 12),
      detail: t("tools.goal.detail", {
        date: formatDisplayDate(
          addMonthsClamped(today, result.months, parseIsoDate(today).getDate())
        ),
        interest: money(result.interest),
      }),
    };
  })();
  const monthsSooner =
    result && result !== "never" && boosted && boosted !== "never"
      ? result.months - boosted.months
      : 0;

  return (
    <ToolPage title={t("tools.goal.title")} onBack={onBack}>
      <ToolResult
        label={t("tools.goal.result")}
        value={answer.value}
        detail={answer.detail}
      />
      <ToolCard>
        <ToolFieldRow>
          <ToolField
            label={t("tools.goal.target")}
            value={target}
            onChange={setTarget}
            prefix={symbol}
            money
          />
          <ToolField
            label={t("tools.goal.saved")}
            value={saved}
            onChange={setSaved}
            prefix={symbol}
            money
          />
        </ToolFieldRow>
        <ToolFieldRow>
          <ToolField
            label={t("tools.goal.contribution")}
            value={contribution}
            onChange={setContribution}
            prefix={symbol}
            money
          />
          <ToolField label={t("tools.rate")} value={rate} onChange={setRate} suffix="%" />
        </ToolFieldRow>
        <FrequencySelector
          value={frequency}
          onChange={setFrequency}
          accessibilityLabel={t("tools.goal.frequency")}
        />
      </ToolCard>
      {monthsSooner > 0 ? (
        <ToolNote
          text={t("tools.goal.boost", {
            amount: money(more),
            time: formatLoanLengthLabel(monthsSooner / 12),
          })}
        />
      ) : null}
    </ToolPage>
  );
};
