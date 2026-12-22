import { useTranslation } from "../i18n/LocaleProvider";
import { PickerField } from "./PickerField";

interface CountryPickerProps {
  /** Country codes on offer; each is named by `country.<code>`. */
  codes: string[];
  value: string;
  onChange: (code: string) => void;
}

export const CountryPicker = ({ codes, value, onChange }: CountryPickerProps) => {
  const t = useTranslation();
  const options = codes
    .map((code) => ({ value: code, label: t(`country.${code}`) }))
    // "Another country" stays last, after every real one.
    .sort(
      (left, right) =>
        Number(left.value === "OTHER") - Number(right.value === "OTHER") ||
        left.label.localeCompare(right.label)
    );
  return (
    <PickerField
      label={t("tools.borrow.country")}
      title={t("tools.borrow.chooseCountry")}
      searchLabel={t("tools.borrow.searchCountry")}
      options={options}
      value={value}
      onChange={onChange}
    />
  );
};
