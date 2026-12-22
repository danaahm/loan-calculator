import { type LanguageSetting } from "../i18n/languages";
import { type DateFormatSetting } from "./dateFormat";
import { DEFAULT_DUE_THRESHOLDS } from "../utils/dueTone";

export type ThemeMode = "auto" | "light" | "dark";

export interface AppSettings {
  themeMode: ThemeMode;
  /**
   * Named apart from the `language` stored before 2.0. That was always "en",
   * the only language there was, so it never recorded a choice.
   */
  appLanguage: LanguageSetting;
  dateFormat: DateFormatSetting;
  /**
   * Currency a brand-new loan or reminder starts with. Existing ones keep the
   * currency they were saved with, so a user can hold loans in several.
   * `null` means the user has not chosen, so it follows the app's language.
   */
  defaultCurrencyCode: string | null;
  reminderNotificationsEnabled: boolean;
  defaultNotifyHour: number;
  /**
   * Days before a payment at which its chip and the header dot turn amber, then
   * red. Stored flat so a partially written settings blob still merges cleanly.
   */
  dueSoonDays: number;
  dueUrgentDays: number;
  /** Whether the live repayment card on the loan screen is folded to one line. */
  liveRepaymentCollapsed: boolean;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  themeMode: "auto",
  appLanguage: "auto",
  dateFormat: "auto",
  defaultCurrencyCode: null,
  reminderNotificationsEnabled: false,
  defaultNotifyHour: 9,
  dueSoonDays: DEFAULT_DUE_THRESHOLDS.soonDays,
  dueUrgentDays: DEFAULT_DUE_THRESHOLDS.urgentDays,
  liveRepaymentCollapsed: false,
};
