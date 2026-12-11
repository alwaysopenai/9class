import { cookies } from "next/headers";
import {
  isLocale,
  translate,
  type Locale,
  type TranslationKey,
} from "./i18n";
import { LOCALE_COOKIE, THEME_COOKIE } from "./constants";
import { isTheme, type Theme } from "./i18n";

export async function getLocale(): Promise<Locale> {
  const store = await cookies();
  const value = store.get(LOCALE_COOKIE)?.value;
  return isLocale(value) ? value : "en";
}

export async function getTheme(): Promise<Theme> {
  const store = await cookies();
  const value = store.get(THEME_COOKIE)?.value;
  return isTheme(value) ? value : "system";
}

export async function getTranslator(): Promise<{
  locale: Locale;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
}> {
  const locale = await getLocale();
  return {
    locale,
    t: (key, vars) => translate(locale, key, vars),
  };
}
