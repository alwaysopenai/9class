import { en, type TranslationKey } from "./dictionaries/en";
import { ur } from "./dictionaries/ur";
import { roman } from "./dictionaries/roman";

export const locales = ["en", "ur", "roman"] as const;
export type Locale = (typeof locales)[number];

export const englishLevels = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;
export type EnglishLevel = (typeof englishLevels)[number];

export const themes = ["light", "dark", "system"] as const;
export type Theme = (typeof themes)[number];

const dictionaries: Record<Locale, Record<TranslationKey, string>> = {
  en,
  ur,
  roman,
};

export { en };
export type { TranslationKey };

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (locales as readonly string[]).includes(value);
}

export function isEnglishLevel(value: unknown): value is EnglishLevel {
  return (
    typeof value === "string" &&
    (englishLevels as readonly string[]).includes(value)
  );
}

export function isTheme(value: unknown): value is Theme {
  return typeof value === "string" && (themes as readonly string[]).includes(value);
}

export function translate(
  locale: Locale,
  key: TranslationKey,
  vars?: Record<string, string | number>,
): string {
  let value = dictionaries[locale]?.[key] ?? en[key] ?? String(key);
  if (vars) {
    for (const [name, replacement] of Object.entries(vars)) {
      value = value.split(`{${name}}`).join(String(replacement));
    }
  }
  return value;
}

export function localeDirection(locale: Locale): "rtl" | "ltr" {
  return locale === "ur" ? "rtl" : "ltr";
}

export function localeTag(locale: Locale): string {
  if (locale === "ur") return "ur-PK";
  if (locale === "roman") return "en-PK";
  return "en-PK";
}

export function formatDate(value: string | Date, locale: Locale): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(localeTag(locale), {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function formatDateTime(value: string | Date, locale: Locale): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(localeTag(locale), {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}

export function countWords(text: string): number {
  return text.trim() ? text.trim().split(/\s+/).length : 0;
}
