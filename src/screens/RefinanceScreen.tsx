import { useState } from "react";

import {
  LoanChips,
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
import { type SavedLoanProfile } from "../types/loan";
import { type LoanReminder } from "../types/reminder";
import { todayLocalIso } from "../utils/dateIso";
import {
  formatCurrencyWhole,
  formatLoanLengthLabel,
  getCurrencySymbol,
} from "../utils/format";
import { calculateRefinance, refinanceStart } from "../utils/loanTools";
import {
  formatGroupedNumberValueOrBlank,
  formatNumberForInputOrBlank,
} from "../utils/numberInput";

interface RefinanceScreenProps {
  profiles: SavedLoanProfile[];
  reminders: LoanReminder[];
  currencyCode: string;
  onBack: () => void;
}

export const RefinanceScreen = ({
  profiles,
  reminders,
  currencyCode: defaultCurrencyCode,
  onBack,
}: RefinanceScreenProps) => {
  const t = useTranslation();

  const fieldsFor = (profile: SavedLoanProfile | null) => {
    if (!profile) {
      return { balance: "", currentRate: "", yearsLeft: "" };
    }
    const start = refinanceStart(profile, reminders, todayLocalIso());
    return {
      balance: formatGroupedNumberValueOrBlank(start.balance, 2),
      currentRate: formatNumberForInputOrBlank(start.currentRatePercent),
      yearsLeft: formatNumberForInputOrBlank(start.yearsLeft, 1),
    };
  };

  const [profile, setProfile] = useState<SavedLoanProfile | null>(profiles[0] ?? null);
  const [current, setCurrent] = useState(() => fieldsFor(profile));
  const [newRate, setNewRate] = useState("");
  // Follows the years left until it is typed over: the fair comparison.
  const [newYears, setNewYears] = useState<string | null>(null);
  const [switchCost, setSwitchCost] = useState("");

  const currencyCode = profile?.input.currencyCode ?? defaultCurrencyCode;
  const symbol = getCurrencySymbol(currencyCode);
  const money = (value: number) => formatCurrencyWhole(value, currencyCode);

  const yearsLeft = Math.min(100, fieldNumber(current.yearsLeft));
  const yearsAfter = Math.min(100, fieldNumber(newYears ?? "")) || yearsLeft;
  const result =
    newRate.length > 0
      ? calculateRefinance({
          balance: fieldNumber(current.balance),
          currentRatePercent: fieldNumber(current.currentRate),
          yearsLeft,
          newRatePercent: fieldNumber(newRate),
          newYears: yearsAfter,
          switchCost: fieldNumber(switchCost),
        })
      : null;
  const saves = result !== null && result.lifetimeSaving > 0;
  const lowerRepayment = result !== null && result.newRepayment < result.currentRepayment;

  const breakEven = (() => {
    if (!result) {
      return t("tools.refinance.empty");
    }
    if (result.breakEvenMonths === null) {
      return t("tools.refinance.neverBreaksEven");
    }
    return fieldNumber(switchCost) > 0
      ? t("tools.refinance.breakEven", {
          time: formatLoanLengthLabel(result.breakEvenMonths / 12),
        })
      : t("tools.refinance.noCost");
  })();

  return (
    <ToolPage title={t("tools.refinance.title")} onBack={onBack}>
      <LoanChips
        profiles={profiles}
        selectedId={profile?.id ?? null}
        onSelect={(next) => {
          setProfile(next);
          setCurrent(fieldsFor(next));
          setNewYears(null);
        }}
      />
      <ToolResult
        label={t(
          result && !saves ? "tools.refinance.resultCosts" : "tools.refinance.resultSaves"
        )}
        value={result ? money(Math.abs(result.lifetimeSaving)) : t("common.emptyValue")}
        detail={breakEven}
      />
      {result && !saves && lowerRepayment ? (
        <ToolNote text={t("tools.refinance.lowerButDearer")} warning />
      ) : null}
      <ToolCard>
        <ToolField
          label={t("tools.refinance.balance")}
          value={current.balance}
          onChange={(balance) => setCurrent((fields) => ({ ...fields, balance }))}
          prefix={symbol}
          money
        />
        <ToolFieldRow>
          <ToolField
            label={t("tools.refinance.currentRate")}
            value={current.currentRate}
            onChange={(currentRate) => setCurrent((fields) => ({ ...fields, currentRate }))}
            suffix="%"
          />
          <ToolField
            label={t("tools.refinance.yearsLeft")}
            value={current.yearsLeft}
            onChange={(value) => setCurrent((fields) => ({ ...fields, yearsLeft: value }))}
          />
        </ToolFieldRow>
        <ToolFieldRow>
          <ToolField
            label={t("tools.refinance.newRate")}
            value={newRate}
            onChange={setNewRate}
            suffix="%"
          />
          <ToolField
            label={t("tools.refinance.newYears")}
            value={newYears ?? current.yearsLeft}
            onChange={setNewYears}
          />
        </ToolFieldRow>
        <ToolField
          label={t("tools.refinance.switchCost")}
          value={switchCost}
          onChange={setSwitchCost}
          prefix={symbol}
          money
        />
      </ToolCard>
      {result ? (
        <ToolComparison
          columns={[t("tools.refinance.now"), t("tools.refinance.after")]}
          rows={[
            {
              label: t("tools.monthlyRepayment"),
              values: [money(result.currentRepayment), money(result.newRepayment)],
            },
            {
              label: t("tools.refinance.interestLeft"),
              values: [money(result.currentInterest), money(result.newInterest)],
            },
          ]}
        />
      ) : null}
    </ToolPage>
  );
};
