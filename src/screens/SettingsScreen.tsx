import { useMemo, useRef, useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import {
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";

import { BottomSheet } from "../components/BottomSheet";
import { DataSection } from "../components/DataSection";
import { ModalPage } from "../components/ModalPage";
import { ScreenHeader } from "../components/ScreenHeader";
import { SegmentedControl } from "../components/SegmentedControl";
import {
  notificationUnavailableHint,
  permissionStatusLabel,
  type OsPermissionStatus,
} from "../notifications/reminderNotifications";
import { useLocale } from "../i18n/LocaleProvider";
import { SUPPORTED_LANGUAGES, type LanguageSetting } from "../i18n/languages";
import { useDueThresholds } from "../settings/DueThresholdsProvider";
import { useTheme } from "../theme/ThemeProvider";
import { DATE_FORMATS, type DateFormatSetting } from "../types/dateFormat";
import { type ThemeMode } from "../types/settings";
import { DEVELOPER_NAME, type AppBuildInfo } from "../utils/appInfo";
import { formatDateWith, resolveDateFormat } from "../utils/dateFormat";
import {
  DUE_SOON_DAY_OPTIONS,
  DUE_URGENT_DAY_OPTIONS,
} from "../utils/dueTone";
import { getAvailableCurrencies } from "../utils/format";

interface SettingsScreenProps {
  onBack: () => void;
  reminderNotificationsEnabled: boolean;
  defaultNotifyHour: number;
  osPermissionStatus: OsPermissionStatus;
  notificationsSupported: boolean;
  onToggleReminderNotifications: (enabled: boolean) => void;
  onChangeNotifyHour: (hour: number) => void;
  onOpenPhoneSettings: () => void;
  buildInfo: AppBuildInfo;
  onDataReplaced: () => Promise<void>;
  onNotify: (message: string) => void;
}

const APPEARANCE_MODES: ThemeMode[] = ["auto", "light", "dark"];

const APPEARANCE_ICONS: Record<ThemeMode, keyof typeof Ionicons.glyphMap> = {
  auto: "contrast-outline",
  light: "sunny-outline",
  dark: "moon-outline",
};

const NOTIFY_HOURS = [7, 8, 9, 10, 12, 18, 21];


/** Following the phone comes first; it has no name of its own to show. */
const LANGUAGE_CHOICES: { code: LanguageSetting; endonym?: string }[] = [
  { code: "auto" },
  ...SUPPORTED_LANGUAGES,
];

/**
 * Rendered through `Intl` rather than hand-built so a 24-hour language shows
 * "13:00" instead of an English-only "1:00 pm".
 */
const formatHour = (hour: number, language: string): string => {
  const date = new Date();
  date.setHours(hour, 0, 0, 0);
  try {
    return new Intl.DateTimeFormat(language, {
      hour: "numeric",
      minute: "2-digit",
    }).format(date);
  } catch {
    return `${hour}:00`;
  }
};

/** Which band the day picker is currently editing, or `null` when it is closed. */
type DueBand = "soon" | "urgent";

/** 0 has no "days before" reading, so it gets its own phrasing. */
const dayLabel = (
  days: number,
  t: (key: string, values?: Record<string, string | number>) => string
): string =>
  days === 0 ? t("settings.dueOnTheDay") : t("settings.dueDaysBefore", { count: days });

export const SettingsScreen = ({
  onBack,
  reminderNotificationsEnabled,
  defaultNotifyHour,
  osPermissionStatus,
  notificationsSupported,
  onToggleReminderNotifications,
  onChangeNotifyHour,
  onOpenPhoneSettings,
  buildInfo,
  onDataReplaced,
  onNotify,
}: SettingsScreenProps) => {
  const { colors, mode, setThemeMode } = useTheme();
  const { thresholds, setDueThresholds } = useDueThresholds();
  const {
    t,
    language,
    languageSetting,
    setLanguage,
    defaultCurrencyCode,
    currencySetting,
    setDefaultCurrencyCode,
    dateFormat,
    setDateFormat,
  } = useLocale();
  // Each option previews today's date, which says more than a pattern does.
  const today = new Date();
  const exampleDate = (option: DateFormatSetting) =>
    formatDateWith(today, resolveDateFormat(option), language);
  const blockedOnPhone = osPermissionStatus === "denied";
  const currencies = useMemo(() => getAvailableCurrencies(), []);
  const [currencyModalVisible, setCurrencyModalVisible] = useState(false);
  const [dateFormatPickerOpen, setDateFormatPickerOpen] = useState(false);
  const [dueBandPicker, setDueBandPicker] = useState<DueBand | null>(null);
  // The sheet is still sliding away after the picker closes, so it keeps
  // showing the band it opened for rather than flipping to the other one.
  const lastDueBandRef = useRef<DueBand>("soon");
  if (dueBandPicker) {
    lastDueBandRef.current = dueBandPicker;
  }
  const shownDueBand = dueBandPicker ?? lastDueBandRef.current;

  // Red has to stay strictly inside amber, so each list drops the values that
  // would break it. Choices that cannot be made are absent rather than offered
  // and then silently corrected.
  const dueDayOptions =
    shownDueBand === "soon"
      ? DUE_SOON_DAY_OPTIONS.filter((days) => days > thresholds.urgentDays)
      : DUE_URGENT_DAY_OPTIONS.filter((days) => days < thresholds.soonDays);
  const [currencySearch, setCurrencySearch] = useState("");
  const filteredCurrencies = useMemo(() => {
    const query = currencySearch.trim().toLowerCase();
    if (!query) {
      return currencies;
    }
    return currencies.filter(
      (item) =>
        item.code.toLowerCase().includes(query) ||
        item.symbol.toLowerCase().includes(query)
    );
  }, [currencies, currencySearch]);
  const selectedCurrency = currencies.find(
    (item) => item.code === defaultCurrencyCode
  );

  return (
    <View style={[styles.page, { backgroundColor: colors.page }]}>
      <ScreenHeader
        title={t("settings.title")}
        onBack={onBack}
        style={styles.header}
      />
      <ScrollView style={styles.page} contentContainerStyle={styles.content}>
        <View
          style={[
            styles.sectionCard,
            { backgroundColor: colors.card, borderColor: colors.cardBorder },
          ]}
        >
          <Text style={[styles.sectionTitle, { color: colors.accentText }]}>
            {t("settings.dateFormat")}
          </Text>
          <Text style={[styles.sectionHint, { color: colors.textMuted }]}>
            {t("settings.dateFormatHint")}
          </Text>

          {([
            {
              key: "auto",
              selected: dateFormat === "auto",
              title: t("settings.dateFormats.auto"),
              hint: t("settings.dateFormats.autoHint", { example: exampleDate("auto") }),
              onPress: () => setDateFormat("auto"),
            },
            {
              key: "chosen",
              selected: dateFormat !== "auto",
              title: t("settings.dateFormats.chosen"),
              hint:
                dateFormat === "auto"
                  ? t("settings.dateFormats.chosenHint")
                  : t("settings.dateFormats.chosenValue", {
                      example: exampleDate(dateFormat),
                      pattern: t(`settings.dateFormats.${dateFormat}`),
                    }),
              onPress: () => setDateFormatPickerOpen(true),
            },
          ] as const).map((row) => (
            <Pressable
              key={row.key}
              onPress={row.onPress}
              style={[
                styles.optionRow,
                {
                  borderColor: row.selected ? colors.primary : colors.borderStrong,
                  backgroundColor: row.selected ? colors.primarySoft : colors.inputBg,
                },
              ]}
              accessibilityRole="radio"
              accessibilityState={{ selected: row.selected }}
            >
              <View style={styles.optionCopy}>
                <Text
                  style={[
                    styles.optionTitle,
                    { color: row.selected ? colors.accentTextDeep : colors.text },
                  ]}
                >
                  {row.title}
                </Text>
                <Text style={[styles.optionHint, { color: colors.textMuted }]}>
                  {row.hint}
                </Text>
              </View>
              {row.key === "chosen" ? (
                <Ionicons
                  name="chevron-down"
                  size={18}
                  color={colors.textMuted}
                  style={styles.pickerChevron}
                />
              ) : null}
              <View
                style={[
                  styles.radioOuter,
                  { borderColor: row.selected ? colors.primary : colors.borderStrong },
                ]}
              >
                {row.selected ? (
                  <View style={[styles.radioInner, { backgroundColor: colors.primary }]} />
                ) : null}
              </View>
            </Pressable>
          ))}
        </View>

        <View
          style={[
            styles.sectionCard,
            { backgroundColor: colors.card, borderColor: colors.cardBorder, marginTop: 14 },
          ]}
        >
          <Text style={[styles.sectionTitle, { color: colors.accentText }]}>{t("settings.appearance")}</Text>
          <Text style={[styles.sectionHint, { color: colors.textMuted }]}>
            {t("settings.appearanceHint")}
          </Text>

          <SegmentedControl
            options={APPEARANCE_MODES.map((option) => ({
              value: option,
              label: t(`settings.theme.${option}.title`),
              icon: APPEARANCE_ICONS[option],
            }))}
            value={mode}
            onChange={setThemeMode}
            accessibilityLabel={t("settings.appearance")}
          />
        </View>

        <View
          style={[
            styles.sectionCard,
            { backgroundColor: colors.card, borderColor: colors.cardBorder, marginTop: 14 },
          ]}
        >
          <Text style={[styles.sectionTitle, { color: colors.accentText }]}>
            {t("settings.language")}
          </Text>
          <Text style={[styles.sectionHint, { color: colors.textMuted }]}>
            {t("settings.languageHint")}
          </Text>

          {LANGUAGE_CHOICES.map((option) => {
            const selected = languageSetting === option.code;
            return (
              <Pressable
                key={option.code}
                onPress={() => setLanguage(option.code)}
                style={[
                  styles.optionRow,
                  {
                    borderColor: selected ? colors.primary : colors.borderStrong,
                    backgroundColor: selected ? colors.primarySoft : colors.inputBg,
                  },
                ]}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
              >
                <View style={styles.optionCopy}>
                  <Text
                    style={[
                      styles.optionTitle,
                      { color: selected ? colors.accentTextDeep : colors.text },
                    ]}
                  >
                    {option.endonym ?? t("settings.languageAuto")}
                  </Text>
                </View>
                <View
                  style={[
                    styles.radioOuter,
                    { borderColor: selected ? colors.primary : colors.borderStrong },
                  ]}
                >
                  {selected ? (
                    <View style={[styles.radioInner, { backgroundColor: colors.primary }]} />
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </View>

        <View
          style={[
            styles.sectionCard,
            { backgroundColor: colors.card, borderColor: colors.cardBorder, marginTop: 14 },
          ]}
        >
          <Text style={[styles.sectionTitle, { color: colors.accentText }]}>
            {t("settings.defaultCurrency")}
          </Text>
          <Text style={[styles.sectionHint, { color: colors.textMuted }]}>
            {t("settings.defaultCurrencyHint")}
          </Text>

          <Pressable
            onPress={() => setCurrencyModalVisible(true)}
            style={[
              styles.optionRow,
              { borderColor: colors.borderStrong, backgroundColor: colors.inputBg },
            ]}
            accessibilityRole="button"
          >
            <View style={styles.optionCopy}>
              <Text style={[styles.optionTitle, { color: colors.text }]}>
                {currencySetting === null
                  ? t("settings.currencyAuto")
                  : selectedCurrency?.label ?? defaultCurrencyCode}
              </Text>
              {currencySetting === null ? (
                <Text style={[styles.optionHint, { color: colors.textMuted }]}>
                  {selectedCurrency?.label ?? defaultCurrencyCode}
                </Text>
              ) : null}
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
          </Pressable>
        </View>

        <View
          style={[
            styles.sectionCard,
            { backgroundColor: colors.card, borderColor: colors.cardBorder, marginTop: 14 },
          ]}
        >
          <Text style={[styles.sectionTitle, { color: colors.accentText }]}>
            {t("settings.reminders")}
          </Text>
          <Text style={[styles.sectionHint, { color: colors.textMuted }]}>
            {notificationsSupported
              ? t("settings.remindersHint")
              : notificationUnavailableHint()}
          </Text>

          <View style={styles.switchRow}>
            <View style={styles.optionCopy}>
              <Text style={[styles.optionTitle, { color: colors.text }]}>
                {t("settings.reminderNotifications")}
              </Text>
              <Text style={[styles.optionHint, { color: colors.textMuted }]}>
                {permissionStatusLabel(osPermissionStatus)}
              </Text>
            </View>
            <Switch
              value={reminderNotificationsEnabled && osPermissionStatus === "granted"}
              disabled={!notificationsSupported || blockedOnPhone}
              onValueChange={onToggleReminderNotifications}
              trackColor={{ false: colors.switchTrackOff, true: colors.switchTrackOn }}
              thumbColor={colors.switchThumb}
            />
          </View>

          {blockedOnPhone ? (
            <Pressable
              onPress={onOpenPhoneSettings}
              style={[
                styles.openSettingsButton,
                { borderColor: colors.borderStrong, backgroundColor: colors.inputBg },
              ]}
            >
              <Text style={[styles.openSettingsText, { color: colors.accentTextStrong }]}>
                {t("settings.openPhoneSettings")}
              </Text>
            </Pressable>
          ) : null}

          <Text style={[styles.hourLabel, { color: colors.textSecondary }]}>{t("settings.defaultAlertTime")}</Text>
          <View style={styles.hourWrap}>
            {NOTIFY_HOURS.map((hour) => {
              const selected = defaultNotifyHour === hour;
              return (
                <Pressable
                  key={hour}
                  onPress={() => onChangeNotifyHour(hour)}
                  style={[
                    styles.hourChip,
                    {
                      borderColor: selected ? colors.primary : colors.borderStrong,
                      backgroundColor: selected ? colors.primarySoft : colors.inputBg,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: selected ? colors.accentTextDeep : colors.textSecondary,
                      fontWeight: selected ? "700" : "600",
                      fontSize: 13,
                    }}
                  >
                    {formatHour(hour, language)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View
          style={[
            styles.sectionCard,
            { backgroundColor: colors.card, borderColor: colors.cardBorder, marginTop: 14 },
          ]}
        >
          <Text style={[styles.sectionTitle, { color: colors.accentText }]}>
            {t("settings.dueColours")}
          </Text>
          <Text style={[styles.sectionHint, { color: colors.textMuted }]}>
            {t("settings.dueColoursHint")}
          </Text>

          <View style={styles.duePreview}>
            <View style={styles.duePreviewRow}>
              <View style={[styles.dueSwatch, { backgroundColor: colors.dueDotUrgent }]} />
              <Text style={[styles.duePreviewText, { color: colors.textSecondary }]}>
                {thresholds.urgentDays === 0
                  ? t("settings.duePreviewUrgentToday")
                  : t("settings.duePreviewUrgent", { count: thresholds.urgentDays })}
              </Text>
            </View>
            <View style={styles.duePreviewRow}>
              <View style={[styles.dueSwatch, { backgroundColor: colors.dueDotSoon }]} />
              <Text style={[styles.duePreviewText, { color: colors.textSecondary }]}>
                {t("settings.duePreviewSoon", { count: thresholds.soonDays })}
              </Text>
            </View>
            <View style={styles.duePreviewRow}>
              <View style={[styles.dueSwatch, { backgroundColor: colors.primary }]} />
              <Text style={[styles.duePreviewText, { color: colors.textSecondary }]}>
                {t("settings.duePreviewNormal")}
              </Text>
            </View>
          </View>

          <Pressable
            onPress={() => setDueBandPicker("soon")}
            style={[
              styles.optionRow,
              { borderColor: colors.borderStrong, backgroundColor: colors.inputBg },
            ]}
            accessibilityRole="button"
            accessibilityLabel={t("settings.dueSoonFrom")}
          >
            <View
              style={[
                styles.dueSwatch,
                styles.dueRowSwatch,
                { backgroundColor: colors.dueDotSoon },
              ]}
            />
            <View style={styles.optionCopy}>
              <Text style={[styles.optionTitle, { color: colors.text }]}>
                {t("settings.dueSoonFrom")}
              </Text>
              <Text style={[styles.optionHint, { color: colors.textMuted }]}>
                {dayLabel(thresholds.soonDays, t)}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
          </Pressable>

          <Pressable
            onPress={() => setDueBandPicker("urgent")}
            style={[
              styles.optionRow,
              { borderColor: colors.borderStrong, backgroundColor: colors.inputBg },
            ]}
            accessibilityRole="button"
            accessibilityLabel={t("settings.dueUrgentFrom")}
          >
            <View
              style={[
                styles.dueSwatch,
                styles.dueRowSwatch,
                { backgroundColor: colors.dueDotUrgent },
              ]}
            />
            <View style={styles.optionCopy}>
              <Text style={[styles.optionTitle, { color: colors.text }]}>
                {t("settings.dueUrgentFrom")}
              </Text>
              <Text style={[styles.optionHint, { color: colors.textMuted }]}>
                {dayLabel(thresholds.urgentDays, t)}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
          </Pressable>
        </View>

        <DataSection
          appVersion={buildInfo.version}
          onDataReplaced={onDataReplaced}
          onNotify={onNotify}
        />

        <View style={styles.footer}>
          {/* Selectable so a user can paste exactly which build they run. */}
          <Text selectable style={[styles.footerVersion, { color: colors.textSecondary }]}>
            {buildInfo.buildNumber
              ? t("settings.about.versionWithBuild", {
                  version: buildInfo.version,
                  build: buildInfo.buildNumber,
                })
              : t("settings.about.version", { version: buildInfo.version })}
          </Text>
          {buildInfo.binaryVersion ? (
            <Text selectable style={[styles.footerDetail, { color: colors.textMuted }]}>
              {t("settings.about.binaryVersion", { version: buildInfo.binaryVersion })}
            </Text>
          ) : null}
          {buildInfo.channel !== "production" ? (
            <View style={[styles.footerBadge, { borderColor: colors.borderStrong }]}>
              <Text style={[styles.footerBadgeText, { color: colors.textSecondary }]}>
                {t(`settings.about.channel.${buildInfo.channel}`)}
              </Text>
            </View>
          ) : null}
          <Text style={[styles.footerSignature, { color: colors.textMuted }]}>
            {t("settings.about.madeBy", { name: DEVELOPER_NAME })}
          </Text>
        </View>

        <BottomSheet
          visible={dueBandPicker !== null}
          onClose={() => setDueBandPicker(null)}
          style={[styles.sheet, { backgroundColor: colors.card }]}
        >
          <Text style={[styles.modalTitle, { color: colors.text }]}>
            {shownDueBand === "urgent"
              ? t("settings.dueUrgentFrom")
              : t("settings.dueSoonFrom")}
          </Text>
          <ScrollView>
            {dueDayOptions.map((days) => {
              const selected =
                shownDueBand === "urgent"
                  ? thresholds.urgentDays === days
                  : thresholds.soonDays === days;
              return (
                <Pressable
                  key={days}
                  onPress={() => {
                    setDueThresholds(
                      shownDueBand === "urgent"
                        ? { urgentDays: days }
                        : { soonDays: days }
                    );
                    setDueBandPicker(null);
                  }}
                  style={[
                    styles.optionRow,
                    {
                      borderColor: selected ? colors.primary : colors.borderStrong,
                      backgroundColor: selected ? colors.primarySoft : colors.inputBg,
                    },
                  ]}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                >
                  <View style={styles.optionCopy}>
                    <Text
                      style={[
                        styles.optionTitle,
                        { color: selected ? colors.accentTextDeep : colors.text },
                      ]}
                    >
                      {dayLabel(days, t)}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.radioOuter,
                      { borderColor: selected ? colors.primary : colors.borderStrong },
                    ]}
                  >
                    {selected ? (
                      <View style={[styles.radioInner, { backgroundColor: colors.primary }]} />
                    ) : null}
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>
          <Pressable
            style={[styles.modalCloseButton, { backgroundColor: colors.primary }]}
            onPress={() => setDueBandPicker(null)}
          >
            <Text style={[styles.modalCloseText, { color: colors.textInverse }]}>
              {t("common.close")}
            </Text>
          </Pressable>
        </BottomSheet>

        <BottomSheet
          visible={dateFormatPickerOpen}
          onClose={() => setDateFormatPickerOpen(false)}
          style={[styles.sheet, { backgroundColor: colors.card }]}
        >
          <Text style={[styles.modalTitle, { color: colors.text }]}>
            {t("settings.dateFormats.pickerTitle")}
          </Text>
          <ScrollView>
            {DATE_FORMATS.map((format) => {
              const selected = dateFormat === format;
              return (
                <Pressable
                  key={format}
                  onPress={() => {
                    setDateFormat(format);
                    setDateFormatPickerOpen(false);
                  }}
                  style={[
                    styles.optionRow,
                    {
                      borderColor: selected ? colors.primary : colors.borderStrong,
                      backgroundColor: selected ? colors.primarySoft : colors.inputBg,
                    },
                  ]}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                >
                  <View style={styles.optionCopy}>
                    <Text
                      style={[
                        styles.optionTitle,
                        { color: selected ? colors.accentTextDeep : colors.text },
                      ]}
                    >
                      {exampleDate(format)}
                    </Text>
                    <Text style={[styles.optionHint, { color: colors.textMuted }]}>
                      {t(`settings.dateFormats.${format}`)}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.radioOuter,
                      { borderColor: selected ? colors.primary : colors.borderStrong },
                    ]}
                  >
                    {selected ? (
                      <View style={[styles.radioInner, { backgroundColor: colors.primary }]} />
                    ) : null}
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>
          <Pressable
            style={[styles.modalCloseButton, { backgroundColor: colors.primary }]}
            onPress={() => setDateFormatPickerOpen(false)}
          >
            <Text style={[styles.modalCloseText, { color: colors.textInverse }]}>
              {t("common.close")}
            </Text>
          </Pressable>
        </BottomSheet>

        <Modal
          visible={currencyModalVisible}
          animationType="slide"
          onRequestClose={() => setCurrencyModalVisible(false)}
        >
          <ModalPage style={{ backgroundColor: colors.page }}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              {t("settings.selectDefaultCurrency")}
            </Text>
            <TextInput
              style={[
                styles.modalSearch,
                {
                  borderColor: colors.borderStrong,
                  backgroundColor: colors.inputBg,
                  color: colors.text,
                },
              ]}
              placeholder={t("loanForm.currencySearchPlaceholder")}
              placeholderTextColor={colors.textMuted}
              value={currencySearch}
              onChangeText={setCurrencySearch}
            />
            <FlatList
              data={filteredCurrencies}
              keyExtractor={(item) => item.code}
              ListHeaderComponent={
                currencySearch.trim() ? undefined : (
                  <Pressable
                    style={[styles.currencyRow, { borderBottomColor: colors.border }]}
                    accessibilityRole="button"
                    onPress={() => {
                      setDefaultCurrencyCode(null);
                      setCurrencyModalVisible(false);
                    }}
                  >
                    <Text style={[styles.currencyRowCode, { color: colors.accentTextStrong }]}>
                      {t("settings.currencyAuto")}
                    </Text>
                  </Pressable>
                )
              }
              renderItem={({ item }) => (
                <Pressable
                  style={[styles.currencyRow, { borderBottomColor: colors.border }]}
                  onPress={() => {
                    setDefaultCurrencyCode(item.code);
                    setCurrencyModalVisible(false);
                  }}
                >
                  <Text style={[styles.currencyRowCode, { color: colors.text }]}>
                    {item.code}
                  </Text>
                  <Text style={[styles.currencyRowLabel, { color: colors.textMuted }]}>
                    {item.symbol}
                  </Text>
                </Pressable>
              )}
            />
            <Pressable
              style={[styles.modalCloseButton, { backgroundColor: colors.primary }]}
              onPress={() => setCurrencyModalVisible(false)}
            >
              <Text style={[styles.modalCloseText, { color: colors.textInverse }]}>
                {t("common.close")}
              </Text>
            </Pressable>
          </ModalPage>
        </Modal>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  page: {
    flex: 1,
  },
  header: {
    marginHorizontal: 16,
    marginTop: 8,
  },
  content: {
    padding: 16,
    paddingTop: 8,
    paddingBottom: 32,
  },
  footer: {
    marginTop: 24,
    alignItems: "center",
    gap: 6,
  },
  footerVersion: {
    fontSize: 13,
    fontWeight: "600",
  },
  footerBadge: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 2,
  },
  footerBadgeText: {
    fontSize: 12,
    fontWeight: "700",
  },
  footerDetail: {
    fontSize: 12,
    fontWeight: "600",
  },
  footerSignature: {
    fontSize: 12,
    fontWeight: "600",
    fontStyle: "italic",
  },
  sectionCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "800",
  },
  sectionHint: {
    marginTop: 4,
    marginBottom: 14,
    fontWeight: "600",
  },
  optionRow: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginBottom: 8,
  },
  optionCopy: {
    flex: 1,
  },
  optionTitle: {
    fontSize: 16,
    fontWeight: "800",
  },
  optionHint: {
    marginTop: 2,
    fontWeight: "600",
    fontSize: 13,
  },
  pickerChevron: {
    marginRight: 8,
  },
  radioOuter: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 8,
  },
  openSettingsButton: {
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: "center",
    marginBottom: 10,
  },
  openSettingsText: {
    fontWeight: "700",
  },
  hourLabel: {
    marginTop: 8,
    marginBottom: 8,
    fontWeight: "600",
  },
  hourWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  hourChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  duePreview: {
    gap: 8,
    marginBottom: 16,
  },
  sheet: {
    // Capped so a long list scrolls inside the sheet rather than filling the
    // screen, which keeps the tapped row visible behind it.
    maxHeight: "70%",
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    padding: 16,
    paddingBottom: 24,
  },
  duePreviewRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  dueSwatch: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  /** Same swatch, spaced off the label when it leads a selector row. */
  dueRowSwatch: {
    marginRight: 10,
  },
  duePreviewText: {
    flex: 1,
    fontWeight: "600",
    fontSize: 13,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: "800",
    marginBottom: 12,
  },
  modalSearch: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  currencyRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  currencyRowCode: {
    fontWeight: "700",
    fontSize: 15,
  },
  currencyRowLabel: {
    fontWeight: "600",
  },
  modalCloseButton: {
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
    marginTop: 12,
  },
  modalCloseText: {
    fontWeight: "700",
  },
});
