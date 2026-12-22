import { type ComponentRef, useEffect, useMemo, useRef, useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { StatusBar } from "expo-status-bar";
import {
  ActivityIndicator,
  Alert,
  AppState,
  FlatList,
  Image,
  Keyboard,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { GestureHandlerRootView, ScrollView } from "react-native-gesture-handler";
import {
  SafeAreaProvider,
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

import { AmortizationGrid } from "./src/components/AmortizationGrid";
import { BalanceComparisonChart } from "./src/components/BalanceComparisonChart";
import { FormDialog } from "./src/components/FormDialog";
import { LiveRepaymentCard } from "./src/components/LiveRepaymentCard";
import {
  FloatingTabBar,
  floatingTabBarSpace,
} from "./src/components/FloatingTabBar";
import { LoanForm } from "./src/components/LoanForm";
import { LoanStartChooser } from "./src/components/LoanStartChooser";
import { LoanTypeIcon, LoanTypePicker } from "./src/components/LoanType";
import { PieBreakdownChart } from "./src/components/PieBreakdownChart";
import { ScreenHeader } from "./src/components/ScreenHeader";
import { SwipeBackView } from "./src/components/SwipeBackView";
import { BasicCalculatorScreen } from "./src/screens/BasicCalculatorScreen";
import { BorrowingPowerScreen } from "./src/screens/BorrowingPowerScreen";
import { CompareProfilesScreen } from "./src/screens/CompareProfilesScreen";
import { ExtraRepaymentScreen } from "./src/screens/ExtraRepaymentScreen";
import { HomeScreen } from "./src/screens/HomeScreen";
import { PayoffPlanScreen } from "./src/screens/PayoffPlanScreen";
import { RefinanceScreen } from "./src/screens/RefinanceScreen";
import { ReminderDetailScreen } from "./src/screens/ReminderDetailScreen";
import { ReminderEditorScreen } from "./src/screens/ReminderEditorScreen";
import { RemindersScreen } from "./src/screens/RemindersScreen";
import { SavingsGoalScreen } from "./src/screens/SavingsGoalScreen";
import { SettingsScreen } from "./src/screens/SettingsScreen";
import { ToolsScreen, type ToolId } from "./src/screens/ToolsScreen";
import {
  clearLoanInput,
  loadAppSettings,
  loadLoanInput,
  loadLoanReminders,
  loadProfileEdits,
  loadSavedLoanProfiles,
  patchAppSettings,
  saveLoanInput,
  saveLoanReminders,
  saveProfileEdits,
  saveSavedLoanProfiles,
  takeUnreadableStoredData,
} from "./src/storage/localState";
import { LocaleProvider, useLocale } from "./src/i18n/LocaleProvider";
import { setActiveLanguage } from "./src/i18n/translate";
import {
  DueThresholdsProvider,
  useDueThresholds,
} from "./src/settings/DueThresholdsProvider";
import { strongestDueTone } from "./src/utils/dueTone";
import { ThemeProvider, useTheme } from "./src/theme/ThemeProvider";
import { type ThemeColors } from "./src/theme/tokens";
import {
  type LoanCalculationResult,
  type LoanCategory,
  type LoanInput,
  type RepaymentFrequency,
  type SavedLoanProfile,
} from "./src/types/loan";
import { type LoanReminder } from "./src/types/reminder";
import { type DateFormatSetting } from "./src/types/dateFormat";
import { DEFAULT_APP_SETTINGS, type AppSettings } from "./src/types/settings";
import {
  NO_DRAFTS,
  clearDraft,
  emptyInput,
  isBlankLoan,
  keepDraft,
  loanHash,
  restoreDrafts,
  uniqueLoanName,
  type LoanDrafts,
} from "./src/utils/loanDrafts";
import {
  calculateLoan,
  normalizeInput,
  validateLoanInput,
} from "./src/utils/loanMath";
import {
  formatCurrency,
  formatFrequencyInline,
  formatLoanLengthLabel,
  formatPercent,
} from "./src/utils/format";
import {
  buildLoansOverview,
  buildNextRepayments,
  reminderForProfile,
} from "./src/utils/loanOverview";
import { planCurrencies, planDebts } from "./src/utils/payoffPlan";
import { buildSavedProfileCardSummary } from "./src/utils/profileSummary";
import { getAppBuildInfo } from "./src/utils/appInfo";
import { useAppUpdate } from "./src/updates/useAppUpdate";
import { UpdateReadyBanner } from "./src/components/UpdateReadyBanner";
import { setActiveDateFormat } from "./src/utils/dateFormat";
import { todayLocalIso } from "./src/utils/dateIso";
import {
  addRateChange,
  applyBalanceCorrection,
  applyExtraPayment,
  catchUpReminders,
  createEmptyReminder,
  draftFromSavedProfile,
  refreshTermsFromProfile,
  removeRateChange,
  repaymentAsOf,
  setReminderStatus,
  undoLastPayment,
} from "./src/utils/reminderMath";
import { detectCurrencyCode, resolveCurrency, resolveLanguage } from "./src/utils/locale";
import {
  dismissDeliveredReminderNotifications,
  getOsPermissionStatus,
  notificationUnavailableHint,
  openPhoneNotificationSettings,
  refillReminderNotifications,
  reminderNotificationsSupported,
  requestReminderPermissions,
  type OsPermissionStatus,
} from "./src/notifications/reminderNotifications";

type TabScreen = "home" | "calculator" | "tools" | "saved";
type ToolScreen = Exclude<ToolId, "compare">;
type AppScreen =
  | TabScreen
  | ToolScreen
  | "settings"
  | "reminders"
  | "reminder-edit"
  | "reminder-detail"
  | "compare";

/** Stamped into a backup file so a support request can name the build. */
const APP_BUILD = getAppBuildInfo();
/** How long the form has to sit still before the results below it update. */
const AUTO_CALCULATE_DELAY_MS = 600;

const NAV_TABS: {
  id: TabScreen;
  labelKey: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconActive: keyof typeof Ionicons.glyphMap;
}[] = [
  { id: "home", labelKey: "tabs.home", icon: "home-outline", iconActive: "home" },
  { id: "calculator", labelKey: "tabs.loan", icon: "cash-outline", iconActive: "cash" },
  { id: "tools", labelKey: "tabs.tools", icon: "grid-outline", iconActive: "grid" },
  {
    id: "saved",
    labelKey: "tabs.saved",
    icon: "document-text-outline",
    iconActive: "document-text",
  },
];

const REPAYMENT_PERIODS_PER_YEAR: Record<RepaymentFrequency, number> = {
  yearly: 1,
  quarterly: 4,
  monthly: 12,
  fortnightly: 26,
  weekly: 52,
};

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <LocaleProvider>
          <DueThresholdsProvider>
            <AppContent />
          </DueThresholdsProvider>
        </LocaleProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function AppContent() {
  const { colors, isDark } = useTheme();
  const { t, language, defaultCurrencyCode, dateFormat } = useLocale();
  const { thresholds: dueThresholds } = useDueThresholds();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [screen, setScreen] = useState<AppScreen>("home");
  const previousScreenRef = useRef<Exclude<AppScreen, "settings">>("home");
  // The loan the results below the form were worked out from. It follows the
  // form on its own, a moment after typing stops.
  const [input, setInput] = useState<LoanInput>(() => emptyInput("AUD"));
  // What the form was last filled from: a loaded loan, a saved one, or a blank
  // one. Kept apart from `input` because the form refills every field when this
  // changes, and that must never happen while someone is typing.
  const [formSeed, setFormSeed] = useState<LoanInput>(input);
  // The form as it stands right now, published on every parsed change.
  const [draftInput, setDraftInput] = useState<LoanInput>(input);
  // Everything typed but not saved, one slot per loan. The loan on the form is
  // copied into its slot as it changes, so leaving it never loses anything.
  const [drafts, setDrafts] = useState<LoanDrafts>(NO_DRAFTS);
  const draftsRef = useRef(drafts);
  const [result, setResult] = useState<LoanCalculationResult | null>(null);
  const [savedProfiles, setSavedProfiles] = useState<SavedLoanProfile[]>([]);
  const savedProfilesRef = useRef(savedProfiles);
  savedProfilesRef.current = savedProfiles;
  const [reminders, setReminders] = useState<LoanReminder[]>([]);
  const [reminderSettings, setReminderSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [osPermissionStatus, setOsPermissionStatus] =
    useState<OsPermissionStatus>("undetermined");
  const [editingReminder, setEditingReminder] = useState<LoanReminder | null>(null);
  const [detailReminderId, setDetailReminderId] = useState<string | null>(null);
  const [showArchivedReminders, setShowArchivedReminders] = useState(false);
  const [compareSelectMode, setCompareSelectMode] = useState(false);
  const [compareSelection, setCompareSelection] = useState<string[]>([]);
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null);
  const [loanFormMode, setLoanFormMode] = useState<"chooser" | "form">("chooser");
  const [loanPickerVisible, setLoanPickerVisible] = useState(false);
  const [profileName, setProfileName] = useState(() => t("profiles.defaultName"));
  // The name offered for a new loan. Picking a type may replace it, but never a
  // name the user has typed.
  const suggestedNameRef = useRef(profileName);
  const [profileCategory, setProfileCategory] = useState<LoanCategory | undefined>();
  const [saveDialogVisible, setSaveDialogVisible] = useState(false);
  const [renameDialogVisible, setRenameDialogVisible] = useState(false);
  const [renameProfileId, setRenameProfileId] = useState<string | null>(null);
  const [renameProfileName, setRenameProfileName] = useState("");
  const [renameCategory, setRenameCategory] = useState<LoanCategory | undefined>();
  const [lastCalculatedHash, setLastCalculatedHash] = useState("");
  const [snackbarVisible, setSnackbarVisible] = useState(false);
  const [snackbarText, setSnackbarText] = useState("");
  const [loadingState, setLoadingState] = useState(true);
  // Checks Google Play for a newer version once the saved data has loaded.
  const { readyToRestart, restartToUpdate } = useAppUpdate(!loadingState);
  const [updateBannerDismissed, setUpdateBannerDismissed] = useState(false);
  const snackbarTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reminderSettingsRef = useRef(reminderSettings);
  reminderSettingsRef.current = reminderSettings;
  const remindersRef = useRef(reminders);
  remindersRef.current = reminders;
  const editorBackRef = useRef<AppScreen>("reminders");
  const detailBackRef = useRef<AppScreen>("reminders");
  const remindersReturnRef = useRef<TabScreen>("home");
  const notifiedDateFormatRef = useRef<DateFormatSetting | null>(null);
  const insets = useSafeAreaInsets();

  const draftValidation = validateLoanInput(draftInput);
  const draftHash = loanHash(draftInput);
  const draftCalculable = draftValidation.ready && !draftValidation.error;
  // While the form is half-filled or invalid the last results stay on screen,
  // dimmed, rather than vanishing and making the page jump.
  const resultsStale = result !== null && !draftCalculable;
  const selectedProfile =
    savedProfiles.find((item) => item.id === selectedProfileId) ?? null;
  // Edits to a saved loan, or a new loan the user has started (including one
  // restored from the last session).
  const hasUnsavedWork = selectedProfile
    ? draftHash !== loanHash(selectedProfile.input)
    : !isBlankLoan(draftInput);
  // Alerts reach the phone only if the app and the phone both allow them.
  const alertsAvailable =
    reminderNotificationsSupported &&
    reminderSettings.reminderNotificationsEnabled &&
    osPermissionStatus === "granted";
  // A form that cannot be worked out is not saved: it would store a loan
  // different from the one on screen.
  const canSaveLoan = hasUnsavedWork && draftCalculable;
  const minimumMonthlyRepayment = (() => {
    if (!result) {
      return 0;
    }
    const firstPeriod = result.baseline.periodRows[0];
    if (!firstPeriod) {
      return 0;
    }
    const principalAndInterestPerPeriod =
      firstPeriod.principalPaid + firstPeriod.interestPaid;
    const periodsPerYear = REPAYMENT_PERIODS_PER_YEAR[input.repaymentFrequency];
    const monthlyEquivalent = (principalAndInterestPerPeriod * periodsPerYear) / 12;
    return Math.round(monthlyEquivalent * 100) / 100;
  })();
  const extraMonthlyRepayment = (() => {
    if (!result || !input.extraRepayment.enabled) {
      return 0;
    }
    const extraEventsPerYear = REPAYMENT_PERIODS_PER_YEAR[input.extraRepayment.frequency];
    const monthlyEquivalent = (input.extraRepayment.amount * extraEventsPerYear) / 12;
    return Math.round(monthlyEquivalent * 100) / 100;
  })();
  const totalMonthlyPayment = Math.round(
    (minimumMonthlyRepayment + extraMonthlyRepayment) * 100
  ) / 100;
  // Listed only once the repayment actually changes during the loan. Shown as
  // monthly equivalents to match the headline figure above them.
  const repaymentPhaseRows = (() => {
    if (!result || result.repaymentPhases.length < 2) {
      return [];
    }
    const periodsPerYear = REPAYMENT_PERIODS_PER_YEAR[input.repaymentFrequency];
    return result.repaymentPhases.map((phase) => {
      const label = t("repaymentPhases.atRate", {
        when:
          phase.firstPeriod === 1
            ? t("repaymentPhases.fromStart")
            : t("repaymentPhases.after", {
                time: formatLoanLengthLabel((phase.firstPeriod - 1) / periodsPerYear),
              }),
        rate: formatPercent(phase.annualInterestRatePercent),
      });
      return {
        key: phase.firstPeriod,
        label: phase.interestOnly
          ? t("repaymentPhases.interestOnly", { label })
          : label,
        monthlyRepayment:
          Math.round(((phase.repayment * periodsPerYear) / 12) * 100) / 100,
      };
    });
  })();
  const activeReminders = reminders.filter((item) => item.status === "active");
  // The header shows a state, not a count: a number there reads as unread mail
  // and never falls, whereas this clears itself once payments move out of range.
  // Deliberately not memoized: the tone depends on today's date, so a cached
  // value would go stale on an app left open across midnight.
  const dueAlertTone = strongestDueTone(
    activeReminders.map((item) => item.nextPaymentDate),
    dueThresholds
  );
  // Both simulate loans to get their figures, so keep them memoized.
  const nextRepayments = useMemo(() => buildNextRepayments(reminders), [reminders]);
  const loansOverview = useMemo(
    () => buildLoansOverview(reminders, savedProfiles),
    [reminders, savedProfiles]
  );
  const detailReminder =
    reminders.find((item) => item.id === detailReminderId) ?? null;
  const compareLeftProfile =
    savedProfiles.find((item) => item.id === compareSelection[0]) ?? null;
  const compareRightProfile =
    savedProfiles.find((item) => item.id === compareSelection[1]) ?? null;

  const showSnackbar = (text: string) => {
    setSnackbarText(text);
    setSnackbarVisible(true);
    if (snackbarTimeoutRef.current) {
      clearTimeout(snackbarTimeoutRef.current);
    }
    snackbarTimeoutRef.current = setTimeout(() => {
      setSnackbarVisible(false);
    }, 4000);
  };

  const openSaveDialog = () => {
    // Saving stores the calculated loan, so bring it level with the form first
    // in case the last edit is still waiting out the auto-calculate delay.
    flushCalculationRef.current();
    if (selectedProfile) {
      setProfileCategory(selectedProfile.category);
    }
    setSaveDialogVisible(true);
  };

  const suggestName = (category?: LoanCategory) => {
    const name = uniqueLoanName(
      t(category ? `loanType.${category}.name` : "profiles.defaultName"),
      savedProfilesRef.current
    );
    suggestedNameRef.current = name;
    return name;
  };

  const pickSaveCategory = (category: LoanCategory | undefined) => {
    setProfileCategory(category);
    if (!selectedProfileId && profileName === suggestedNameRef.current) {
      setProfileName(suggestName(category));
    }
  };

  const openSettings = () => {
    if (screen !== "settings") {
      previousScreenRef.current = screen;
    }
    setScreen("settings");
  };

  const isTabScreen = (value: AppScreen): value is TabScreen =>
    NAV_TABS.some((tab) => tab.id === value);

  const openReminders = () => {
    if (screen === "reminders") {
      setScreen(remindersReturnRef.current);
      return;
    }
    if (isTabScreen(screen)) {
      remindersReturnRef.current = screen;
    }
    // The list itself shows due/overdue state, so the tray copies are redundant
    // once the user is looking at them.
    dismissDeliveredReminderNotifications(
      remindersRef.current
        .filter((item) => item.status !== "archived")
        .map((item) => item.id)
    ).catch(() => {});
    setScreen("reminders");
  };

  // A refill cancels and re-schedules the whole OS queue, then saves its list.
  // Two at once can interleave, and one started from the reminders in memory
  // just before a restore or a wipe would write the replaced reminders back
  // over the new ones. So every refill waits for the one before it.
  const reminderQueueRef = useRef<Promise<unknown>>(Promise.resolve());
  const queueReminderWork = <T,>(task: () => Promise<T>): Promise<T> => {
    const run = reminderQueueRef.current.then(task);
    reminderQueueRef.current = run.catch(() => {});
    return run;
  };

  const applyReminders = async (refilled: LoanReminder[]) => {
    // Set ahead of the render so the next queued refill already reads it.
    remindersRef.current = refilled;
    setReminders(refilled);
    await saveLoanReminders(refilled);
  };

  /**
   * Pass a function, not a list, from work that is not a direct user action:
   * it is then read when this refill's turn comes, after any reload queued
   * ahead of it has landed.
   */
  const refillAndPersist = (next: LoanReminder[] | (() => LoanReminder[])) =>
    queueReminderWork(async () => {
      const list = typeof next === "function" ? next() : next;
      const settings = reminderSettingsRef.current;
      const refilled = await refillReminderNotifications(list, {
        masterEnabled: settings.reminderNotificationsEnabled,
        notifyHour: settings.defaultNotifyHour,
      });
      await applyReminders(refilled);
      return refilled;
    });

  // Alerts are written when they are scheduled, so the ones already waiting
  // would still arrive in the old language or date format.
  const alertStyle = `${language} ${dateFormat}`;
  const scheduledAlertStyleRef = useRef(alertStyle);
  useEffect(() => {
    if (loadingState || scheduledAlertStyleRef.current === alertStyle) {
      return;
    }
    scheduledAlertStyleRef.current = alertStyle;
    refillAndPersist(() => remindersRef.current).catch(() => {});
  }, [alertStyle, loadingState]);

  const runCatchUp = async () => {
    let summaries: ReturnType<typeof catchUpReminders>["summaries"] = [];
    await refillAndPersist(() => {
      const caught = catchUpReminders(remindersRef.current, todayLocalIso());
      summaries = caught.summaries;
      return caught.reminders;
    });
    if (summaries.length > 0) {
      showSnackbar(
        summaries
          .map((item) =>
            t("catchUp.applied", { count: item.appliedCount, name: item.name })
          )
          .join(" · ")
      );
    }
  };

  /**
   * Reads every screen's state back out of storage. Runs at launch, and again
   * whenever Settings restores a backup or clears the device, so replaced data
   * reaches the rest of the app without the user relaunching it.
   */
  const hydrateFromStorage = async () => {
    // Ids held in memory may not exist in the data being loaded, so anything
    // pointing at a specific loan or reminder is dropped before the new state
    // lands. Without this a restore can leave a detail screen open on a
    // reminder that is no longer there.
    setEditingReminder(null);
    setDetailReminderId(null);
    setSelectedProfileId(null);
    setCompareSelection([]);
    setCompareSelectMode(false);
    // Takes the old loan off the form at once, so it cannot be copied into the
    // drafts while the data replacing it is still being read.
    setLoanFormMode("chooser");

    const [
      savedInput,
      savedEdits,
      loadedProfiles,
      loadedReminders,
      loadedSettings,
    ] =
      await Promise.all([
        loadLoanInput(),
        loadProfileEdits(),
        loadSavedLoanProfiles(),
        loadLoanReminders(),
        loadAppSettings(),
      ]);
    const restored = restoreDrafts(savedInput, savedEdits, loadedProfiles);
    draftsRef.current = restored;
    setDrafts(restored);
    savedProfilesRef.current = loadedProfiles;
    setSavedProfiles(loadedProfiles);
    showOnForm(
      null,
      restored.newLoan ??
        emptyInput(resolveCurrency(loadedSettings))
    );
    // A draft means work in progress: skip straight past the chooser.
    setLoanFormMode(restored.newLoan ? "form" : "chooser");
    setReminderSettings(loadedSettings);
    reminderSettingsRef.current = loadedSettings;
    const osStatus = await getOsPermissionStatus();
    setOsPermissionStatus(osStatus);
    // LocaleProvider applies these too, but on its own read; the notifications
    // scheduled just below must not race it and go out in the phone's own.
    setActiveLanguage(resolveLanguage(loadedSettings.appLanguage));
    setActiveDateFormat(loadedSettings.dateFormat);
    // Queued like any other refill: a settings reload just before this one can
    // start a refill from the reminders being replaced, and this must land
    // after it, not be overwritten by it.
    const summaries = await queueReminderWork(async () => {
      const caught = catchUpReminders(loadedReminders, todayLocalIso());
      const refilled = await refillReminderNotifications(caught.reminders, {
        masterEnabled: loadedSettings.reminderNotificationsEnabled,
        notifyHour: loadedSettings.defaultNotifyHour,
      });
      await applyReminders(refilled);
      return caught.summaries;
    });
    setLoadingState(false);
    const unreadable = takeUnreadableStoredData();
    if (unreadable.length > 0) {
      Alert.alert(
        t("storageRecovery.title"),
        t("storageRecovery.body", {
          items: unreadable.map((kind) => t(`storageRecovery.kinds.${kind}`)).join(", "),
        }),
        [
          { text: t("common.ok"), style: "cancel" },
          { text: t("storageRecovery.openSettings"), onPress: openSettings },
        ]
      );
    }
    if (summaries.length > 0) {
      showSnackbar(
        summaries
          .map((item) =>
            t("catchUp.applied", { count: item.appliedCount, name: item.name })
          )
          .join(" · ")
      );
    }
  };

  useEffect(() => {
    hydrateFromStorage().catch(() => {
      showOnForm(null, emptyInput(detectCurrencyCode()));
      setLoanFormMode("chooser");
      setLoadingState(false);
    });
  }, []);

  // Scheduled notifications carry their due date as text, so a new date format
  // has to rebuild them. The launch refill already used the stored format, so
  // the first value seen after loading is only recorded.
  useEffect(() => {
    if (loadingState) {
      return;
    }
    if (notifiedDateFormatRef.current === null) {
      notifiedDateFormatRef.current = dateFormat;
      return;
    }
    if (notifiedDateFormatRef.current === dateFormat) {
      return;
    }
    notifiedDateFormatRef.current = dateFormat;
    refillAndPersist(() => remindersRef.current).catch(() => {});
  }, [dateFormat, loadingState]);

  // Works the results out from the form once typing pauses. Waiting matters:
  // typing 500000 passes through 5, 50 and 500, each a loan in its own right,
  // and redrawing the charts for every one of them reads as flicker.
  const flushCalculationRef = useRef<() => void>(() => {});
  useEffect(() => {
    if (loadingState || !draftCalculable || draftHash === lastCalculatedHash) {
      return;
    }
    const draft = draftInput;
    const commit = () => {
      flushCalculationRef.current = () => {};
      const normalized = normalizeInput(draft);
      setInput(normalized);
      setResult(calculateLoan(normalized));
      setLastCalculatedHash(loanHash(normalized));
    };
    const timer = setTimeout(commit, AUTO_CALCULATE_DELAY_MS);
    flushCalculationRef.current = () => {
      clearTimeout(timer);
      commit();
    };
    return () => {
      clearTimeout(timer);
      flushCalculationRef.current = () => {};
    };
    // Keyed on the hash: a new draft object holding the same loan is no change.
  }, [draftHash, draftCalculable, lastCalculatedHash, loadingState]);

  // Copies the form into its draft slot once typing pauses. Unlike the results,
  // this does not wait for a complete loan: a half-typed one is worth keeping.
  const keepFormDraftRef = useRef<() => void>(() => {});
  keepFormDraftRef.current = () => {
    if (!loadingState && loanFormMode === "form") {
      applyDrafts(keepDraft(draftsRef.current, selectedProfile, draftInput));
    }
  };
  useEffect(() => {
    const timer = setTimeout(() => keepFormDraftRef.current(), AUTO_CALCULATE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [draftHash, loadingState, loanFormMode, selectedProfileId]);

  // The form is taken down when another screen opens and refills from the seed
  // when it comes back, so the seed has to be what was on it when it left.
  useEffect(() => {
    if (screen !== "calculator") {
      setFormSeed(draftInput);
    }
  }, [screen]);

  // "See full breakdown" scrolls to the results. They may not exist yet when
  // the link is tapped mid-delay, so the scroll waits for their first layout.
  const calculatorScrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const resultsYRef = useRef<number | null>(null);
  const liveCardHeightRef = useRef(0);
  const breakdownScrollPendingRef = useRef(false);
  const scrollToResults = () => {
    const y = resultsYRef.current;
    if (y === null) {
      return false;
    }
    breakdownScrollPendingRef.current = false;
    // Lands the results just under the pinned live card, not behind it.
    calculatorScrollRef.current?.scrollTo({
      y: Math.max(0, y - liveCardHeightRef.current),
      animated: true,
    });
    return true;
  };
  const showBreakdown = () => {
    Keyboard.dismiss();
    flushCalculationRef.current();
    if (!scrollToResults()) {
      breakdownScrollPendingRef.current = true;
    }
  };

  // Closing the keyboard is the clearest sign a number is finished, so the
  // results catch up at once instead of waiting out the delay.
  useEffect(() => {
    const sub = Keyboard.addListener("keyboardDidHide", () => {
      flushCalculationRef.current();
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    return () => {
      if (snackbarTimeoutRef.current) {
        clearTimeout(snackbarTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        getOsPermissionStatus()
          .then(setOsPermissionStatus)
          .catch(() => {});
        runCatchUp().catch(() => {});
      } else {
        // The system may end the app without another word once it is hidden.
        keepFormDraftRef.current();
      }
    });
    return () => sub.remove();
  }, []);

  const persistProfiles = async (profiles: SavedLoanProfile[]) => {
    setSavedProfiles(profiles);
    await saveSavedLoanProfiles(profiles);
  };

  const applyDrafts = (next: LoanDrafts) => {
    const previous = draftsRef.current;
    if (next === previous) {
      return;
    }
    draftsRef.current = next;
    setDrafts(next);
    if (next.newLoan !== previous.newLoan) {
      (next.newLoan ? saveLoanInput(next.newLoan) : clearLoanInput()).catch(() => {});
    }
    if (next.edits !== previous.edits) {
      saveProfileEdits(next.edits).catch(() => {});
    }
  };

  /** Fills the form, and the results under it, with a saved loan or a new one. */
  const showOnForm = (profile: SavedLoanProfile | null, value: LoanInput) => {
    const validation = validateLoanInput(value);
    const calculable = validation.ready && !validation.error;
    // A copy, so the form refills even when it is handed the same loan again.
    const loan = calculable ? normalizeInput(value) : { ...value };
    setInput(loan);
    setFormSeed(loan);
    setDraftInput(loan);
    setResult(calculable ? calculateLoan(loan) : null);
    if (!calculable) {
      resultsYRef.current = null;
    }
    setLastCalculatedHash(loanHash(loan));
    setProfileName(profile?.name ?? suggestName());
    setProfileCategory(profile?.category);
    setSelectedProfileId(profile?.id ?? null);
    setLoanFormMode("form");
  };

  // A form nobody has filled in yet takes on a newly chosen currency. Anything
  // with figures in it keeps its own.
  useEffect(() => {
    if (
      loadingState ||
      selectedProfileId !== null ||
      !isBlankLoan(draftInput) ||
      draftInput.currencyCode === defaultCurrencyCode
    ) {
      return;
    }
    const value = { ...draftInput, currencyCode: defaultCurrencyCode };
    setInput(value);
    setFormSeed(value);
    setDraftInput(value);
    setLastCalculatedHash(loanHash(value));
  }, [defaultCurrencyCode]);

  /** Opens a saved loan, with any changes to it that were never saved. */
  const openProfile = (profile: SavedLoanProfile) => {
    if (profile.id !== selectedProfileId || loanFormMode !== "form") {
      keepFormDraftRef.current();
      showOnForm(profile, draftsRef.current.edits[profile.id] ?? profile.input);
    }
    setScreen("calculator");
  };

  const startNewLoan = (value: LoanInput = emptyInput(defaultCurrencyCode)) => {
    if (selectedProfileId !== null) {
      keepFormDraftRef.current();
    }
    applyDrafts(keepDraft(draftsRef.current, null, value));
    showOnForm(null, value);
    setScreen("calculator");
  };

  /** Puts changed figures on a saved loan as an unsaved edit, and opens it. */
  const editProfileWith = (profile: SavedLoanProfile, value: LoanInput) => {
    keepFormDraftRef.current();
    applyDrafts(keepDraft(draftsRef.current, profile, value));
    showOnForm(profile, value);
    setScreen("calculator");
  };

  const resumeNewLoan = () => {
    if (selectedProfileId !== null || loanFormMode !== "form") {
      keepFormDraftRef.current();
      showOnForm(null, draftsRef.current.newLoan ?? emptyInput(defaultCurrencyCode));
    }
    setScreen("calculator");
  };

  // What "Save first" goes on to do once the save lands. Cleared if the save
  // dialog is cancelled, so the user stays put.
  const afterSaveRef = useRef<(() => void) | null>(null);

  /** Runs a pending "Save first" action. True when there was one. */
  const continueAfterSave = (message: string) => {
    const next = afterSaveRef.current;
    if (!next) {
      return false;
    }
    afterSaveRef.current = null;
    // A snackbar, not the usual saved alert: the user is on their way to
    // something else and asked for that, not for a reminder offer.
    showSnackbar(message);
    next();
    return true;
  };

  const closeSaveDialog = () => {
    afterSaveRef.current = null;
    setSaveDialogVisible(false);
  };

  /**
   * Opening a saved loan never costs the user anything, so it never asks.
   * There is one slot for a new loan though, so starting another asks first.
   */
  const requestNewLoan = (value?: LoanInput) => {
    const start = () => startNewLoan(value);
    keepFormDraftRef.current();
    const existing = draftsRef.current.newLoan;
    if (!existing) {
      start();
      return;
    }
    const onForm =
      screen === "calculator" && selectedProfileId === null && loanFormMode === "form";
    const body =
      existing.amountBorrowed > 0
        ? t("drafts.startBody", {
            amount: formatCurrency(existing.amountBorrowed, existing.currencyCode),
          })
        : t("drafts.startBodyNoAmount");
    // Android shows three buttons at most.
    Alert.alert(t("drafts.startTitle"), body, [
      { text: t("common.cancel"), style: "cancel" },
      { text: t("drafts.replace"), style: "destructive", onPress: start },
      ...(!onForm
        ? [{ text: t("drafts.resume"), onPress: resumeNewLoan }]
        : canSaveLoan
          ? [
              {
                text: t("drafts.saveFirst"),
                onPress: () => {
                  afterSaveRef.current = start;
                  openSaveDialog();
                },
              },
            ]
          : []),
    ]);
  };

  const confirmDiscardDraft = () => {
    const profile = selectedProfile;
    Alert.alert(
      t(profile ? "drafts.discardEditsTitle" : "drafts.discardNewTitle"),
      profile
        ? t("drafts.discardEditsBody", { name: profile.name })
        : t("drafts.discardNewBody"),
      [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("drafts.discard"),
          style: "destructive",
          onPress: () => {
            if (profile) {
              applyDrafts(clearDraft(draftsRef.current, profile.id));
              showOnForm(profile, profile.input);
            } else {
              startNewLoan();
            }
          },
        },
      ]
    );
  };

  const saveCurrentProfile = async (asNew: boolean) => {
    const name = profileName.trim();
    if (!name) {
      Alert.alert(t("profiles.nameRequired"), t("profiles.nameRequiredBody"));
      return;
    }

    const now = new Date().toISOString();
    if (selectedProfileId && !asNew) {
      const updated = savedProfiles.map((profile) =>
        profile.id === selectedProfileId
          ? { ...profile, name, category: profileCategory, input, updatedAt: now }
          : profile
      );
      await persistProfiles(updated);
      applyDrafts(clearDraft(draftsRef.current, selectedProfileId));
      setSaveDialogVisible(false);
      if (continueAfterSave(t("profiles.updatedBody"))) {
        return;
      }
      Alert.alert(t("profiles.updated"), t("profiles.updatedBody"), [
        { text: t("common.ok") },
        {
          text: t(
            reminderForProfile(remindersRef.current, selectedProfileId)
              ? "profiles.openReminder"
              : "profiles.createReminder"
          ),
          onPress: () => {
            const profile = updated.find((item) => item.id === selectedProfileId);
            if (profile) {
              openReminderFromProfile(profile);
            }
          },
        },
      ]);
      return;
    }

    const newProfile: SavedLoanProfile = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name,
      category: profileCategory,
      input,
      createdAt: now,
      updatedAt: now,
    };
    await persistProfiles([newProfile, ...savedProfiles]);
    // The changes went into the new loan, so the one they were made to goes
    // back to how it was saved.
    applyDrafts(clearDraft(draftsRef.current, selectedProfileId));
    setSelectedProfileId(newProfile.id);
    setSaveDialogVisible(false);
    if (continueAfterSave(t("profiles.savedBody"))) {
      return;
    }
    Alert.alert(t("profiles.saved"), t("profiles.savedBody"), [
      { text: t("common.ok") },
      {
        text: t("profiles.createReminder"),
        onPress: () => openReminderFromProfile(newProfile),
      },
    ]);
  };

  const deleteProfile = async (id: string) => {
    const updated = savedProfiles.filter((profile) => profile.id !== id);
    await persistProfiles(updated);
    applyDrafts(clearDraft(draftsRef.current, id));
    if (selectedProfileId === id) {
      const { newLoan } = draftsRef.current;
      showOnForm(null, newLoan ?? emptyInput(defaultCurrencyCode));
      setLoanFormMode(newLoan ? "form" : "chooser");
    }
  };

  const confirmDeleteProfile = (profile: SavedLoanProfile) => {
    Alert.alert(
      t("profiles.deleteTitle"),
      t("profiles.deleteBody", { name: profile.name }),
      [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("common.delete"),
        style: "destructive",
        onPress: () => {
          deleteProfile(profile.id).catch(() => {});
        },
      },
    ]);
  };

  const openRenameDialog = (profile: SavedLoanProfile) => {
    setRenameProfileId(profile.id);
    setRenameProfileName(profile.name);
    setRenameCategory(profile.category);
    setRenameDialogVisible(true);
  };

  const saveRenamedProfile = async () => {
    if (!renameProfileId) {
      return;
    }
    const trimmed = renameProfileName.trim();
    if (!trimmed) {
      Alert.alert(t("profiles.nameRequired"), t("profiles.nameRequiredBody"));
      return;
    }
    const now = new Date().toISOString();
    const updated = savedProfiles.map((profile) =>
      profile.id === renameProfileId
        ? { ...profile, name: trimmed, category: renameCategory, updatedAt: now }
        : profile
    );
    await persistProfiles(updated);
    if (selectedProfileId === renameProfileId) {
      setProfileName(trimmed);
      setProfileCategory(renameCategory);
    }
    setRenameDialogVisible(false);
    setRenameProfileId(null);
  };

  const moveProfile = async (id: string, direction: "up" | "down") => {
    const index = savedProfiles.findIndex((profile) => profile.id === id);
    if (index < 0) {
      return;
    }
    const nextIndex = direction === "up" ? index - 1 : index + 1;
    if (nextIndex < 0 || nextIndex >= savedProfiles.length) {
      return;
    }
    const clone = [...savedProfiles];
    const temp = clone[index];
    clone[index] = clone[nextIndex];
    clone[nextIndex] = temp;
    await persistProfiles(clone);
  };

  const openReminderEditor = (reminder: LoanReminder, backScreen: AppScreen = "reminders") => {
    editorBackRef.current = backScreen;
    setEditingReminder(reminder);
    setScreen("reminder-edit");
  };

  /**
   * Opens the loan's reminder, or starts one. Never a second for the same loan:
   * Home would count its repayments twice.
   */
  const openReminderFromProfile = (profile: SavedLoanProfile) => {
    const existing = reminderForProfile(remindersRef.current, profile.id);
    if (existing) {
      openReminderDetail(existing, "saved");
      return;
    }
    openReminderEditor(draftFromSavedProfile(profile), "saved");
  };

  const exitCompareSelectMode = () => {
    setCompareSelectMode(false);
    setCompareSelection([]);
  };

  const toggleCompareSelection = (id: string) => {
    setCompareSelection((current) => {
      if (current.includes(id)) {
        return current.filter((item) => item !== id);
      }
      if (current.length >= 2) {
        return current;
      }
      return [...current, id];
    });
  };

  // A tool goes back to wherever it was opened from: Home or the Tools tab.
  const toolReturnRef = useRef<TabScreen>("tools");
  const openTool = (tool: ToolId) => {
    if (tool === "compare") {
      setCompareSelectMode(true);
      setScreen("saved");
      return;
    }
    toolReturnRef.current = isTabScreen(screen) ? screen : "tools";
    setScreen(tool);
  };
  const closeTool = () => setScreen(toolReturnRef.current);

  const openCompareScreen = () => {
    if (compareSelection.length !== 2) {
      return;
    }
    setScreen("compare");
  };

  const openReminderDetail = (reminder: LoanReminder, from: AppScreen = "reminders") => {
    detailBackRef.current = from;
    dismissDeliveredReminderNotifications([reminder.id]).catch(() => {});
    setDetailReminderId(reminder.id);
    setScreen("reminder-detail");
  };

  const enableMasterNotifications = async (): Promise<boolean> => {
    if (!reminderNotificationsSupported) {
      return false;
    }
    const status = await requestReminderPermissions();
    setOsPermissionStatus(status);
    if (status !== "granted") {
      return false;
    }
    const next = await patchAppSettings({ reminderNotificationsEnabled: true });
    setReminderSettings(next);
    reminderSettingsRef.current = next;
    return true;
  };

  const updateReminder = async (nextReminder: LoanReminder) => {
    const current = remindersRef.current;
    const exists = current.some((item) => item.id === nextReminder.id);
    const next = exists
      ? current.map((item) => (item.id === nextReminder.id ? nextReminder : item))
      : [nextReminder, ...current];
    await refillAndPersist(next);
  };

  const toggleReminderNotifications = async (
    reminder: LoanReminder,
    enabled: boolean
  ) => {
    if (enabled) {
      const allowed = await enableMasterNotifications();
      if (!allowed) {
        Alert.alert(
          t("notifications.offTitle"),
          reminderNotificationsSupported
            ? t("notifications.offBodyReminder")
            : notificationUnavailableHint()
        );
        return;
      }
    }
    await updateReminder({
      ...reminder,
      notificationsEnabled: enabled,
      updatedAt: new Date().toISOString(),
    });
  };

  const confirmDeleteReminder = (reminder: LoanReminder) => {
    Alert.alert(
      t("reminders.deleteTitle"),
      t("reminders.deleteBody", { name: reminder.name }),
      [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("common.delete"),
        style: "destructive",
        onPress: () => {
          const next = remindersRef.current.filter((item) => item.id !== reminder.id);
          refillAndPersist(next).catch(() => {});
          if (detailReminderId === reminder.id) {
            setDetailReminderId(null);
            setScreen("reminders");
          }
        },
      },
    ]);
  };

  const archiveReminder = async (reminder: LoanReminder) => {
    await updateReminder(setReminderStatus(reminder, "archived"));
    if (screen === "reminder-detail") {
      setScreen("reminders");
    }
  };

  const handleMasterNotificationToggle = async (enabled: boolean) => {
    if (enabled) {
      const allowed = await enableMasterNotifications();
      if (!allowed) {
        Alert.alert(
          t("notifications.offTitle"),
          reminderNotificationsSupported
            ? t("notifications.offBodyMaster")
            : notificationUnavailableHint()
        );
        return;
      }
      await refillAndPersist(remindersRef.current);
      return;
    }
    const next = await patchAppSettings({ reminderNotificationsEnabled: false });
    setReminderSettings(next);
    reminderSettingsRef.current = next;
    await refillAndPersist(remindersRef.current);
  };

  const handleNotifyHourChange = async (hour: number) => {
    const next = await patchAppSettings({ defaultNotifyHour: hour });
    setReminderSettings(next);
    reminderSettingsRef.current = next;
    await refillAndPersist(remindersRef.current);
  };

  const toggleLiveRepaymentCollapsed = () => {
    const liveRepaymentCollapsed = !reminderSettingsRef.current.liveRepaymentCollapsed;
    // Shown at once; the write only has to land before the app is closed.
    const next = { ...reminderSettingsRef.current, liveRepaymentCollapsed };
    reminderSettingsRef.current = next;
    setReminderSettings(next);
    patchAppSettings({ liveRepaymentCollapsed }).catch(() => {});
  };

  const tabScreen = isTabScreen(screen) ? screen : null;
  // What the floating bar covers. Pages scroll under it and end clear of it.
  const bottomSpace = tabScreen ? floatingTabBarSpace(insets.bottom) : 0;
  const needsPlanDebts = screen === "tools" || screen === "payoff";
  const debtsToPlan = needsPlanDebts
    ? planDebts(savedProfiles, reminders, todayLocalIso())
    : [];
  const unavailableTools: Partial<Record<ToolId, string>> = {
    ...(savedProfiles.length < 2 ? { compare: t("compare.needTwo") } : {}),
    ...(planCurrencies(debtsToPlan).length === 0
      ? { payoff: t("tools.payoff.needTwo") }
      : {}),
  };
  const remindersSectionActive =
    screen === "reminders" || screen === "reminder-edit" || screen === "reminder-detail";

  if (loadingState) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.primary} />
      </SafeAreaView>
    );
  }

  return (
    <GestureHandlerRootView style={styles.container}>
      <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
        <StatusBar style={isDark ? "light" : "dark"} />
        <View style={styles.stickyHeader}>
          <View style={styles.headerRow}>
            <View style={styles.brandRow}>
              <Image source={require("./assets/loan-calculator.png")} style={styles.logo} />
              <Text
                style={styles.heading}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
              >
                Simple Loan Calculator
              </Text>
            </View>
            <View style={styles.headerActions}>
              <Pressable
                onPress={openReminders}
                style={styles.settingsButton}
                accessibilityRole="button"
                accessibilityLabel={
                  dueAlertTone === "urgent"
                    ? t("a11y.repaymentRemindersDueNow")
                    : dueAlertTone === "soon"
                      ? t("a11y.repaymentRemindersDueSoon")
                      : t("a11y.repaymentReminders")
                }
              >
                <Ionicons
                  name={remindersSectionActive ? "notifications" : "notifications-outline"}
                  size={22}
                  color={remindersSectionActive ? colors.accentTextStrong : colors.text}
                />
                {dueAlertTone ? (
                  <View
                    style={[
                      styles.headerDueDot,
                      {
                        backgroundColor:
                          dueAlertTone === "urgent"
                            ? colors.dueDotUrgent
                            : colors.dueDotSoon,
                      },
                    ]}
                  />
                ) : null}
              </Pressable>
              <Pressable
                onPress={openSettings}
                style={styles.settingsButton}
                accessibilityRole="button"
                accessibilityLabel={t("settings.title")}
              >
                <Ionicons
                  name={screen === "settings" ? "settings" : "settings-outline"}
                  size={22}
                  color={screen === "settings" ? colors.accentTextStrong : colors.text}
                />
              </Pressable>
            </View>
          </View>
        </View>

        <View style={styles.screenBody}>
        {screen === "home" ? (
          <HomeScreen
            overview={loansOverview}
            repayments={nextRepayments}
            profiles={savedProfiles}
            draft={drafts.newLoan}
            firstRun={savedProfiles.length === 0 && drafts.newLoan === null}
            canCompare={savedProfiles.length >= 2}
            bottomSpace={bottomSpace}
            onNewLoan={() => requestNewLoan()}
            onCompare={() => openTool("compare")}
            onExtraRepayment={() => openTool("extra")}
            onBorrowingPower={() => openTool("borrow")}
            onResumeDraft={resumeNewLoan}
            onOpenReminders={openReminders}
            onOpenReminder={(reminder) => openReminderDetail(reminder, "home")}
          />
        ) : null}

        {screen === "calculator" && loanFormMode === "chooser" ? (
          <LoanStartChooser
            bottomSpace={bottomSpace}
            savedProfiles={savedProfiles}
            onCreateNew={() => startNewLoan()}
            onSelectProfile={openProfile}
          />
        ) : null}

        {screen === "calculator" && loanFormMode === "form" ? (
          <ScrollView
            ref={calculatorScrollRef}
            style={styles.screenBody}
            contentContainerStyle={[
              styles.scrollContent,
              { paddingBottom: bottomSpace + 24 },
            ]}
            showsVerticalScrollIndicator={false}
            nestedScrollEnabled
            // The live repayment card (the second child) stays pinned to the
            // top once the loan picker above it has scrolled away.
            stickyHeaderIndices={[1]}
          >
            <View>
            <View style={styles.activeLoanRow}>
              <Pressable
                style={styles.loanPickerButton}
                accessibilityRole="button"
                accessibilityLabel={
                  hasUnsavedWork
                    ? `${t("loanPicker.switchLabel")}, ${t(
                        selectedProfileId ? "app.edited" : "app.notSaved"
                      )}`
                    : t("loanPicker.switchLabel")
                }
                onPress={() => setLoanPickerVisible(true)}
              >
                <Text style={styles.loanPickerName} numberOfLines={1}>
                  {selectedProfileId ? profileName : t("app.newLoan")}
                </Text>
                {/* A dot, not a word: the row is too narrow on a phone for a
                    label beside the name, and the filled Save button already
                    says there is something to save. */}
                {hasUnsavedWork ? <View style={styles.unsavedDot} /> : null}
                <Ionicons
                  name="chevron-down"
                  size={16}
                  color={colors.accentTextStrong}
                />
              </Pressable>
              {selectedProfileId && !hasUnsavedWork ? (
                <View
                  style={[styles.saveLoanButton, styles.saveLoanButtonSaved]}
                  accessible
                  accessibilityLabel={t("app.savedState")}
                >
                  <Ionicons name="checkmark" size={16} color={colors.textMuted} />
                  <Text style={styles.saveLoanButtonSavedText}>{t("app.savedState")}</Text>
                </View>
              ) : (
                <Pressable
                  style={[styles.saveLoanButton, !canSaveLoan && styles.buttonDisabled]}
                  accessibilityRole="button"
                  accessibilityLabel={t("common.save")}
                  accessibilityState={{ disabled: !canSaveLoan }}
                  disabled={!canSaveLoan}
                  onPress={openSaveDialog}
                >
                  <Ionicons name="bookmark-outline" size={15} color={colors.textInverse} />
                  <Text style={styles.saveLoanButtonText}>{t("common.save")}</Text>
                </Pressable>
              )}
              <Pressable
                style={styles.newLoanButton}
                accessibilityRole="button"
                accessibilityLabel={t("app.newLoan")}
                onPress={() => requestNewLoan()}
              >
                <Ionicons name="add" size={16} color={colors.accentTextStrong} />
                {/* One word: a longer one squeezes the loan's name out of the row. */}
                <Text style={styles.newLoanButtonText}>{t("app.new")}</Text>
              </Pressable>
            </View>
            {hasUnsavedWork ? (
              <View style={styles.draftHintRow}>
                <Text style={styles.draftHint}>
                  {t(selectedProfile ? "drafts.editedHint" : "drafts.newHint")}
                </Text>
                <Pressable
                  onPress={confirmDiscardDraft}
                  hitSlop={10}
                  accessibilityRole="button"
                >
                  <Text style={styles.draftDiscard}>{t("drafts.discard")}</Text>
                </Pressable>
              </View>
            ) : null}
            </View>

            <View
              style={styles.liveRepaymentWrap}
              onLayout={(event) => {
                liveCardHeightRef.current = event.nativeEvent.layout.height;
              }}
            >
              <LiveRepaymentCard
                input={draftInput}
                collapsed={reminderSettings.liveRepaymentCollapsed}
                onToggleCollapsed={toggleLiveRepaymentCollapsed}
                onShowBreakdown={showBreakdown}
              />
            </View>

            <LoanForm initialValue={formSeed} onDraftChange={setDraftInput} />

            {result ? null : (
              <Text style={styles.resultsPlaceholder}>{t("results.placeholder")}</Text>
            )}

            {result && resultsStale ? (
              <Text style={styles.resultsStaleHint}>{t("results.stale")}</Text>
            ) : null}

            {result ? (
              <View
                style={resultsStale ? styles.resultsStale : null}
                accessibilityHint={resultsStale ? t("results.stale") : undefined}
                onLayout={(event) => {
                  resultsYRef.current = event.nativeEvent.layout.y;
                  if (breakdownScrollPendingRef.current) {
                    scrollToResults();
                  }
                }}
              >
                <View style={styles.minimumRepaymentCard}>
                  <Text style={styles.minimumRepaymentTitle}>
                    {t("results.minimumRepayment")}
                  </Text>
                  <Text style={styles.minimumRepaymentSubtitle}>
                    {result.repaymentPhases[0]?.interestOnly
                      ? t("results.interestOnly")
                      : t("results.principalAndInterest")}
                  </Text>
                  <Text style={styles.minimumRepaymentValue}>
                    {formatCurrency(minimumMonthlyRepayment, input.currencyCode)}
                  </Text>
                  {input.lumpSum.enabled ? (
                    <Text style={styles.minimumRepaymentNote}>
                      {t("results.excludesLumpSum", {
                        amount: formatCurrency(input.lumpSum.amount, input.currencyCode),
                      })}
                    </Text>
                  ) : null}
                  {input.offsetSavings.enabled ? (
                    <Text style={styles.minimumRepaymentNote}>
                      {input.offsetSavings.contribution?.enabled
                        ? t("results.offsetNoteWithDeposits", {
                            amount: formatCurrency(
                              input.offsetSavings.amount,
                              input.currencyCode
                            ),
                            deposit: formatCurrency(
                              input.offsetSavings.contribution.amount,
                              input.currencyCode
                            ),
                            frequency: formatFrequencyInline(
                              input.offsetSavings.contribution.frequency
                            ),
                          })
                        : t("results.offsetNote", {
                            amount: formatCurrency(
                              input.offsetSavings.amount,
                              input.currencyCode
                            ),
                          })}
                    </Text>
                  ) : null}
                  {repaymentPhaseRows.length > 0 ? (
                    <View style={styles.monthlyBreakdownWrap}>
                      <Text style={styles.monthlyBreakdownLabel}>
                        {t("repaymentPhases.title")}
                      </Text>
                      {repaymentPhaseRows.map((row) => (
                        <View key={row.key} style={styles.monthlyBreakdownRow}>
                          <Text style={styles.repaymentPhaseLabel}>{row.label}</Text>
                          <Text style={styles.monthlyBreakdownValue}>
                            {formatCurrency(row.monthlyRepayment, input.currencyCode)}
                          </Text>
                        </View>
                      ))}
                    </View>
                  ) : null}
                  {input.extraRepayment.enabled ? (
                    <View style={styles.monthlyBreakdownWrap}>
                      <View style={styles.monthlyBreakdownRow}>
                        <Text style={styles.monthlyBreakdownLabel}>
                          {t("results.extraMonthly")}
                        </Text>
                        <Text style={styles.monthlyBreakdownValue}>
                          {formatCurrency(extraMonthlyRepayment, input.currencyCode)}
                        </Text>
                      </View>
                      <View style={[styles.monthlyBreakdownRow, styles.monthlyBreakdownTotalRow]}>
                        <Text style={styles.monthlyBreakdownTotalLabel}>
                          {t("results.totalMonthly")}
                        </Text>
                        <Text style={styles.monthlyBreakdownTotalValue}>
                          {formatCurrency(totalMonthlyPayment, input.currencyCode)}
                        </Text>
                      </View>
                    </View>
                  ) : null}
                </View>

                <PieBreakdownChart
                  principal={result.activeSchedule.summary.totalPrincipalPaid}
                  interest={result.activeSchedule.summary.totalInterestPaid}
                  fees={result.activeSchedule.summary.totalFeesPaid}
                  extraRepayment={result.activeSchedule.summary.totalExtraPaid}
                  currencyCode={input.currencyCode}
                  payoffYears={result.activeSchedule.summary.payoffYears}
                />

                <BalanceComparisonChart
                  result={result}
                  repaymentFrequency={input.repaymentFrequency}
                  currencyCode={input.currencyCode}
                  loanLengthYears={input.loanLengthYears}
                />

                <AmortizationGrid
                  rows={result.activeSchedule.yearlyRows}
                  currencyCode={input.currencyCode}
                />
              </View>
            ) : null}
          </ScrollView>
        ) : null}

        {screen === "tools" ? (
          <ToolsScreen
            unavailable={unavailableTools}
            onOpen={openTool}
            bottomSpace={bottomSpace}
          />
        ) : null}

        {screen === "basic" ? (
          <SwipeBackView onBack={closeTool}>
            <ScreenHeader
              title={t("tools.basic.title")}
              onBack={closeTool}
              style={styles.toolHeader}
            />
            <View style={[styles.screenBody, { paddingBottom: insets.bottom }]}>
              <BasicCalculatorScreen />
            </View>
          </SwipeBackView>
        ) : null}

        {screen === "borrow" ? (
          <SwipeBackView onBack={closeTool}>
            <BorrowingPowerScreen
              currencyCode={defaultCurrencyCode}
              trackedLoans={loansOverview}
              onBack={closeTool}
              onStartLoan={requestNewLoan}
            />
          </SwipeBackView>
        ) : null}

        {screen === "extra" ? (
          <SwipeBackView onBack={closeTool}>
            <ExtraRepaymentScreen
              profiles={savedProfiles}
              currencyCode={defaultCurrencyCode}
              onBack={closeTool}
              onApply={editProfileWith}
              onStartLoan={requestNewLoan}
            />
          </SwipeBackView>
        ) : null}

        {screen === "refinance" ? (
          <SwipeBackView onBack={closeTool}>
            <RefinanceScreen
              profiles={savedProfiles}
              reminders={reminders}
              currencyCode={defaultCurrencyCode}
              onBack={closeTool}
            />
          </SwipeBackView>
        ) : null}

        {screen === "payoff" ? (
          <SwipeBackView onBack={closeTool}>
            <PayoffPlanScreen debts={debtsToPlan} onBack={closeTool} />
          </SwipeBackView>
        ) : null}

        {screen === "goal" ? (
          <SwipeBackView onBack={closeTool}>
            <SavingsGoalScreen currencyCode={defaultCurrencyCode} onBack={closeTool} />
          </SwipeBackView>
        ) : null}

        {screen === "settings" ? (
          <SwipeBackView onBack={() => setScreen(previousScreenRef.current)}>
            <SettingsScreen
              onBack={() => setScreen(previousScreenRef.current)}
              reminderNotificationsEnabled={reminderSettings.reminderNotificationsEnabled}
              defaultNotifyHour={reminderSettings.defaultNotifyHour}
              osPermissionStatus={osPermissionStatus}
              notificationsSupported={reminderNotificationsSupported}
              onToggleReminderNotifications={(enabled) => {
                handleMasterNotificationToggle(enabled).catch(() => {});
              }}
              onChangeNotifyHour={(hour) => {
                handleNotifyHourChange(hour).catch(() => {});
              }}
              onOpenPhoneSettings={() => {
                openPhoneNotificationSettings().catch(() => {});
              }}
              buildInfo={APP_BUILD}
              onDataReplaced={hydrateFromStorage}
              onNotify={showSnackbar}
            />
          </SwipeBackView>
        ) : null}

        {screen === "reminders" ? (
          <SwipeBackView onBack={() => setScreen(remindersReturnRef.current)}>
            <RemindersScreen
              reminders={reminders}
              profiles={savedProfiles}
              showArchived={showArchivedReminders}
              onSelectArchived={setShowArchivedReminders}
              notificationsAvailable={alertsAvailable}
              onBack={() => setScreen(remindersReturnRef.current)}
              onAdd={() =>
                openReminderEditor(
                  createEmptyReminder(defaultCurrencyCode),
                  "reminders"
                )
              }
              onOpen={openReminderDetail}
              onToggleNotifications={(reminder, enabled) => {
                toggleReminderNotifications(reminder, enabled).catch(() => {});
              }}
              onArchive={(reminder) => {
                archiveReminder(reminder).catch(() => {});
              }}
              onDelete={confirmDeleteReminder}
            />
          </SwipeBackView>
        ) : null}

        {screen === "reminder-edit" && editingReminder ? (
          <SwipeBackView onBack={() => setScreen(editorBackRef.current)}>
            <ReminderEditorScreen
              key={editingReminder.id}
              isNew={!reminders.some((item) => item.id === editingReminder.id)}
              initialReminder={editingReminder}
              // A loan that already has another reminder is not offered: Home
              // would count its repayments twice.
              savedProfiles={savedProfiles.filter(
                (profile) =>
                  profile.id === editingReminder.linkedProfileId ||
                  !reminderForProfile(
                    reminders.filter((item) => item.id !== editingReminder.id),
                    profile.id
                  )
              )}
              notificationsSupported={reminderNotificationsSupported}
              onBack={() => setScreen(editorBackRef.current)}
              onSave={(reminder) => {
                updateReminder(reminder)
                  .then(() => {
                    setEditingReminder(null);
                    setDetailReminderId(reminder.id);
                    setScreen("reminder-detail");
                  })
                  .catch(() => {});
              }}
              onRequestEnableNotifications={enableMasterNotifications}
            />
          </SwipeBackView>
        ) : null}

        {screen === "reminder-detail" && detailReminder ? (
          <SwipeBackView onBack={() => setScreen(detailBackRef.current)}>
            <ReminderDetailScreen
            reminder={detailReminder}
            linkedProfile={
              savedProfiles.find((item) => item.id === detailReminder.linkedProfileId) ??
              null
            }
            notificationsSupported={reminderNotificationsSupported}
            onBack={() => setScreen(detailBackRef.current)}
            onEdit={() => openReminderEditor(detailReminder, "reminder-detail")}
            onToggleNotifications={(enabled) => {
              toggleReminderNotifications(detailReminder, enabled).catch(() => {});
            }}
            onExtraPayment={(amount) => {
              updateReminder(applyExtraPayment(detailReminder, amount)).catch(() => {});
            }}
            onCorrectBalance={(balance) => {
              updateReminder(applyBalanceCorrection(detailReminder, balance)).catch(() => {});
            }}
            onUndoLast={() => {
              updateReminder(undoLastPayment(detailReminder)).catch(() => {});
            }}
            onAddRateChange={(effectiveDate, rate, repaymentAmount) => {
              updateReminder(
                addRateChange(detailReminder, effectiveDate, rate, repaymentAmount)
              ).catch(() => {});
            }}
            onRemoveRateChange={(id) => {
              updateReminder(removeRateChange(detailReminder, id)).catch(() => {});
            }}
            onArchive={() => {
              archiveReminder(detailReminder).catch(() => {});
            }}
            onUnarchive={() => {
              updateReminder(setReminderStatus(detailReminder, "active")).catch(() => {});
            }}
            onDelete={() => confirmDeleteReminder(detailReminder)}
            onRefreshFromProfile={() => {
              const profile = savedProfiles.find(
                (item) => item.id === detailReminder.linkedProfileId
              );
              if (!profile) {
                Alert.alert(t("profiles.missingTitle"), t("profiles.missingBody"));
                return;
              }
              const refreshed = refreshTermsFromProfile(detailReminder, profile);
              const today = todayLocalIso();
              const previous = repaymentAsOf(detailReminder, today);
              const repayment = repaymentAsOf(refreshed, today);
              updateReminder(refreshed)
                .then(() =>
                  showSnackbar(
                    repayment === previous
                      ? t("detail.refreshed")
                      : t("detail.refreshedRepayment", {
                          amount: formatCurrency(repayment, refreshed.currencyCode),
                          previous: formatCurrency(previous, refreshed.currencyCode),
                        })
                  )
                )
                .catch(() => {});
            }}
          />
          </SwipeBackView>
        ) : null}

        {screen === "compare" && compareLeftProfile && compareRightProfile ? (
          <SwipeBackView
            onBack={() => {
              setScreen("saved");
            }}
          >
            <CompareProfilesScreen
              leftProfile={compareLeftProfile}
              rightProfile={compareRightProfile}
              onBack={() => setScreen("saved")}
              onOpenProfile={(profile) => {
                exitCompareSelectMode();
                openProfile(profile);
              }}
            />
          </SwipeBackView>
        ) : null}

        {screen === "saved" ? (
          <View style={styles.pageContent}>
            <View style={styles.compareBar}>
              {compareSelectMode ? (
                <>
                  <Text style={styles.compareHint}>
                    {compareSelection.length === 2
                      ? t("compare.twoSelected")
                      : t("compare.selectTwo")}
                  </Text>
                  <View style={styles.compareBarActions}>
                    <Pressable
                      style={[
                        styles.compareActionButton,
                        { flex: 1 },
                        compareSelection.length !== 2 && styles.buttonDisabled,
                      ]}
                      onPress={openCompareScreen}
                      disabled={compareSelection.length !== 2}
                    >
                      <Text style={styles.primaryButtonText}>{t("compare.action")}</Text>
                    </Pressable>
                    <Pressable
                      style={[styles.secondaryButton, { flex: 1 }]}
                      onPress={exitCompareSelectMode}
                    >
                      <Text style={styles.secondaryButtonText}>{t("common.cancel")}</Text>
                    </Pressable>
                  </View>
                </>
              ) : (
                <>
                  {/* Only said when the button is disabled, to say why. */}
                  {savedProfiles.length < 2 ? (
                    <Text style={styles.compareHint}>{t("compare.needTwo")}</Text>
                  ) : null}
                  <Pressable
                    style={[
                      styles.compareActionButton,
                      savedProfiles.length < 2 && styles.buttonDisabled,
                    ]}
                    onPress={() => setCompareSelectMode(true)}
                    disabled={savedProfiles.length < 2}
                  >
                    <Text style={styles.primaryButtonText}>{t("compare.action")}</Text>
                  </Pressable>
                </>
              )}
            </View>
            <FlatList
              data={savedProfiles}
              keyExtractor={(item) => item.id}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: bottomSpace + 24 }}
              ListEmptyComponent={
                <Text style={styles.emptyText}>{t("profiles.empty")}</Text>
              }
              renderItem={({ item, index }) => {
                const selectedIndex = compareSelection.indexOf(item.id);
                const selected = selectedIndex >= 0;
                const summary = buildSavedProfileCardSummary(item);
                const reminder = reminderForProfile(reminders, item.id);
                const alertsOn = alertsAvailable && !!reminder?.notificationsEnabled;
                return (
                <Pressable
                  style={[
                    styles.savedCard,
                    selected && styles.savedCardSelected,
                  ]}
                  onPress={() => {
                    if (compareSelectMode) {
                      toggleCompareSelection(item.id);
                      return;
                    }
                    openProfile(item);
                  }}
                  onLongPress={() => {
                    if (!compareSelectMode) {
                      confirmDeleteProfile(item);
                    }
                  }}
                >
                  <View style={styles.savedCardHeader}>
                    <LoanTypeIcon category={item.category} />
                    <View style={styles.savedCardHeading}>
                      <Text style={styles.savedCardTitle}>{item.name}</Text>
                      <Text style={styles.savedCardMeta}>
                        {summary.amountLabel} | {summary.termLabel} |{" "}
                        <Text style={styles.savedCardRate}>{summary.rateLabel}</Text>
                      </Text>
                    </View>
                    {compareSelectMode && selected ? (
                      <Text style={styles.savedCardBadge}>
                        {selectedIndex === 0 ? "A" : "B"}
                      </Text>
                    ) : drafts.edits[item.id] ? (
                      <View style={styles.editedBadge}>
                        <Text style={styles.editedBadgeText}>{t("drafts.editedBadge")}</Text>
                      </View>
                    ) : null}
                    {reminder && !compareSelectMode ? (
                      <Pressable
                        style={[styles.reminderBell, alertsOn && styles.reminderBellOn]}
                        onPress={() => openReminderDetail(reminder, "saved")}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={t(
                          alertsOn ? "profiles.reminderAlertsOn" : "profiles.reminderAlertsOff"
                        )}
                      >
                        <Ionicons
                          name={alertsOn ? "notifications" : "notifications-off-outline"}
                          size={17}
                          color={alertsOn ? colors.accentTextStrong : colors.textMuted}
                        />
                      </Pressable>
                    ) : null}
                  </View>
                  {summary.tags.length > 0 ? (
                    <View
                      style={[
                        styles.savedCardTags,
                        compareSelectMode && styles.savedCardTagsCompare,
                      ]}
                    >
                      {summary.tags.map((tag) => (
                        <View key={tag} style={styles.savedCardTag}>
                          <Text style={styles.savedCardTagText}>{tag}</Text>
                        </View>
                      ))}
                    </View>
                  ) : null}
                  {compareSelectMode ? null : (
                  <View style={styles.savedActionRow}>
                  <Pressable
  style={styles.secondaryButtonSmall}
  onPress={() => {
    moveProfile(item.id, "up").catch(() => {});
  }}
  disabled={index === 0}
>
  <Text style={styles.secondaryButtonSmallText}>↑</Text>
</Pressable>

<Pressable
  style={styles.secondaryButtonSmall}
  onPress={() => {
    moveProfile(item.id, "down").catch(() => {});
  }}
  disabled={index === savedProfiles.length - 1}
>
  <Text style={styles.secondaryButtonSmallText}>↓</Text>
</Pressable>
                    <Pressable
                      style={styles.secondaryButtonSmall}
                      onPress={() => {
                        openRenameDialog(item);
                      }}
                    >
                      <Text style={styles.secondaryButtonSmallText}>{t("common.edit")}</Text>
                    </Pressable>

                    {/* A loan with a reminder has the bell above instead. */}
                    {reminder ? null : (
                      <Pressable
                        style={styles.secondaryButtonSmall}
                        onPress={() => {
                          openReminderFromProfile(item);
                        }}
                      >
                        <Text style={styles.secondaryButtonSmallText}>{t("profiles.remind")}</Text>
                      </Pressable>
                    )}
                    <Pressable
                      style={styles.deleteButtonSmall}
                      onPress={() => {
                        confirmDeleteProfile(item);
                      }}
                    >
                      <Text style={styles.deleteButtonSmallText}>{t("common.delete")}</Text>
                    </Pressable>
                  </View>
                  )}
                </Pressable>
                );
              }}
            />
          </View>
        ) : null}

        {snackbarVisible ? (
          <View style={[styles.snackbarWrap, { bottom: bottomSpace + 12 }]}>
            <Text style={styles.snackbarText}>{snackbarText}</Text>
          </View>
        ) : readyToRestart && !updateBannerDismissed ? (
          <UpdateReadyBanner
            bottom={bottomSpace + 12}
            onRestart={restartToUpdate}
            onLater={() => setUpdateBannerDismissed(true)}
          />
        ) : null}
        </View>

        {tabScreen ? (
          <FloatingTabBar
            tabs={NAV_TABS.map(({ labelKey, ...tab }) => ({ ...tab, label: t(labelKey) }))}
            active={tabScreen}
            bottomInset={insets.bottom}
            onSelect={(tab) => {
              if (tab !== "saved") {
                exitCompareSelectMode();
              }
              setScreen(tab);
            }}
          />
        ) : null}

        <Modal
          visible={loanPickerVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setLoanPickerVisible(false)}
        >
          <Pressable
            style={styles.modalBackdrop}
            onPress={() => setLoanPickerVisible(false)}
          >
            <Pressable style={styles.modalCard} onPress={() => {}}>
              <Text style={styles.modalTitle}>{t("loanPicker.title")}</Text>
              {drafts.newLoan ? (
                <Pressable
                  style={[
                    styles.loanPickerRow,
                    selectedProfileId === null && styles.loanPickerRowCurrent,
                  ]}
                  onPress={() => {
                    setLoanPickerVisible(false);
                    resumeNewLoan();
                  }}
                >
                  <View style={styles.loanPickerRowText}>
                    <Text style={styles.loanPickerRowName} numberOfLines={1}>
                      {t("drafts.unsavedLoan")}
                    </Text>
                    <Text style={styles.loanPickerRowMeta} numberOfLines={1}>
                      {drafts.newLoan.amountBorrowed > 0
                        ? formatCurrency(
                            drafts.newLoan.amountBorrowed,
                            drafts.newLoan.currencyCode
                          )
                        : t("drafts.notFinished")}
                    </Text>
                  </View>
                  <View style={styles.unsavedDot} />
                </Pressable>
              ) : null}
              {savedProfiles.length === 0 ? (
                <Text style={styles.loanPickerEmpty}>{t("loanPicker.empty")}</Text>
              ) : (
                <FlatList
                  style={styles.loanPickerList}
                  data={savedProfiles}
                  keyExtractor={(profile) => profile.id}
                  showsVerticalScrollIndicator={false}
                  renderItem={({ item: profile }) => {
                    const isCurrent = profile.id === selectedProfileId;
                    return (
                      <Pressable
                        style={[
                          styles.loanPickerRow,
                          isCurrent && styles.loanPickerRowCurrent,
                        ]}
                        onPress={() => {
                          setLoanPickerVisible(false);
                          openProfile(profile);
                        }}
                      >
                        <LoanTypeIcon category={profile.category} size={34} />
                        <View style={styles.loanPickerRowText}>
                          <Text style={styles.loanPickerRowName} numberOfLines={1}>
                            {profile.name}
                          </Text>
                          <Text style={styles.loanPickerRowMeta} numberOfLines={1}>
                            {buildSavedProfileCardSummary(profile).headline}
                          </Text>
                        </View>
                        {drafts.edits[profile.id] ? (
                          <View style={styles.unsavedDot} />
                        ) : null}
                        {isCurrent ? (
                          <Ionicons
                            name="checkmark"
                            size={18}
                            color={colors.accentTextStrong}
                          />
                        ) : null}
                      </Pressable>
                    );
                  }}
                />
              )}
              <Pressable
                style={styles.cancelButton}
                onPress={() => setLoanPickerVisible(false)}
              >
                <Text style={styles.cancelButtonText}>{t("common.cancel")}</Text>
              </Pressable>
            </Pressable>
          </Pressable>
        </Modal>

        <FormDialog
          visible={renameDialogVisible}
          title={t("profiles.renameTitle")}
          onClose={() => setRenameDialogVisible(false)}
        >
          <TextInput
            style={styles.saveProfileInput}
            value={renameProfileName}
            onChangeText={setRenameProfileName}
            placeholder={t("profiles.namePlaceholder")}
            placeholderTextColor={colors.textMuted}
          />
          <LoanTypePicker value={renameCategory} onChange={setRenameCategory} />
          <View style={styles.topActionRow}>
            <Pressable
              style={styles.primaryButton}
              onPress={() => {
                saveRenamedProfile().catch(() => {});
              }}
            >
              <Text style={styles.primaryButtonText}>{t("profiles.saveName")}</Text>
            </Pressable>
            <Pressable
              style={styles.secondaryButton}
              onPress={() => setRenameDialogVisible(false)}
            >
              <Text style={styles.secondaryButtonText}>{t("common.cancel")}</Text>
            </Pressable>
          </View>
        </FormDialog>

        <FormDialog
          visible={saveDialogVisible}
          title={t("profiles.saveTitle")}
          onClose={closeSaveDialog}
        >
          <TextInput
            style={styles.saveProfileInput}
            value={profileName}
            onChangeText={setProfileName}
            placeholder={t("profiles.namePlaceholder")}
            placeholderTextColor={colors.textMuted}
          />
          <LoanTypePicker value={profileCategory} onChange={pickSaveCategory} />
          <View style={styles.topActionRow}>
            <Pressable
              style={styles.primaryButton}
              onPress={() => {
                saveCurrentProfile(false).catch(() => {});
              }}
            >
              <Text style={styles.primaryButtonText}>
                {selectedProfileId ? t("profiles.saveProfile") : t("common.save")}
              </Text>
            </Pressable>
            <Pressable
              style={styles.secondaryButton}
              onPress={() => {
                saveCurrentProfile(true).catch(() => {});
              }}
            >
              <Text style={styles.secondaryButtonText}>{t("profiles.saveAsNew")}</Text>
            </Pressable>
          </View>
          <Pressable
            style={styles.cancelButton}
            onPress={closeSaveDialog}
          >
            <Text style={styles.cancelButtonText}>{t("common.cancel")}</Text>
          </Pressable>
        </FormDialog>

      </SafeAreaView>
    </GestureHandlerRootView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.page,
    },
    loadingContainer: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.page,
    },
    screenBody: {
      flex: 1,
    },
    scrollContent: {
      padding: 16,
    },
    activeLoanRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
      marginBottom: 2,
    },
    // Page-coloured, so the form scrolling underneath the pinned card does not
    // show around its rounded corners or in the gap above it.
    liveRepaymentWrap: {
      paddingTop: 8,
      paddingBottom: 12,
      backgroundColor: colors.page,
    },
    loanPickerButton: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingVertical: 8,
      paddingHorizontal: 12,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      backgroundColor: colors.inputBg,
    },
    loanPickerName: {
      flex: 1,
      fontSize: 15,
      fontWeight: "800",
      color: colors.text,
    },
    draftHintRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      marginTop: 6,
      paddingHorizontal: 4,
    },
    draftHint: {
      flex: 1,
      fontSize: 12,
      lineHeight: 16,
      fontWeight: "600",
      color: colors.textMuted,
    },
    draftDiscard: {
      fontSize: 13,
      fontWeight: "700",
      color: colors.danger,
    },
    editedBadge: {
      borderRadius: 999,
      paddingHorizontal: 8,
      paddingVertical: 3,
      backgroundColor: colors.warningBg,
    },
    editedBadgeText: {
      fontSize: 11,
      fontWeight: "700",
      color: colors.warning,
    },
    unsavedDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: colors.dueDotSoon,
    },
    saveLoanButton: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingVertical: 9,
      paddingHorizontal: 10,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.primary,
      backgroundColor: colors.primary,
    },
    saveLoanButtonText: {
      fontWeight: "800",
      color: colors.textInverse,
    },
    saveLoanButtonSaved: {
      borderColor: "transparent",
      backgroundColor: "transparent",
      paddingHorizontal: 4,
    },
    saveLoanButtonSavedText: {
      fontWeight: "700",
      color: colors.textMuted,
    },
    // Outlined, not filled: Save is the action to reach for, and starting a new
    // loan should not be the most inviting thing on the row.
    newLoanButton: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingVertical: 9,
      paddingHorizontal: 10,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      backgroundColor: colors.inputBg,
    },
    newLoanButtonText: {
      fontWeight: "800",
      color: colors.accentTextStrong,
    },
    loanPickerList: {
      maxHeight: 320,
    },
    loanPickerEmpty: {
      color: colors.textMuted,
      fontWeight: "600",
      paddingVertical: 8,
    },
    loanPickerRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      paddingVertical: 10,
      paddingHorizontal: 12,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.inputBg,
      marginBottom: 8,
    },
    loanPickerRowCurrent: {
      borderColor: colors.accentTextStrong,
    },
    loanPickerRowText: {
      flex: 1,
    },
    loanPickerRowName: {
      fontSize: 15,
      fontWeight: "800",
      color: colors.text,
    },
    loanPickerRowMeta: {
      marginTop: 2,
      fontWeight: "600",
      color: colors.textMuted,
    },
    // No bottom padding: the list scrolls under the floating tab bar.
    pageContent: {
      flex: 1,
      paddingHorizontal: 16,
      paddingTop: 16,
    },
    toolHeader: {
      paddingHorizontal: 16,
    },
    stickyHeader: {
      marginHorizontal: 0,
      marginTop: 0,
      paddingHorizontal: 16,
      paddingTop: 10,
      paddingBottom: 12,
      backgroundColor: colors.header,
      borderBottomWidth: 1,
      borderBottomColor: colors.headerBorder,
    },
    headerRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
    },
    settingsButton: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: "center",
      justifyContent: "center",
      position: "relative",
    },
    headerActions: {
      flexDirection: "row",
      alignItems: "center",
    },
    headerDueDot: {
      position: "absolute",
      // Sits over the bell's top-right, where the old count badge was centred.
      top: 6,
      right: 4,
      width: 12,
      height: 12,
      borderRadius: 6,
      // Ringed in the header fill so the dot stays readable where it overlaps
      // the bell glyph rather than blending into the icon strokes. React Native
      // draws the border inside the box, leaving an 8px core.
      borderWidth: 2,
      borderColor: colors.header,
    },
    resultsPlaceholder: {
      marginTop: 4,
      paddingHorizontal: 8,
      textAlign: "center",
      fontSize: 13,
      lineHeight: 18,
      fontWeight: "600",
      color: colors.textMuted,
    },
    resultsStaleHint: {
      marginBottom: 8,
      paddingHorizontal: 4,
      fontSize: 13,
      fontWeight: "700",
      color: colors.textMuted,
    },
    resultsStale: {
      opacity: 0.4,
    },
    brandRow: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      minWidth: 0,
    },
    logo: {
      width: 40,
      height: 40,
      borderRadius: 10,
      overflow: "hidden",
      marginLeft: 10,
    },
    heading: {
      flexShrink: 1,
      fontSize: 17,
      fontWeight: "800",
      color: colors.text,
    },
    minimumRepaymentCard: {
      backgroundColor: colors.card,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.cardBorder,
      padding: 14,
      marginBottom: 12,
    },
    minimumRepaymentTitle: {
      color: colors.accentText,
      fontWeight: "800",
      fontSize: 18,
    },
    minimumRepaymentSubtitle: {
      color: colors.textMuted,
      marginTop: 2,
      fontWeight: "600",
    },
    minimumRepaymentValue: {
      marginTop: 8,
      color: colors.text,
      fontWeight: "800",
      fontSize: 28,
    },
    minimumRepaymentNote: {
      marginTop: 8,
      color: colors.textMuted,
      fontWeight: "600",
      fontSize: 12,
      lineHeight: 16,
    },
    monthlyBreakdownWrap: {
      marginTop: 12,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      paddingTop: 10,
      gap: 8,
    },
    monthlyBreakdownRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    monthlyBreakdownLabel: {
      color: colors.textSecondary,
      fontWeight: "600",
    },
    monthlyBreakdownValue: {
      color: colors.text,
      fontWeight: "700",
    },
    repaymentPhaseLabel: {
      flex: 1,
      paddingRight: 12,
      color: colors.textSecondary,
    },
    monthlyBreakdownTotalRow: {
      borderTopWidth: 1,
      borderTopColor: colors.border,
      paddingTop: 8,
    },
    monthlyBreakdownTotalLabel: {
      color: colors.text,
      fontWeight: "800",
    },
    monthlyBreakdownTotalValue: {
      color: colors.text,
      fontWeight: "800",
    },
    topActionRow: {
      flexDirection: "row",
      gap: 8,
      marginBottom: 12,
    },
    primaryButton: {
      flex: 1,
      backgroundColor: colors.primary,
      borderRadius: 10,
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: 10,
    },
    primaryButtonText: {
      color: colors.textInverse,
      fontWeight: "700",
    },
    secondaryButton: {
      flex: 1,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      borderRadius: 10,
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: 10,
      backgroundColor: colors.card,
    },
    secondaryButtonText: {
      color: colors.textSecondary,
      fontWeight: "700",
    },
    saveProfileInput: {
      borderWidth: 1,
      borderColor: colors.borderStrong,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 10,
      backgroundColor: colors.inputBg,
      color: colors.text,
      marginBottom: 10,
    },
    compareBar: {
      marginBottom: 12,
      gap: 8,
    },
    compareBarActions: {
      flexDirection: "row",
      gap: 8,
    },
    compareHint: {
      color: colors.textMuted,
      fontWeight: "600",
      marginBottom: 2,
    },
    compareActionButton: {
      backgroundColor: colors.primary,
      borderRadius: 10,
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: 10,
    },
    buttonDisabled: {
      opacity: 0.45,
    },
    savedCardSelected: {
      borderColor: colors.primary,
      backgroundColor: colors.primarySoft,
    },
    savedCardHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
    },
    savedCardHeading: {
      flex: 1,
      minWidth: 0,
    },
    reminderBell: {
      width: 32,
      height: 32,
      borderRadius: 16,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.segmentTrack,
    },
    reminderBellOn: {
      backgroundColor: colors.primarySoft,
    },
    savedCardBadge: {
      color: colors.accentTextDeep,
      fontWeight: "800",
      fontSize: 13,
    },
    emptyText: {
      color: colors.textMuted,
      textAlign: "center",
      marginTop: 24,
      fontWeight: "600",
    },
    savedCard: {
      backgroundColor: colors.card,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 12,
      marginBottom: 10,
    },
    savedCardTitle: {
      color: colors.text,
      fontSize: 16,
      fontWeight: "800",
    },
    savedCardMeta: {
      color: colors.textMuted,
      marginTop: 4,
    },
    savedCardRate: {
      color: colors.textSecondary,
      fontWeight: "800",
    },
    savedCardTags: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 6,
      marginTop: 8,
      marginBottom: 10,
    },
    savedCardTagsCompare: {
      marginBottom: 0,
    },
    savedCardTag: {
      backgroundColor: colors.inputBg,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 999,
      paddingHorizontal: 8,
      paddingVertical: 3,
    },
    savedCardTagText: {
      color: colors.textSecondary,
      fontSize: 12,
      fontWeight: "700",
    },
    savedActionRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "flex-end",
      gap: 8,
    },
    secondaryButtonSmall: {
      borderWidth: 1,
      borderColor: colors.borderStrong,
      borderRadius: 8,
      paddingHorizontal: 10,
      paddingVertical: 6,
      backgroundColor: colors.inputBg,
    },
    secondaryButtonSmallText: {
      color: colors.textSecondary,
      fontWeight: "700",
      fontSize: 12,
    },
    deleteButtonSmall: {
      borderWidth: 1,
      borderColor: colors.dangerBorder,
      borderRadius: 8,
      paddingHorizontal: 10,
      paddingVertical: 6,
      backgroundColor: colors.dangerBg,
    },
    deleteButtonSmallText: {
      color: colors.danger,
      fontWeight: "700",
      fontSize: 12,
    },
    modalBackdrop: {
      flex: 1,
      backgroundColor: colors.modalBackdrop,
      alignItems: "center",
      justifyContent: "center",
      padding: 16,
    },
    modalCard: {
      width: "100%",
      maxWidth: 420,
      backgroundColor: colors.card,
      borderRadius: 12,
      padding: 16,
    },
    modalTitle: {
      fontSize: 18,
      fontWeight: "800",
      color: colors.text,
      marginBottom: 10,
    },
    cancelButton: {
      marginTop: 6,
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: 10,
    },
    cancelButtonText: {
      color: colors.textSecondary,
      fontWeight: "700",
    },
    snackbarWrap: {
      position: "absolute",
      left: 16,
      right: 16,
      backgroundColor: colors.snackbarBg,
      borderRadius: 10,
      paddingVertical: 12,
      paddingHorizontal: 14,
      alignItems: "center",
    },
    snackbarText: {
      color: colors.textInverse,
      fontWeight: "700",
    },
  });
