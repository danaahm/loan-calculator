import { useMemo, useState } from "react";

import { FrequencySelector } from "../components/FrequencySelector";
import { IncomeBorrowing } from "../components/IncomeBorrowing";
import { SegmentedOptions } from "../components/SegmentedOptions";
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
import { type LoansOverview } from "../utils/loanOverview";
import { calculateBorrowingPower } from "../utils/loanTools";

/**
 * Lenders test whether a borrower could still pay if rates rose. Three points
 * is the buffer Australian banks are required to use.
 */
const RATE_BUFFER_PERCENT = 3;

interface BorrowingPowerScreenProps {
  currencyCode: string;
  trackedLoans: LoansOverview[];
  onBack: () => void;
  onStartLoan: (input: LoanInput) => void;
}

/** Borrowing power two ways: from an income, or from a repayment. */
export const BorrowingPowerScreen = ({
  currencyCode,
  trackedLoans,
  onBack,
  onStartLoan,
}: BorrowingPowerScreenProps) => {
  const t = useTranslation();
  const [mode, setMode] = useState<"income" | "repayment">("income");
  return (
    <ToolPage title={t("tools.borrow.title")} onBack={onBack}>
      <SegmentedOptions
        equalWidths
        options={[
          { value: "income", label: t("tools.borrow.fromIncome") },
          { value: "repayment", label: t("tools.borrow.fromRepayment") },
        ]}
        value={mode}
        onChange={setMode}
        accessibilityLabel={t("tools.borrow.mode")}
      />
      {mode === "income" ? (
        <IncomeBorrowing
          currencyCode={currencyCode}
          trackedLoans={trackedLoans}
          onStartLoan={onStartLoan}
        />
      ) : (
        <RepaymentBorrowing currencyCode={currencyCode} onStartLoan={onStartLoan} />
      )}
    </ToolPage>
  );
};

const RepaymentBorrowing = ({
  currencyCode,
  onStartLoan,
}: Pick<BorrowingPowerScreenProps, "currencyCode" | "onStartLoan">) => {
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
    <>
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
    </>
  );
};
