"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { LOCALE_COOKIE, THEME_COOKIE } from "@/lib/constants";
import {
  isLocale,
  isTheme,
  type Locale,
  type Theme,
} from "@/lib/i18n";

function readCookie(name: string): string | null {
  const prefix = `${name}=`;
  const row = document.cookie
    .split("; ")
    .find((item) => item.startsWith(prefix));
  return row ? decodeURIComponent(row.slice(prefix.length)) : null;
}

function applyTheme(theme: Theme) {
  const dark =
    theme === "dark" ||
    (theme === "system" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
}

/**
 * Applies the language and theme saved on the profile when the browser has no
 * preference cookie yet (for example after signing in on a new device).
 * A session guard prevents a refresh loop if cookies are blocked.
 */
export function PreferenceSync({
  locale,
  theme,
}: {
  locale: Locale;
  theme: Theme;
}) {
  const router = useRouter();

  useEffect(() => {
    const guardKey = "nineclass-preference-sync";
    if (window.sessionStorage.getItem(guardKey)) return;

    const cookieLocale = readCookie(LOCALE_COOKIE);
    const cookieTheme = readCookie(THEME_COOKIE);
    const needsLocale = !isLocale(cookieLocale);
    const needsTheme = !isTheme(cookieTheme);

    if (!needsLocale && !needsTheme) return;

    window.sessionStorage.setItem(guardKey, "1");
    if (needsLocale) {
      document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=31536000; samesite=lax`;
    }
    if (needsTheme) {
      document.cookie = `${THEME_COOKIE}=${theme}; path=/; max-age=31536000; samesite=lax`;
      applyTheme(theme);
    }
    if (needsLocale) router.refresh();
  }, [locale, router, theme]);

  return null;
}
