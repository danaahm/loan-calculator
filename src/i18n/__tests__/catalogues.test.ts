import * as Localization from "expo-localization";

import { homeRegion, resolveCurrency, resolveLanguage } from "../../utils/locale";
import { resetNumberStyle } from "../../utils/numberStyle";
import { FALLBACK_LANGUAGE, SUPPORTED_LANGUAGES } from "../languages";
import { CATALOGUES, setActiveLanguage, t, type Catalogue } from "../translate";

jest.mock("expo-localization", () => ({ getLocales: jest.fn(() => []) }));

const flatten = (node: Catalogue, prefix = ""): Record<string, string> =>
  Object.entries(node).reduce<Record<string, string>>(
    (all, [key, value]) =>
      typeof value === "string"
        ? { ...all, [prefix + key]: value }
        : { ...all, ...flatten(value, `${prefix}${key}.`) },
    {}
  );

const placeholders = (text: string): string[] => (text.match(/\{\w+\}/g) ?? []).sort();
/** Every figure in a text. A limit that differs by language would be wrong in one. */
const figures = (text: string): string[] => (text.match(/\d+(?:[.,]\d+)*/g) ?? []).sort();

const english = flatten(CATALOGUES[FALLBACK_LANGUAGE]);
const translations = SUPPORTED_LANGUAGES.filter(
  (language) => language.code !== FALLBACK_LANGUAGE
).map((language) => [language.label, language.code] as const);

afterEach(() => {
  setActiveLanguage(FALLBACK_LANGUAGE);
});

describe.each(translations)("%s", (_label, code) => {
  const catalogue = flatten(CATALOGUES[code]);

  it("has exactly the texts English has, none of them blank", () => {
    expect(Object.keys(catalogue).sort()).toEqual(Object.keys(english).sort());
    expect(Object.keys(catalogue).filter((key) => !catalogue[key].trim())).toEqual([]);
  });

  it("fills in the same values", () => {
    const wrong = Object.keys(english).filter((key) => {
      const expected = placeholders(english[key]);
      const actual = placeholders(catalogue[key] ?? "");
      // A singular may spell the number out, or leave it unsaid.
      return key.endsWith("_one")
        ? actual.some((item) => !expected.includes(item))
        : expected.join() !== actual.join();
    });
    expect(wrong).toEqual([]);
  });

  it("states the same figures in every lending rule", () => {
    const wrong = Object.keys(english).filter(
      (key) =>
        key.startsWith("lendingNote.") &&
        figures(english[key]).join() !== figures(catalogue[key]).join()
    );
    expect(wrong).toEqual([]);
  });

  it("asks for a word to delete everything that any keyboard can type", () => {
    expect(catalogue["settings.data.deleteWord"]).toMatch(/^[A-Z]+$/);
  });
});

describe("choosing a language", () => {
  const phone = (...tags: string[]) =>
    (Localization.getLocales as jest.Mock).mockReturnValue(
      tags.map((languageTag) => ({ languageTag, languageCode: languageTag.split("-")[0] }))
    );

  it.each([
    [["es-MX"], "es"],
    [["fr-CA", "en-CA"], "fr"],
    [["pt-PT"], "pt"],
    [["de-AT"], "de"],
    [["en-AU"], "en"],
    // The first language on the phone that the app has.
    [["it-IT", "de-DE"], "de"],
    [["ja-JP"], "en"],
  ])("a phone in %j opens in %s", (tags, expected) => {
    phone(...tags);
    expect(resolveLanguage("auto")).toBe(expected);
  });

  const phoneIn = (languageCode: string, regionCode: string, currencyCode: string) =>
    (Localization.getLocales as jest.Mock).mockReturnValue([
      { languageTag: `${languageCode}-${regionCode}`, languageCode, regionCode, currencyCode },
    ]);

  it.each([
    // Until someone chooses, the phone decides.
    ["en", "AU", "AUD", "auto", "AU", "AUD"],
    ["fr", "CH", "CHF", "auto", "CH", "CHF"],
    // A language from somewhere else brings its own currency.
    ["en", "AU", "AUD", "fr", "FR", "EUR"],
    ["en", "AU", "AUD", "de", "DE", "EUR"],
    ["en", "AU", "AUD", "es", "ES", "EUR"],
    ["en", "AU", "AUD", "pt", "BR", "BRL"],
    // One that is spoken where the phone is does not.
    ["en", "CA", "CAD", "fr", "CA", "CAD"],
    ["en", "US", "USD", "es", "US", "USD"],
    ["en", "CH", "CHF", "de", "CH", "CHF"],
    // English says nothing about the money someone uses.
    ["de", "DE", "EUR", "en", "DE", "EUR"],
  ] as const)(
    "a phone in %s-%s (%s) set to %s belongs to %s and starts loans in %s",
    (language, region, currency, setting, home, expected) => {
      phoneIn(language, region, currency);
      expect(homeRegion(setting)).toBe(home);
      expect(resolveCurrency({ defaultCurrencyCode: null, appLanguage: setting })).toBe(expected);
    }
  );

  it("never replaces a currency picked by hand", () => {
    phoneIn("en", "AU", "AUD");
    expect(resolveCurrency({ defaultCurrencyCode: "NZD", appLanguage: "fr" })).toBe("NZD");
  });

  it("puts a choice ahead of the phone", () => {
    phone("es-ES");
    expect(resolveLanguage("en")).toBe("en");
  });

  it("uses each language's plurals", () => {
    phone("es-ES");
    resetNumberStyle();
    setActiveLanguage("es");
    expect(t("duration.years", { count: 1 })).not.toBe(t("duration.years", { count: 2 }));
    // Spanish and French have a third form for millions, which falls to "other".
    expect(t("duration.years", { count: 1_000_000 })).toContain("1000000");
    expect(t("duration.years", { count: 1_000_000 })).not.toContain("years");
  });
});
