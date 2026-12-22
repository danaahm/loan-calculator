import AsyncStorage from "@react-native-async-storage/async-storage";

import { type BasicCalcHistoryEntry } from "../types/basicCalculator";
import {
  FREQUENCIES,
  type LoanInput,
  type RepaymentFrequency,
  type SavedLoanProfile,
} from "../types/loan";
import {
  DEFAULT_NOTIFY_LEADS,
  type LoanReminder,
  type MonthlyAnchor,
  type NotifyLead,
  type ReminderPayment,
  type ReminderRateChange,
  type ReminderRecurringAmount,
  type ReminderStatus,
} from "../types/reminder";
import {
  FALLBACK_LANGUAGE,
  isSupportedLanguage,
  type LanguageCode,
} from "../i18n/languages";
import { isDateFormatSetting } from "../types/dateFormat";
import {
  DEFAULT_APP_SETTINGS,
  type AppSettings,
  type ThemeMode,
} from "../types/settings";
import { isValidIsoDate } from "../utils/dateIso";
import { normaliseDueThresholds } from "../utils/dueTone";
import { isLoanCategory } from "../utils/loanCategory";
import { normalizeInput } from "../utils/loanMath";

const STORAGE_KEY = "loan-calculator-input-v1";
const SAVED_PROFILES_KEY = "loan-calculator-saved-profiles-v1";
const SETTINGS_KEY = "loan-calculator-settings-v1";
const BASIC_HISTORY_KEY = "loan-calculator-basic-history-v1";
const REMINDERS_KEY = "loan-calculator-reminders-v1";
const PROFILE_EDITS_KEY = "loan-calculator-profile-edits-v1";
const MAX_BASIC_HISTORY = 50;

/** What the user is told could not be read, named in words they would use. */
export type StoredDataKind =
  | "input"
  | "profiles"
  | "settings"
  | "basicHistory"
  | "reminders"
  | "profileEdits";

const KIND_BY_KEY: Record<string, StoredDataKind> = {
  [STORAGE_KEY]: "input",
  [SAVED_PROFILES_KEY]: "profiles",
  [SETTINGS_KEY]: "settings",
  [BASIC_HISTORY_KEY]: "basicHistory",
  [REMINDERS_KEY]: "reminders",
  [PROFILE_EDITS_KEY]: "profileEdits",
};

const unreadableKey = (key: string): string => `${key}-unreadable`;

const unreadableThisSession = new Set<StoredDataKind>();

/**
 * Copies a stored value the app could not read to a key of its own. Loaders
 * fall back to empty data, and the next save would write that over the only
 * copy of the user's loans; setting it aside first means a damaged value is
 * never silently replaced.
 */
const setAsideUnreadable = async (key: string, raw: string): Promise<void> => {
  await AsyncStorage.setItem(unreadableKey(key), raw);
  unreadableThisSession.add(KIND_BY_KEY[key]);
};

/**
 * The kinds of data set aside since the last call, cleared as they are read so
 * the user hears about each one once rather than on every reload.
 */
export const takeUnreadableStoredData = (): StoredDataKind[] => {
  const kinds = [...unreadableThisSession];
  unreadableThisSession.clear();
  return kinds;
};

const isThemeMode = (value: unknown): value is ThemeMode =>
  value === "auto" || value === "light" || value === "dark";

const normalizeLanguage = (value: unknown): LanguageCode =>
  isSupportedLanguage(value) ? value : FALLBACK_LANGUAGE;

/**
 * `null` means "not chosen", which leaves the device region to decide, so an
 * unreadable stored value must normalize to null rather than to a real code.
 */
const normalizeCurrencyCode = (value: unknown): string | null =>
  typeof value === "string" && /^[A-Za-z]{3}$/.test(value.trim())
    ? value.trim().toUpperCase()
    : null;

const clampHour = (value: unknown): number => {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) {
    return DEFAULT_APP_SETTINGS.defaultNotifyHour;
  }
  return Math.max(0, Math.min(23, Math.round(parsed)));
};

const isFrequency = (value: unknown): value is RepaymentFrequency =>
  FREQUENCIES.includes(value as RepaymentFrequency);

const isMonthlyAnchor = (value: unknown): value is MonthlyAnchor =>
  value === "onDate" || value === "startOfMonth" || value === "endOfMonth";

const isReminderStatus = (value: unknown): value is ReminderStatus =>
  value === "active" || value === "archived" || value === "completed";

const normalizeLeads = (value: unknown): NotifyLead[] => {
  if (!Array.isArray(value)) {
    return DEFAULT_NOTIFY_LEADS;
  }
  const leads = value.filter((item): item is NotifyLead => {
    if (!item || typeof item !== "object") {
      return false;
    }
    const lead = item as NotifyLead;
    return (
      typeof lead.value === "number" &&
      Number.isFinite(lead.value) &&
      lead.value >= 0 &&
      (lead.unit === "days" || lead.unit === "weeks")
    );
  });
  return leads.length > 0 ? leads : DEFAULT_NOTIFY_LEADS;
};

const normalizeRateChanges = (value: unknown): ReminderRateChange[] => {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .filter((item): item is ReminderRateChange => {
      if (!item || typeof item !== "object") {
        return false;
      }
      const change = item as ReminderRateChange;
      return (
        typeof change.id === "string" &&
        typeof change.effectiveDate === "string" &&
        isValidIsoDate(change.effectiveDate) &&
        typeof change.annualInterestRatePercent === "number" &&
        Number.isFinite(change.annualInterestRatePercent)
      );
    })
    .map((item) => {
      const { repaymentAmount, ...rest } = item;
      const repayment = Number(repaymentAmount);
      return {
        ...rest,
        annualInterestRatePercent: Math.max(0, item.annualInterestRatePercent),
        // Dropped rather than zeroed: a zero repayment would stall the loan.
        ...(Number.isFinite(repayment) && repayment > 0
          ? { repaymentAmount: repayment }
          : {}),
      };
    })
    .sort((left, right) => left.effectiveDate.localeCompare(right.effectiveDate));
};

/** Reminders saved before regular amounts existed read as switched off. */
const normalizeRecurringAmount = (value: unknown): ReminderRecurringAmount => {
  const raw = (value && typeof value === "object" ? value : {}) as Partial<
    Record<keyof ReminderRecurringAmount, unknown>
  >;
  return {
    amount: Math.max(0, Number(raw.amount) || 0),
    frequency: isFrequency(raw.frequency) ? raw.frequency : "monthly",
  };
};

const normalizeCarry = (value: unknown): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 && parsed < 1 ? parsed : 0;
};

const normalizePayments = (value: unknown): ReminderPayment[] => {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((item): item is ReminderPayment => {
    if (!item || typeof item !== "object") {
      return false;
    }
    return typeof (item as ReminderPayment).id === "string";
  });
};

export const normalizeReminder = (raw: Partial<LoanReminder>): LoanReminder | null => {
  if (!raw || typeof raw.id !== "string" || typeof raw.name !== "string") {
    return null;
  }
  const nextPaymentDate =
    typeof raw.nextPaymentDate === "string" && isValidIsoDate(raw.nextPaymentDate)
      ? raw.nextPaymentDate
      : null;
  if (!nextPaymentDate) {
    return null;
  }
  const customUpcomingDates = Array.isArray(raw.customUpcomingDates)
    ? raw.customUpcomingDates.filter(
        (date): date is string => typeof date === "string" && isValidIsoDate(date)
      )
    : [];
  const originalAmount = Math.max(0, Number(raw.originalAmount) || 0);
  const remainingBalance = Math.max(0, Number(raw.remainingBalance) || 0);
  const paymentDayOfMonth = Math.max(
    1,
    Math.min(31, Math.round(Number(raw.paymentDayOfMonth) || 1))
  );

  return {
    id: raw.id,
    name: raw.name,
    linkedProfileId:
      typeof raw.linkedProfileId === "string" ? raw.linkedProfileId : null,
    currencyCode:
      typeof raw.currencyCode === "string" && raw.currencyCode.length > 0
        ? raw.currencyCode
        : "AUD",
    originalAmount,
    remainingBalance,
    annualInterestRatePercent: Math.max(
      0,
      Number(raw.annualInterestRatePercent) || 0
    ),
    repaymentAmount: Math.max(0, Number(raw.repaymentAmount) || 0),
    repaymentFrequency: isFrequency(raw.repaymentFrequency)
      ? raw.repaymentFrequency
      : "monthly",
    monthlyAnchor: isMonthlyAnchor(raw.monthlyAnchor) ? raw.monthlyAnchor : "onDate",
    paymentDayOfMonth,
    nextPaymentDate,
    customUpcomingDates,
    accountFee: Math.max(0, Number(raw.accountFee) || 0),
    accountFeeFrequency: isFrequency(raw.accountFeeFrequency)
      ? raw.accountFeeFrequency
      : "monthly",
    feeEventCarry: Math.max(0, Number(raw.feeEventCarry) || 0),
    finalPaymentDate:
      typeof raw.finalPaymentDate === "string" && isValidIsoDate(raw.finalPaymentDate)
        ? raw.finalPaymentDate
        : null,
    // Reminders saved before interest-only periods existed have none.
    interestOnlyUntil:
      typeof raw.interestOnlyUntil === "string" && isValidIsoDate(raw.interestOnlyUntil)
        ? raw.interestOnlyUntil
        : null,
    offsetBalance: Math.max(0, Number(raw.offsetBalance) || 0),
    offsetDeposit: normalizeRecurringAmount(raw.offsetDeposit),
    offsetEventCarry: normalizeCarry(raw.offsetEventCarry),
    extraRepayment: normalizeRecurringAmount(raw.extraRepayment),
    extraEventCarry: normalizeCarry(raw.extraEventCarry),
    notificationsEnabled: Boolean(raw.notificationsEnabled),
    notifyLeads: normalizeLeads(raw.notifyLeads),
    status: isReminderStatus(raw.status) ? raw.status : "active",
    payments: normalizePayments(raw.payments),
    notes: typeof raw.notes === "string" ? raw.notes : "",
    scheduledNotificationIds: Array.isArray(raw.scheduledNotificationIds)
      ? raw.scheduledNotificationIds.filter(
          (id): id is string => typeof id === "string"
        )
      : [],
    rateChanges: normalizeRateChanges(raw.rateChanges),
    createdAt: typeof raw.createdAt === "string" ? raw.createdAt : new Date().toISOString(),
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : new Date().toISOString(),
  };
};

/**
 * Reads a saved loan into today's shape, whether it comes from this device or a
 * backup file. Older versions stored loans without the sections added since, so
 * a screen handed one as it was stored would crash reading a missing section.
 */
export const normalizeProfile = (value: unknown): SavedLoanProfile | null => {
  if (!value || typeof value !== "object") {
    return null;
  }
  const { id, name, category, input, createdAt, updatedAt } = value as Partial<
    Record<keyof SavedLoanProfile, unknown>
  >;
  if (typeof id !== "string" || id.length === 0 || typeof name !== "string") {
    return null;
  }
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return null;
  }
  const now = new Date().toISOString();
  return {
    id,
    name,
    ...(isLoanCategory(category) ? { category } : {}),
    input: normalizeInput(input as Partial<LoanInput>),
    createdAt: typeof createdAt === "string" ? createdAt : now,
    updatedAt: typeof updatedAt === "string" ? updatedAt : now,
  };
};

export const saveLoanInput = async (input: LoanInput): Promise<void> => {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(input));
};

export const loadLoanInput = async (): Promise<Partial<LoanInput> | null> => {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  if (!raw) {
    return null;
  }

  try {
    return JSON.parse(raw) as Partial<LoanInput>;
  } catch {
    await setAsideUnreadable(STORAGE_KEY, raw);
    return null;
  }
};

export const saveSavedLoanProfiles = async (
  profiles: SavedLoanProfile[]
): Promise<void> => {
  await AsyncStorage.setItem(SAVED_PROFILES_KEY, JSON.stringify(profiles));
};

export const loadSavedLoanProfiles = async (): Promise<SavedLoanProfile[]> => {
  const raw = await AsyncStorage.getItem(SAVED_PROFILES_KEY);
  if (!raw) {
    return [];
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    parsed = null;
  }
  if (!Array.isArray(parsed)) {
    await setAsideUnreadable(SAVED_PROFILES_KEY, raw);
    return [];
  }
  const profiles = parsed
    .map(normalizeProfile)
    .filter((item): item is SavedLoanProfile => item !== null);
  // As with reminders: a loan dropped here would be gone after the next save.
  if (profiles.length < parsed.length) {
    await setAsideUnreadable(SAVED_PROFILES_KEY, raw);
  }
  return profiles;
};

export const saveAppSettings = async (settings: AppSettings): Promise<void> => {
  await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
};

/**
 * Settings arrive either from this device's storage or from a backup file, so
 * the checks live in one place and neither path can trust a stored value.
 */
export const normalizeAppSettings = (
  parsed: Partial<AppSettings>
): AppSettings => {
  const dueThresholds = normaliseDueThresholds({
    soonDays: parsed.dueSoonDays,
    urgentDays: parsed.dueUrgentDays,
  });
  return {
    themeMode: isThemeMode(parsed.themeMode)
      ? parsed.themeMode
      : DEFAULT_APP_SETTINGS.themeMode,
    language: normalizeLanguage(parsed.language),
    dateFormat: isDateFormatSetting(parsed.dateFormat)
      ? parsed.dateFormat
      : DEFAULT_APP_SETTINGS.dateFormat,
    defaultCurrencyCode: normalizeCurrencyCode(parsed.defaultCurrencyCode),
    reminderNotificationsEnabled: Boolean(parsed.reminderNotificationsEnabled),
    defaultNotifyHour: clampHour(parsed.defaultNotifyHour),
    dueSoonDays: dueThresholds.soonDays,
    dueUrgentDays: dueThresholds.urgentDays,
    // Settings saved before the card existed have no value: it starts open.
    liveRepaymentCollapsed: parsed.liveRepaymentCollapsed === true,
  };
};

export const loadAppSettings = async (): Promise<AppSettings> => {
  const raw = await AsyncStorage.getItem(SETTINGS_KEY);
  if (!raw) {
    return { ...DEFAULT_APP_SETTINGS };
  }

  try {
    return normalizeAppSettings(JSON.parse(raw) as Partial<AppSettings>);
  } catch {
    await setAsideUnreadable(SETTINGS_KEY, raw);
    return { ...DEFAULT_APP_SETTINGS };
  }
};

export const patchAppSettings = async (
  patch: Partial<AppSettings>
): Promise<AppSettings> => {
  const current = await loadAppSettings();
  const next: AppSettings = { ...current, ...patch };
  await saveAppSettings(next);
  return next;
};

export const saveBasicCalcHistory = async (
  entries: BasicCalcHistoryEntry[]
): Promise<void> => {
  await AsyncStorage.setItem(BASIC_HISTORY_KEY, JSON.stringify(entries));
};

export const loadBasicCalcHistory = async (): Promise<BasicCalcHistoryEntry[]> => {
  const raw = await AsyncStorage.getItem(BASIC_HISTORY_KEY);
  if (!raw) {
    return [];
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    parsed = null;
  }
  if (!Array.isArray(parsed)) {
    await setAsideUnreadable(BASIC_HISTORY_KEY, raw);
    return [];
  }
  return (parsed as BasicCalcHistoryEntry[]).slice(0, MAX_BASIC_HISTORY);
};

export const saveLoanReminders = async (reminders: LoanReminder[]): Promise<void> => {
  await AsyncStorage.setItem(REMINDERS_KEY, JSON.stringify(reminders));
};

export const loadLoanReminders = async (): Promise<LoanReminder[]> => {
  const raw = await AsyncStorage.getItem(REMINDERS_KEY);
  if (!raw) {
    return [];
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    parsed = null;
  }
  if (!Array.isArray(parsed)) {
    await setAsideUnreadable(REMINDERS_KEY, raw);
    return [];
  }
  const reminders = (parsed as Partial<LoanReminder>[])
    .map((item) => normalizeReminder(item))
    .filter((item): item is LoanReminder => item !== null);
  // A reminder dropped here would be gone after the next save, payment
  // history and all, so the whole list is kept as it was found.
  if (reminders.length < parsed.length) {
    await setAsideUnreadable(REMINDERS_KEY, raw);
  }
  return reminders;
};

export const MAX_BASIC_CALC_HISTORY = MAX_BASIC_HISTORY;

/** Unsaved changes to saved loans, by profile id. */
export const saveProfileEdits = async (
  edits: Record<string, LoanInput>
): Promise<void> => {
  await AsyncStorage.setItem(PROFILE_EDITS_KEY, JSON.stringify(edits));
};

export const loadProfileEdits = async (): Promise<
  Record<string, Partial<LoanInput>>
> => {
  const raw = await AsyncStorage.getItem(PROFILE_EDITS_KEY);
  if (!raw) {
    return {};
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    parsed = null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    await setAsideUnreadable(PROFILE_EDITS_KEY, raw);
    return {};
  }
  return Object.fromEntries(
    Object.entries(parsed).filter(
      ([, value]) => value && typeof value === "object" && !Array.isArray(value)
    )
  ) as Record<string, Partial<LoanInput>>;
};

/** Drops the calculation in progress without touching saved loans. */
export const clearLoanInput = async (): Promise<void> => {
  await AsyncStorage.removeItem(STORAGE_KEY);
};

/**
 * Every key this app owns. Listed here so wiping the device cannot miss one
 * and leave a stray loan behind after the user asked for everything to go.
 */
export const OWNED_STORAGE_KEYS = [
  STORAGE_KEY,
  SAVED_PROFILES_KEY,
  SETTINGS_KEY,
  BASIC_HISTORY_KEY,
  REMINDERS_KEY,
  PROFILE_EDITS_KEY,
] as const;

/** Where each owned key's unreadable copy would be, if one was ever set aside. */
export const UNREADABLE_STORAGE_KEYS = OWNED_STORAGE_KEYS.map(unreadableKey);

/**
 * Removes only this app's keys rather than calling `AsyncStorage.clear()`,
 * which would also throw away anything a library has stored alongside them.
 * Unreadable copies go too: they hold the same loans the user asked to delete.
 */
export const clearAllStoredData = async (): Promise<void> => {
  await AsyncStorage.multiRemove([...OWNED_STORAGE_KEYS, ...UNREADABLE_STORAGE_KEYS]);
};
