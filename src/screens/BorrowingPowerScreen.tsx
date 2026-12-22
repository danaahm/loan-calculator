import { useMemo, useState } from "react";

import { FrequencySelector } from "../components/FrequencySelector";
import {
  ToolButton,
  ToolCard,
  ToolField,
  ToolFieldRow,
  ToolNote,
  ToolPage,
  ToolResult,
  fieldNumber,
} from "../components/ToolKit";
import { useTranslation } from "../i18n/LocaleProvider";
import { type LoanInput, type RepaymentFrequency } from "../types/loan";
import { formatCurrencyWhole, formatPercent, getCurrencySymbol } from "../utils/format";
import { emptyInput } from "../utils/loanDrafts";
import { calculateBorrowingPower } from "../utils/loanTools";

/**
 * Lenders test whether a borrower could still pay if rates rose. Three points
 * is the buffer Australian banks are required to use.
 */
const RATE_BUFFER_PERCENT = 3;

interface BorrowingPowerScreenProps {
  currencyCode: string;
  onBack: () => void;
  onStartLoan: (input: LoanInput) => void;
}

export const BorrowingPowerScreen = ({
  currencyCode,
  onBack,
  onStartLoan,
}: BorrowingPowerScreenProps) => {
  const t = useTranslation();
  const [repayment, setRepayment] = useState("");
  const [frequency, setFrequency] = useState<RepaymentFrequency>("monthly");
  const [rate, setRate] = useState("6");
  const [years, setYears] = useState("30");

  const ratePercent = fieldNumber(rate);
  const terms = useMemo(
    () => ({
      repayment: fieldNumber(repayment),
      frequency,
      ratePercent,
      years: Math.min(100, fieldNumber(years)),
    }),
    [frequency, ratePercent, repayment, years]
  );
  const power = calculateBorrowingPower(terms);
  const bufferedRate = ratePercent + RATE_BUFFER_PERCENT;
  const buffered = calculateBorrowingPower({ ...terms, ratePercent: bufferedRate });
  const money = (value: number) => formatCurrencyWhole(value, currencyCode);

  return (
    <ToolPage title={t("tools.borrow.title")} onBack={onBack}>
      <ToolResult
        label={t("tools.borrow.result")}
        value={power ? money(power.amount) : t("common.emptyValue")}
        detail={
          power
            ? t("tools.borrow.detail", {
                interest: money(power.totalInterest),
                total: money(power.totalRepaid),
              })
            : t("tools.borrow.empty")
        }
      />
      <ToolCard>
        <ToolField
          label={t("tools.borrow.repayment")}
          value={repayment}
          onChange={setRepayment}
          prefix={getCurrencySymbol(currencyCode)}
          money
        />
        <FrequencySelector
          value={frequency}
          onChange={setFrequency}
          accessibilityLabel={t("loanForm.repaymentFrequency")}
        />
        <ToolFieldRow>
          <ToolField label={t("tools.rate")} value={rate} onChange={setRate} suffix="%" />
          <ToolField label={t("tools.years")} value={years} onChange={setYears} />
        </ToolFieldRow>
      </ToolCard>
      {buffered ? (
        <ToolNote
          text={t("tools.borrow.buffer", {
            rate: formatPercent(bufferedRate),
            amount: money(buffered.amount),
          })}
        />
      ) : null}
      {power ? (
        <ToolButton
          label={t("tools.borrow.open")}
          onPress={() =>
            onStartLoan({
              ...emptyInput(currencyCode),
              amountBorrowed: Math.round(power.amount),
              annualInterestRatePercent: ratePercent,
              repaymentFrequency: frequency,
              loanLengthYears: terms.years,
            })
          }
        />
      ) : null}
    </ToolPage>
  );
};
