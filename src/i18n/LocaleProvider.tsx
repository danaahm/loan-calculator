import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { loadAppSettings, patchAppSettings } from "../storage/localState";
import { type DateFormatSetting } from "../types/dateFormat";
import { DEFAULT_APP_SETTINGS } from "../types/settings";
import { setActiveDateFormat } from "../utils/dateFormat";
import { resolveCurrency, resolveLanguage } from "../utils/locale";
import {
  FALLBACK_LANGUAGE,
  type LanguageCode,
  type LanguageSetting,
} from "./languages";
import { setActiveLanguage, t, type TranslateValues } from "./translate";

interface LocaleContextValue {
  language: LanguageCode;
  /** The stored choice, which may be "auto"; `language` is what it comes to. */
  languageSetting: LanguageSetting;
  /** Currency a brand-new loan or reminder starts with. Each one can differ. */
  defaultCurrencyCode: string;
  /** The stored choice; `null` while the currency follows the language. */
  currencySetting: string | null;
  /** The stored choice, which may be "auto"; dates render in its resolved form. */
  dateFormat: DateFormatSetting;
  t: (key: string, values?: TranslateValues) => string;
  setLanguage: (language: LanguageSetting) => void;
  setDefaultCurrencyCode: (currencyCode: string | null) => void;
  setDateFormat: (dateFormat: DateFormatSetting) => void;
  /**
   * Re-reads the stored language, currency and date format. Needed after a restore or a
   * wipe, which change settings underneath this provider.
   */
  reloadFromStorage: () => Promise<void>;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

export const LocaleProvider = ({ children }: { children: ReactNode }) => {
  // The phone's language until the settings load, so the first frame is not
  // in English for someone who reads another language.
  const [language, setLanguageState] = useState<LanguageCode>(() =>
    setActiveLanguage(resolveLanguage(DEFAULT_APP_SETTINGS.appLanguage))
  );
  const [languageSetting, setLanguageSettingState] = useState<LanguageSetting>(
    DEFAULT_APP_SETTINGS.appLanguage
  );
  const [currencySetting, setCurrencySettingState] = useState<string | null>(
    DEFAULT_APP_SETTINGS.defaultCurrencyCode
  );
  const defaultCurrencyCode = useMemo(
    () =>
      resolveCurrency({
        defaultCurrencyCode: currencySetting,
        appLanguage: languageSetting,
      }),
    [currencySetting, languageSetting]
  );
  const [dateFormat, setDateFormatState] = useState<DateFormatSetting>(
    DEFAULT_APP_SETTINGS.dateFormat
  );

  const reloadFromStorage = useCallback(async () => {
    const settings = await loadAppSettings();
    setLanguageState(setActiveLanguage(resolveLanguage(settings.appLanguage)));
    setLanguageSettingState(settings.appLanguage);
    setCurrencySettingState(settings.defaultCurrencyCode);
    setActiveDateFormat(settings.dateFormat);
    setDateFormatState(settings.dateFormat);
  }, []);

  useEffect(() => {
    reloadFromStorage().catch(() => {});
  }, [reloadFromStorage]);

  const setLanguage = useCallback((next: LanguageSetting) => {
    // Update the singleton first so any plain module that formats during this
    // render pass already reads the new language.
    setLanguageState(setActiveLanguage(resolveLanguage(next)));
    setLanguageSettingState(next);
    patchAppSettings({ appLanguage: next }).catch(() => {});
  }, []);

  const setDefaultCurrencyCode = useCallback((next: string | null) => {
    setCurrencySettingState(next);
    patchAppSettings({ defaultCurrencyCode: next }).catch(() => {});
  }, []);

  const setDateFormat = useCallback((next: DateFormatSetting) => {
    // Singleton first, as with the language, so this render already uses it.
    setActiveDateFormat(next);
    setDateFormatState(next);
    patchAppSettings({ dateFormat: next }).catch(() => {});
  }, []);

  const value = useMemo(
    () => ({
      language,
      languageSetting,
      defaultCurrencyCode,
      currencySetting,
      dateFormat,
      // Re-created per language and date format so consumers re-render.
      t: (key: string, values?: TranslateValues) => t(key, values),
      setLanguage,
      setDefaultCurrencyCode,
      setDateFormat,
      reloadFromStorage,
    }),
    [
      currencySetting,
      dateFormat,
      defaultCurrencyCode,
      language,
      languageSetting,
      reloadFromStorage,
      setDateFormat,
      setDefaultCurrencyCode,
      setLanguage,
    ]
  );

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
};

export const useLocale = (): LocaleContextValue => {
  const ctx = useContext(LocaleContext);
  if (!ctx) {
    throw new Error("useLocale must be used within LocaleProvider");
  }
  return ctx;
};

/** Convenience for the common case of needing only the translator. */
export const useTranslation = (): LocaleContextValue["t"] => useLocale().t;

export { FALLBACK_LANGUAGE };
