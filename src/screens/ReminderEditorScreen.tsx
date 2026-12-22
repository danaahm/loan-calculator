import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Ionicons } from "@expo/vector-icons";
import {
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
  type ScrollViewInstance,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DatePickerField } from "../components/DatePickerField";
import { FrequencySelector } from "../components/FrequencySelector";
import { PickerField } from "../components/PickerField";
import { ScreenHeader } from "../components/ScreenHeader";
import { SegmentedOptions } from "../components/SegmentedOptions";
import {
  LoanChips,
  ToolButton,
  ToolCard,
  ToolField,
  ToolFieldRow,
} from "../components/ToolKit";
import { notificationUnavailableHint } from "../notifications/reminderNotifications";
import { useTranslation } from "../i18n/LocaleProvider";
import { useTheme } from "../theme/ThemeProvider";
import { type ThemeColors } from "../theme/tokens";
import { type RepaymentFrequency, type SavedLoanProfile } from "../types/loan";
import {
  MONTHLY_ANCHORS,
  NOTIFY_LEAD_PRESETS,
  REMINDER_DISCLAIMER,
  formatLeadLabel,
  leadKey,
  type LoanReminder,
  type MonthlyAnchor,
  type NotifyLead,
} from "../types/reminder";
import { formatDisplayDate, parseIsoDate } from "../utils/dateIso";
import {
  formatCurrency,
  formatFrequencyInline,
  getAvailableCurrencies,
  getCurrencySymbol,
} from "../utils/format";
import {
  formatGroupedNumberValue,
  formatGroupedNumberValueOrBlank,
  formatNumberForInput,
  formatNumberForInputOrBlank,
  parseNumberInput,
} from "../utils/numberInput";
import {
  calculateRepaymentAfterInterestOnly,
  createEmptyReminder,
  draftFromSavedProfile,
} from "../utils/reminderMath";
import { normalizeCustomDates } from "../utils/reminderSchedule";

interface ReminderEditorScreenProps {
  /** Not saved yet, though a saved loan may already have filled it in. */
  isNew: boolean;
  /** Read once: give the page a `key` to start it on another reminder. */
  initialReminder: LoanReminder;
  /** Loans the reminder can be filled in from. */
  savedProfiles: SavedLoanProfile[];
  notificationsSupported: boolean;
  onBack: () => void;
  onSave: (reminder: LoanReminder) => void;
  onRequestEnableNotifications: () => Promise<boolean>;
}

const parseAmount = (value: string): number => {
  const parsed = parseNumberInput(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return 0;
  }
  return parsed;
};

const toRecurringAmount = (
  amountText: string,
  frequency: RepaymentFrequency
) => ({ amount: parseAmount(amountText), frequency });

/** The details most loans do without, each on a line that opens when tapped. */
type OptionKey =
  | "fee"
  | "extra"
  | "offset"
  | "interestOnly"
  | "finalDate"
  | "dates"
  | "notes";

/** What stopped the reminder being saved, and the field to put right. */
interface Problem {
  field: "name" | "original" | "rate" | "repayment" | "nextDate" | "finalDate" | "interestOnly";
  message: string;
}

const useStyles = () => {
  const { colors } = useTheme();
  return useMemo(() => createStyles(colors), [colors]);
};

const Chip = ({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) => {
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      hitSlop={4}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      style={[styles.chip, selected && styles.chipSelected]}
    >
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </Pressable>
  );
};

interface OptionRowProps {
  label: string;
  /** What is set, or `null` to offer adding it. */
  value: string | null;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}

const OptionRow = ({ label, value, open, onToggle, children }: OptionRowProps) => {
  const styles = useStyles();
  const { colors } = useTheme();
  const t = useTranslation();
  const shown = value ?? t("common.add");
  return (
    <View style={styles.option}>
      <Pressable
        onPress={onToggle}
        style={styles.optionHead}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${shown}`}
        accessibilityState={{ expanded: open }}
      >
        <Text style={styles.optionLabel}>{label}</Text>
        <Text
          style={[styles.optionValue, value == null && styles.optionAdd]}
          numberOfLines={1}
        >
          {shown}
        </Text>
        <Ionicons
          name={open ? "chevron-up" : "chevron-down"}
          size={18}
          color={colors.textMuted}
        />
      </Pressable>
      {open ? <View style={styles.optionBody}>{children}</View> : null}
    </View>
  );
};

export const ReminderEditorScreen = ({
  isNew,
  initialReminder,
  savedProfiles,
  notificationsSupported,
  onBack,
  onSave,
  onRequestEnableNotifications,
}: ReminderEditorScreenProps) => {
  const { colors } = useTheme();
  const styles = useStyles();
  const t = useTranslation();
  const insets = useSafeAreaInsets();
  const [name, setName] = useState(initialReminder.name);
  const [linkedProfileId, setLinkedProfileId] = useState<string | null>(
    initialReminder.linkedProfileId ?? null
  );
  const [currencyCode, setCurrencyCode] = useState(initialReminder.currencyCode);
  const [originalAmount, setOriginalAmount] = useState(
    formatGroupedNumberValueOrBlank(initialReminder.originalAmount)
  );
  // What is already paid is kept as its own figure, so correcting the original
  // amount moves what is still owing with it.
  const [alreadyPaid, setAlreadyPaid] = useState(
    Math.max(0, initialReminder.originalAmount - initialReminder.remainingBalance)
  );
  const [remainingBalance, setRemainingBalance] = useState(
    formatGroupedNumberValueOrBlank(initialReminder.remainingBalance)
  );
  const [interestRate, setInterestRate] = useState(
    formatNumberForInputOrBlank(initialReminder.annualInterestRatePercent)
  );
  const [repaymentAmount, setRepaymentAmount] = useState(
    formatGroupedNumberValueOrBlank(initialReminder.repaymentAmount)
  );
  const [repaymentFrequency, setRepaymentFrequency] = useState(
    initialReminder.repaymentFrequency
  );
  const [monthlyAnchor, setMonthlyAnchor] = useState<MonthlyAnchor>(
    initialReminder.monthlyAnchor
  );
  const [nextPaymentIso, setNextPaymentIso] = useState(
    initialReminder.nextPaymentDate
  );
  const [accountFee, setAccountFee] = useState(
    formatGroupedNumberValueOrBlank(initialReminder.accountFee)
  );
  const [accountFeeFrequency, setAccountFeeFrequency] = useState(
    initialReminder.accountFeeFrequency
  );
  const [customUpcomingDates, setCustomUpcomingDates] = useState(
    initialReminder.customUpcomingDates
  );
  const [finalPaymentDate, setFinalPaymentDate] = useState<string | null>(
    initialReminder.finalPaymentDate
  );
  const [interestOnlyUntil, setInterestOnlyUntil] = useState<string | null>(
    initialReminder.interestOnlyUntil
  );
  const [offsetBalance, setOffsetBalance] = useState(
    formatGroupedNumberValueOrBlank(initialReminder.offsetBalance)
  );
  const [offsetDepositAmount, setOffsetDepositAmount] = useState(
    formatGroupedNumberValueOrBlank(initialReminder.offsetDeposit.amount)
  );
  const [offsetDepositFrequency, setOffsetDepositFrequency] = useState(
    initialReminder.offsetDeposit.frequency
  );
  const [extraAmount, setExtraAmount] = useState(
    formatGroupedNumberValueOrBlank(initialReminder.extraRepayment.amount)
  );
  const [extraFrequency, setExtraFrequency] = useState(
    initialReminder.extraRepayment.frequency
  );
  const [notes, setNotes] = useState(initialReminder.notes);
  const [notificationsEnabled, setNotificationsEnabled] = useState(
    initialReminder.notificationsEnabled
  );
  const [notifyLeads, setNotifyLeads] = useState<NotifyLead[]>(
    initialReminder.notifyLeads
  );
  const alertsOn = notificationsSupported && notificationsEnabled;
  const [openOptions, setOpenOptions] = useState<OptionKey[]>([]);
  // Mistakes show once saving has been tried, then update as they are put right.
  const [attempted, setAttempted] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const cardTops = useRef({ repayments: 0, optional: 0 });

  const currencyOptions = useMemo(
    () => getAvailableCurrencies().map(({ code, label }) => ({ value: code, label })),
    []
  );
  // The loan it was opened with comes first, so the chosen chip is in view.
  const orderedProfiles = useMemo(() => {
    const isFirst = (profile: SavedLoanProfile) =>
      profile.id === initialReminder.linkedProfileId;
    return [...savedProfiles].sort(
      (left, right) => Number(isFirst(right)) - Number(isFirst(left))
    );
  }, [savedProfiles, initialReminder.linkedProfileId]);

  const moneySymbol = useMemo(() => getCurrencySymbol(currencyCode), [currencyCode]);
  // The field below is the repayment before any dated change; a rate change
  // that set its own repayment overrides it from that change's date on.
  const latestDatedRepayment = [...(initialReminder.rateChanges ?? [])]
    .filter((change) => change.repaymentAmount != null)
    .sort((left, right) => left.effectiveDate.localeCompare(right.effectiveDate))
    .pop();

  const applyProfile = (profile: SavedLoanProfile) => {
    // Tapping the loan already chosen would only undo what was typed since.
    if (profile.id === linkedProfileId) {
      return;
    }
    const previous = savedProfiles.find((item) => item.id === linkedProfileId);
    const draft = draftFromSavedProfile(profile, {
      ...initialReminder,
      // A name of the user's own stays; one taken from the last loan does not.
      name: name.trim() === previous?.name ? "" : name.trim(),
    });
    setLinkedProfileId(profile.id);
    setName(draft.name);
    setCurrencyCode(draft.currencyCode);
    setOriginalAmount(formatGroupedNumberValue(draft.originalAmount));
    setAlreadyPaid(0);
    setRemainingBalance(formatGroupedNumberValue(draft.remainingBalance));
    setInterestRate(formatNumberForInput(draft.annualInterestRatePercent));
    setRepaymentAmount(formatGroupedNumberValue(draft.repaymentAmount));
    setRepaymentFrequency(draft.repaymentFrequency);
    setAccountFee(formatGroupedNumberValueOrBlank(draft.accountFee));
    setAccountFeeFrequency(draft.accountFeeFrequency);
    setFinalPaymentDate(draft.finalPaymentDate);
    setInterestOnlyUntil(draft.interestOnlyUntil);
    setOffsetBalance(formatGroupedNumberValueOrBlank(draft.offsetBalance));
    setOffsetDepositAmount(
      formatGroupedNumberValueOrBlank(draft.offsetDeposit.amount)
    );
    setOffsetDepositFrequency(draft.offsetDeposit.frequency);
    setExtraAmount(formatGroupedNumberValueOrBlank(draft.extraRepayment.amount));
    setExtraFrequency(draft.extraRepayment.frequency);
  };

  const clearLinkedProfile = () => {
    setLinkedProfileId(null);
    // A saved reminder keeps its figures: they track a real balance by now.
    if (!linkedProfileId || !isNew) {
      return;
    }
    const empty = createEmptyReminder();
    setName("");
    setCurrencyCode(empty.currencyCode);
    setOriginalAmount("");
    setAlreadyPaid(0);
    setRemainingBalance("");
    setInterestRate("");
    setRepaymentAmount("");
    setRepaymentFrequency(empty.repaymentFrequency);
    setMonthlyAnchor(empty.monthlyAnchor);
    setAccountFee("");
    setAccountFeeFrequency(empty.accountFeeFrequency);
    setFinalPaymentDate(null);
    setInterestOnlyUntil(null);
    setOffsetBalance("");
    setOffsetDepositAmount("");
    setOffsetDepositFrequency(empty.offsetDeposit.frequency);
    setExtraAmount("");
    setExtraFrequency(empty.extraRepayment.frequency);
  };

  const onChangeOriginal = (value: string) => {
    setOriginalAmount(value);
    setRemainingBalance(
      value ? formatGroupedNumberValue(Math.max(0, parseAmount(value) - alreadyPaid)) : ""
    );
  };

  const onChangeRemaining = (value: string) => {
    setRemainingBalance(value);
    setAlreadyPaid(Math.max(0, parseAmount(originalAmount) - parseAmount(value)));
  };

  const toggleLead = (lead: NotifyLead) => {
    const key = leadKey(lead);
    const exists = notifyLeads.some((item) => leadKey(item) === key);
    if (exists) {
      const next = notifyLeads.filter((item) => leadKey(item) !== key);
      setNotifyLeads(next.length > 0 ? next : [lead]);
      return;
    }
    setNotifyLeads([...notifyLeads, lead]);
  };

  const addCustomDate = (iso: string) => {
    setCustomUpcomingDates(normalizeCustomDates([...customUpcomingDates, iso]));
  };

  const toggleOption = (option: OptionKey) => {
    setOpenOptions((open) =>
      open.includes(option) ? open.filter((item) => item !== option) : [...open, option]
    );
  };

  const handleNotificationToggle = async (enabled: boolean) => {
    const allowed = enabled && (await onRequestEnableNotifications());
    setNotificationsEnabled(allowed);
    setNotice(enabled && !allowed ? t("editor.notificationsOff") : null);
  };

  /** The reminder exactly as the form describes it, before validation. */
  const formReminder = (): LoanReminder => {
    const remaining = parseAmount(remainingBalance);
    const now = new Date().toISOString();
    return {
      ...initialReminder,
      name: name.trim(),
      linkedProfileId: linkedProfileId || null,
      currencyCode: currencyCode.trim().toUpperCase() || "AUD",
      originalAmount: parseAmount(originalAmount),
      remainingBalance: remaining,
      annualInterestRatePercent: parseNumberInput(interestRate),
      repaymentAmount: parseAmount(repaymentAmount),
      repaymentFrequency,
      monthlyAnchor: repaymentFrequency === "monthly" ? monthlyAnchor : "onDate",
      paymentDayOfMonth: parseIsoDate(nextPaymentIso).getDate(),
      nextPaymentDate: nextPaymentIso,
      customUpcomingDates: normalizeCustomDates(
        customUpcomingDates.filter((date) => date > nextPaymentIso)
      ),
      accountFee: parseAmount(accountFee),
      accountFeeFrequency,
      finalPaymentDate,
      interestOnlyUntil,
      offsetBalance: parseAmount(offsetBalance),
      offsetDeposit: toRecurringAmount(offsetDepositAmount, offsetDepositFrequency),
      extraRepayment: toRecurringAmount(extraAmount, extraFrequency),
      notificationsEnabled: alertsOn,
      notifyLeads: notifyLeads.length > 0 ? notifyLeads : NOTIFY_LEAD_PRESETS.slice(1, 2),
      notes: notes.trim(),
      rateChanges: initialReminder.rateChanges ?? [],
      status: remaining <= 0.005 ? "completed" : initialReminder.status === "archived"
        ? "archived"
        : "active",
      updatedAt: now,
      createdAt: initialReminder.createdAt || now,
    };
  };

  // Fills the repayment field; it stays editable for the lender's own figure.
  const workOutRepaymentAfterInterestOnly = () => {
    const draft = formReminder();
    const repayment = Number.isFinite(draft.annualInterestRatePercent)
      ? calculateRepaymentAfterInterestOnly({ ...draft, status: "active" })
      : null;
    if (repayment == null || repayment <= 0) {
      setNotice(t("editor.workOutUnavailable"));
      return;
    }
    setRepaymentAmount(formatGroupedNumberValue(repayment));
    setNotice(null);
  };

  // It could not be worked out from these; once one changes, that is old news.
  useEffect(() => {
    setNotice(null);
  }, [remainingBalance, interestRate, finalPaymentDate, interestOnlyUntil]);

  const findProblem = (): Problem | null => {
    const rate = parseNumberInput(interestRate);
    if (!name.trim()) {
      return { field: "name", message: t("editor.errorName") };
    }
    if (parseAmount(originalAmount) <= 0) {
      return { field: "original", message: t("editor.errorOriginal") };
    }
    if (!Number.isFinite(rate) || rate < 0) {
      return { field: "rate", message: t("editor.errorRate") };
    }
    if (parseAmount(repaymentAmount) <= 0) {
      return { field: "repayment", message: t("editor.errorRepayment") };
    }
    if (!nextPaymentIso) {
      return { field: "nextDate", message: t("editor.errorDate") };
    }
    if (finalPaymentDate && finalPaymentDate < nextPaymentIso) {
      return { field: "finalDate", message: t("editor.errorFinalDate") };
    }
    if (interestOnlyUntil && finalPaymentDate && interestOnlyUntil >= finalPaymentDate) {
      return { field: "interestOnly", message: t("editor.errorInterestOnlyEnd") };
    }
    return null;
  };

  const problem = attempted ? findProblem() : null;
  const invalid = problem?.field;
  const error = problem?.message ?? notice;

  const submit = () => {
    const found = findProblem();
    if (!found) {
      onSave(formReminder());
      return;
    }
    setAttempted(true);
    setNotice(null);
    const { field } = found;
    let top = 0;
    if (field === "repayment" || field === "nextDate") {
      top = cardTops.current.repayments;
    } else if (field === "finalDate" || field === "interestOnly") {
      top = cardTops.current.optional;
      setOpenOptions((open) => (open.includes(field) ? open : [...open, field]));
    }
    scrollRef.current?.scrollTo({ y: Math.max(0, top - 8), animated: true });
  };

  // Hides the footer while typing: a phone keyboard leaves no room for both.
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const shown = Keyboard.addListener("keyboardDidShow", () => setTyping(true));
    const hidden = Keyboard.addListener("keyboardDidHide", () => setTyping(false));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);

  const paid = parseAmount(originalAmount) - parseAmount(remainingBalance);
  const recurring = (amount: string, frequency: RepaymentFrequency) =>
    parseAmount(amount) > 0
      ? t("compare.amountPerFrequency", {
          amount: formatCurrency(parseAmount(amount), currencyCode),
          frequency: formatFrequencyInline(frequency),
        })
      : null;
  const offsetSummary =
    [
      parseAmount(offsetBalance) > 0
        ? formatCurrency(parseAmount(offsetBalance), currencyCode)
        : null,
      parseAmount(offsetDepositAmount) > 0
        ? `+${recurring(offsetDepositAmount, offsetDepositFrequency)}`
        : null,
    ]
      .filter(Boolean)
      .join(" ") || null;
  const datesSummary =
    customUpcomingDates.length > 0
      ? formatDisplayDate(customUpcomingDates[0]) +
        (customUpcomingDates.length > 1 ? ` +${customUpcomingDates.length - 1}` : "")
      : null;

  const optionRow = (option: OptionKey, label: string, value: string | null) => ({
    label,
    value,
    open: openOptions.includes(option),
    onToggle: () => toggleOption(option),
  });

  const removeButton = (onPress: () => void) => (
    <Pressable onPress={onPress} hitSlop={8} accessibilityRole="button" style={styles.textLink}>
      <Text style={styles.removeText}>{t("common.remove")}</Text>
    </Pressable>
  );

  return (
    <View style={styles.page}>
      <ScreenHeader
        title={isNew ? t("editor.titleNew") : t("editor.titleEdit")}
        onBack={onBack}
        style={styles.header}
      />
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets
        style={styles.flex}
      >
        {orderedProfiles.length > 0 ? (
          <View style={styles.source}>
            <Text style={styles.label}>{t("editor.linkProfileLabel")}</Text>
            <LoanChips
              profiles={orderedProfiles}
              selectedId={linkedProfileId}
              onSelect={(profile) =>
                profile ? applyProfile(profile) : clearLinkedProfile()
              }
            />
          </View>
        ) : null}

        <ToolCard>
          <Text style={styles.cardTitle}>{t("editor.sectionLoan")}</Text>
          <ToolField
            text
            label={t("editor.name")}
            value={name}
            onChange={setName}
            placeholder={t("editor.namePlaceholder")}
            invalid={invalid === "name"}
          />
          <ToolFieldRow>
            <ToolField
              money
              label={t("editor.originalAmount")}
              prefix={moneySymbol}
              value={originalAmount}
              onChange={onChangeOriginal}
              invalid={invalid === "original"}
            />
            <ToolField
              money
              label={t("editor.remainingBalance")}
              prefix={moneySymbol}
              value={remainingBalance}
              onChange={onChangeRemaining}
            />
          </ToolFieldRow>
          {paid > 0 ? (
            <Text style={styles.hint}>
              {t("editor.alreadyPaid", { amount: formatCurrency(paid, currencyCode) })}
            </Text>
          ) : null}
          <ToolFieldRow>
            <ToolField
              label={t("editor.annualRate")}
              suffix="%"
              value={interestRate}
              onChange={setInterestRate}
              placeholder="0"
              invalid={invalid === "rate"}
            />
            <View style={styles.half}>
              <PickerField
                label={t("loanForm.currency")}
                title={t("loanForm.selectCurrency")}
                searchLabel={t("loanForm.currencySearchPlaceholder")}
                options={currencyOptions}
                value={currencyCode}
                onChange={setCurrencyCode}
              />
            </View>
          </ToolFieldRow>
        </ToolCard>

        <View
          onLayout={(event) => {
            cardTops.current.repayments = event.nativeEvent.layout.y;
          }}
        >
          <ToolCard>
            <Text style={styles.cardTitle}>{t("editor.sectionRepayments")}</Text>
            <ToolFieldRow>
              <ToolField
                money
                label={t("editor.repaymentEachCycle")}
                prefix={moneySymbol}
                value={repaymentAmount}
                onChange={setRepaymentAmount}
                invalid={invalid === "repayment"}
              />
              <View style={styles.half}>
                <Text style={styles.label} numberOfLines={1}>
                  {t("editor.nextRepaymentDate")}
                </Text>
                <DatePickerField
                  label={t("editor.nextRepaymentDate")}
                  value={nextPaymentIso}
                  onChange={setNextPaymentIso}
                  invalid={invalid === "nextDate"}
                />
              </View>
            </ToolFieldRow>
            {interestOnlyUntil ? (
              <Text style={styles.hint}>{t("editor.repaymentAfterInterestOnlyHint")}</Text>
            ) : null}
            {interestOnlyUntil && finalPaymentDate ? (
              <Pressable
                onPress={workOutRepaymentAfterInterestOnly}
                hitSlop={8}
                style={styles.textLink}
                accessibilityRole="button"
              >
                <Text style={styles.linkText}>{t("editor.workOutRepayment")}</Text>
              </Pressable>
            ) : null}
            {latestDatedRepayment?.repaymentAmount != null ? (
              <Text style={styles.hint}>
                {t("editor.repaymentOverridden", {
                  date: formatDisplayDate(latestDatedRepayment.effectiveDate),
                  amount: formatCurrency(latestDatedRepayment.repaymentAmount, currencyCode),
                })}
              </Text>
            ) : null}
            <FrequencySelector
              value={repaymentFrequency}
              onChange={setRepaymentFrequency}
              accessibilityLabel={t("editor.repaymentFrequency")}
            />
            {repaymentFrequency === "monthly" ? (
              <View>
                <Text style={styles.label}>{t("editor.monthlyTiming")}</Text>
                <SegmentedOptions
                  options={MONTHLY_ANCHORS.map((anchor) => ({
                    value: anchor,
                    label: t(`editor.timing.${anchor}`),
                  }))}
                  value={monthlyAnchor}
                  onChange={setMonthlyAnchor}
                  accessibilityLabel={t("editor.monthlyTiming")}
                  equalWidths
                />
              </View>
            ) : null}
          </ToolCard>
        </View>

        <ToolCard>
          <View style={styles.switchRow}>
            <Text style={[styles.cardTitle, styles.flex]}>
              {t("editor.enableNotifications")}
            </Text>
            <Switch
              value={alertsOn}
              onValueChange={(value) => {
                handleNotificationToggle(value).catch(() => {});
              }}
              disabled={!notificationsSupported}
              trackColor={{ false: colors.switchTrackOff, true: colors.switchTrackOn }}
              thumbColor={colors.switchThumb}
              accessibilityLabel={t("editor.enableNotifications")}
            />
          </View>
          {!notificationsSupported ? (
            <Text style={styles.hint}>{notificationUnavailableHint()}</Text>
          ) : null}
          {alertsOn ? (
            <View style={styles.chipWrap}>
              {NOTIFY_LEAD_PRESETS.map((lead) => (
                <Chip
                  key={leadKey(lead)}
                  label={formatLeadLabel(lead)}
                  selected={notifyLeads.some((item) => leadKey(item) === leadKey(lead))}
                  onPress={() => toggleLead(lead)}
                />
              ))}
            </View>
          ) : null}
        </ToolCard>

        <View
          onLayout={(event) => {
            cardTops.current.optional = event.nativeEvent.layout.y;
          }}
        >
          <ToolCard>
            <View>
              <Text style={styles.cardTitle}>{t("editor.sectionOptional")}</Text>
              <Text style={[styles.hint, styles.cardHint]}>
                {t("editor.sectionOptionalHint")}
              </Text>
            </View>
            <View>
              <OptionRow
                {...optionRow("fee", t("editor.accountFee"), recurring(accountFee, accountFeeFrequency))}
              >
                <ToolField
                  money
                  label={t("editor.amount")}
                  prefix={moneySymbol}
                  value={accountFee}
                  onChange={setAccountFee}
                  placeholder="0"
                />
                <FrequencySelector
                  value={accountFeeFrequency}
                  onChange={setAccountFeeFrequency}
                  accessibilityLabel={t("editor.feeFrequency")}
                />
              </OptionRow>

              <OptionRow
                {...optionRow("extra", t("editor.extraRepayment"), recurring(extraAmount, extraFrequency))}
              >
                <ToolField
                  money
                  label={t("editor.amount")}
                  prefix={moneySymbol}
                  value={extraAmount}
                  onChange={setExtraAmount}
                  placeholder="0"
                />
                <FrequencySelector
                  value={extraFrequency}
                  onChange={setExtraFrequency}
                  accessibilityLabel={t("editor.extraRepayment")}
                />
                <Text style={styles.hint}>{t("editor.extraRepaymentHint")}</Text>
              </OptionRow>

              <OptionRow {...optionRow("offset", t("profileTag.offset"), offsetSummary)}>
                <ToolFieldRow>
                  <ToolField
                    money
                    label={t("editor.offsetBalance")}
                    prefix={moneySymbol}
                    value={offsetBalance}
                    onChange={setOffsetBalance}
                    placeholder="0"
                  />
                  <ToolField
                    money
                    label={t("editor.offsetDeposit")}
                    prefix={moneySymbol}
                    value={offsetDepositAmount}
                    onChange={setOffsetDepositAmount}
                    placeholder="0"
                  />
                </ToolFieldRow>
                {parseAmount(offsetDepositAmount) > 0 ? (
                  <FrequencySelector
                    value={offsetDepositFrequency}
                    onChange={setOffsetDepositFrequency}
                    accessibilityLabel={t("editor.offsetDeposit")}
                  />
                ) : null}
                <Text style={styles.hint}>{t("editor.offsetBalanceHint")}</Text>
              </OptionRow>

              <OptionRow
                {...optionRow(
                  "interestOnly",
                  t("editor.interestOnlyUntil"),
                  interestOnlyUntil ? formatDisplayDate(interestOnlyUntil) : null
                )}
              >
                <DatePickerField
                  value={interestOnlyUntil}
                  onChange={setInterestOnlyUntil}
                  placeholderKey="editor.interestOnlyPlaceholder"
                  invalid={invalid === "interestOnly"}
                />
                {interestOnlyUntil ? removeButton(() => setInterestOnlyUntil(null)) : null}
                <Text style={styles.hint}>{t("editor.interestOnlyHint")}</Text>
              </OptionRow>

              <OptionRow
                {...optionRow(
                  "finalDate",
                  t("editor.finalRepaymentDate"),
                  finalPaymentDate ? formatDisplayDate(finalPaymentDate) : null
                )}
              >
                <DatePickerField
                  value={finalPaymentDate}
                  onChange={setFinalPaymentDate}
                  placeholderKey="editor.finalDatePlaceholder"
                  invalid={invalid === "finalDate"}
                />
                {finalPaymentDate ? removeButton(() => setFinalPaymentDate(null)) : null}
                <Text style={styles.hint}>{t("editor.finalDateHint")}</Text>
              </OptionRow>

              <OptionRow {...optionRow("dates", t("editor.extraDates"), datesSummary)}>
                {customUpcomingDates.map((date) => (
                  <View key={date} style={styles.dateRow}>
                    <Text style={styles.dateText}>{formatDisplayDate(date)}</Text>
                    {removeButton(() =>
                      setCustomUpcomingDates(
                        customUpcomingDates.filter((item) => item !== date)
                      )
                    )}
                  </View>
                ))}
                <DatePickerField
                  value={null}
                  placeholderKey="editor.addAnotherDate"
                  onChange={addCustomDate}
                />
              </OptionRow>

              <OptionRow {...optionRow("notes", t("editor.notes"), notes.trim() || null)}>
                <ToolField
                  text
                  label={t("editor.notes")}
                  value={notes}
                  onChange={setNotes}
                  placeholder={t("editor.notesPlaceholder")}
                />
              </OptionRow>
            </View>
          </ToolCard>
        </View>

        <Text style={styles.disclaimer}>{REMINDER_DISCLAIMER()}</Text>
      </ScrollView>

      {typing ? null : (
        <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
          {error ? (
            <Text style={styles.error} accessibilityLiveRegion="polite">
              {error}
            </Text>
          ) : null}
          <ToolButton label={t("editor.save")} onPress={submit} />
        </View>
      )}
    </View>
  );
};

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    page: {
      flex: 1,
      backgroundColor: colors.page,
    },
    flex: {
      flex: 1,
    },
    half: {
      flex: 1,
      minWidth: 0,
    },
    header: {
      marginHorizontal: 16,
      marginTop: 8,
    },
    scroll: {
      padding: 16,
      paddingTop: 8,
      gap: 12,
    },
    source: {
      gap: 2,
    },
    cardTitle: {
      fontSize: 16,
      fontWeight: "800",
      color: colors.text,
    },
    cardHint: {
      marginTop: 4,
    },
    // The same as a ToolField's label, for the fields that are not one.
    label: {
      marginBottom: 6,
      fontSize: 14,
      fontWeight: "600",
      color: colors.textSecondary,
    },
    hint: {
      fontSize: 13,
      lineHeight: 18,
      color: colors.textMuted,
    },
    textLink: {
      alignSelf: "flex-start",
    },
    linkText: {
      fontSize: 14,
      fontWeight: "700",
      color: colors.accentTextStrong,
    },
    removeText: {
      fontSize: 14,
      fontWeight: "700",
      color: colors.danger,
    },
    chipWrap: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
    },
    chip: {
      borderWidth: 1,
      borderRadius: 999,
      paddingVertical: 8,
      paddingHorizontal: 12,
      borderColor: colors.borderStrong,
      backgroundColor: colors.inputBg,
    },
    chipSelected: {
      borderColor: colors.primary,
      backgroundColor: colors.primarySoft,
    },
    chipText: {
      fontSize: 13,
      fontWeight: "600",
      color: colors.textSecondary,
    },
    chipTextSelected: {
      fontWeight: "700",
      color: colors.accentTextDeep,
    },
    switchRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
    },
    option: {
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    optionHead: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      minHeight: 48,
      paddingVertical: 8,
    },
    optionLabel: {
      flexShrink: 0,
      maxWidth: "60%",
      fontSize: 15,
      fontWeight: "600",
      color: colors.text,
    },
    optionValue: {
      flex: 1,
      textAlign: "right",
      fontSize: 14,
      fontWeight: "700",
      color: colors.textSecondary,
    },
    optionAdd: {
      color: colors.accentTextStrong,
    },
    optionBody: {
      gap: 12,
      paddingBottom: 14,
    },
    dateRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    dateText: {
      fontSize: 15,
      fontWeight: "600",
      color: colors.text,
    },
    disclaimer: {
      paddingHorizontal: 4,
      fontSize: 12,
      lineHeight: 17,
      color: colors.textMuted,
    },
    footer: {
      gap: 8,
      paddingHorizontal: 16,
      paddingTop: 12,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      backgroundColor: colors.card,
    },
    error: {
      fontSize: 14,
      lineHeight: 19,
      fontWeight: "600",
      color: colors.errorText,
    },
  });
