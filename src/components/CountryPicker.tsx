import { useMemo, useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import {
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { useTranslation } from "../i18n/LocaleProvider";
import { useTheme } from "../theme/ThemeProvider";
import { type ThemeColors } from "../theme/tokens";
import { ModalPage } from "./ModalPage";

/** Lets "Espana" find "España": accents are slow to type on a phone. */
const searchable = (text: string): string =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

interface CountryPickerProps {
  /** Country codes on offer; each is named by `country.<code>`. */
  codes: string[];
  value: string;
  onChange: (code: string) => void;
}

/** A field showing the chosen country, opening a searchable list. */
export const CountryPicker = ({ codes, value, onChange }: CountryPickerProps) => {
  const { colors } = useTheme();
  const t = useTranslation();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [visible, setVisible] = useState(false);
  const [search, setSearch] = useState("");

  const label = t("tools.borrow.country");
  const query = searchable(search.trim());
  const listed = codes
    .map((code) => ({ code, name: t(`country.${code}`) }))
    .filter((country) => searchable(country.name).includes(query))
    // "Another country" stays last, after every real one.
    .sort(
      (left, right) =>
        Number(left.code === "OTHER") - Number(right.code === "OTHER") ||
        left.name.localeCompare(right.name)
    );

  const close = () => {
    setVisible(false);
    setSearch("");
  };

  return (
    <View>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        style={styles.field}
        onPress={() => setVisible(true)}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${t(`country.${value}`)}`}
      >
        <Text style={styles.fieldText} numberOfLines={1}>
          {t(`country.${value}`)}
        </Text>
        <Ionicons name="chevron-down" size={18} color={colors.textMuted} />
      </Pressable>

      <Modal visible={visible} animationType="slide" onRequestClose={close}>
        <ModalPage style={styles.page}>
          <Text style={styles.title}>{t("tools.borrow.chooseCountry")}</Text>
          <TextInput
            style={styles.search}
            value={search}
            onChangeText={setSearch}
            placeholder={t("tools.borrow.searchCountry")}
            placeholderTextColor={colors.textMuted}
            accessibilityLabel={t("tools.borrow.searchCountry")}
          />
          <FlatList
            data={listed}
            keyExtractor={(country) => country.code}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.list}
            renderItem={({ item }) => {
              const selected = item.code === value;
              return (
                <Pressable
                  style={[styles.row, selected && styles.rowSelected]}
                  onPress={() => {
                    onChange(item.code);
                    close();
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                >
                  <Text style={styles.rowText}>{item.name}</Text>
                  {selected ? (
                    <Ionicons name="checkmark" size={20} color={colors.primary} />
                  ) : null}
                </Pressable>
              );
            }}
          />
          <Pressable style={styles.close} onPress={close} accessibilityRole="button">
            <Text style={styles.closeText}>{t("common.close")}</Text>
          </Pressable>
        </ModalPage>
      </Modal>
    </View>
  );
};

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    label: {
      marginBottom: 6,
      fontSize: 14,
      fontWeight: "600",
      color: colors.textSecondary,
    },
    field: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      minHeight: 46,
      paddingHorizontal: 12,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      backgroundColor: colors.inputBg,
    },
    fieldText: {
      flex: 1,
      fontSize: 16,
      color: colors.text,
    },
    page: {
      backgroundColor: colors.page,
    },
    title: {
      marginBottom: 12,
      fontSize: 20,
      fontWeight: "700",
      color: colors.text,
    },
    search: {
      marginBottom: 12,
      paddingHorizontal: 12,
      paddingVertical: 11,
      fontSize: 16,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      color: colors.text,
      backgroundColor: colors.inputBg,
    },
    list: {
      paddingBottom: 16,
      gap: 8,
    },
    row: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      minHeight: 48,
      paddingHorizontal: 14,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
    },
    rowSelected: {
      borderColor: colors.primary,
      backgroundColor: colors.primarySoft,
    },
    rowText: {
      fontSize: 16,
      fontWeight: "600",
      color: colors.text,
    },
    close: {
      alignItems: "center",
      marginTop: 8,
      paddingVertical: 14,
      borderRadius: 12,
      backgroundColor: colors.primary,
    },
    closeText: {
      fontSize: 16,
      fontWeight: "700",
      color: colors.textInverse,
    },
  });
