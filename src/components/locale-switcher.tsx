"use client";

import { useRouter } from "next/navigation";
import { useI18n } from "./i18n-provider";
import { LOCALE_COOKIE } from "@/lib/constants";
import type { Locale } from "@/lib/i18n";

const OPTIONS: Array<{ value: Locale; labelKey: "settings.language.en" | "settings.language.ur" | "settings.language.roman" }> = [
  { value: "en", labelKey: "settings.language.en" },
  { value: "ur", labelKey: "settings.language.ur" },
  { value: "roman", labelKey: "settings.language.roman" },
];

export function LocaleSwitcher({
  compact = false,
  className = "",
}: {
  compact?: boolean;
  className?: string;
}) {
  const { locale, t } = useI18n();
  const router = useRouter();

  function change(value: string) {
    document.cookie = `${LOCALE_COOKIE}=${value}; path=/; max-age=31536000; samesite=lax`;
    router.refresh();
  }

  return (
    <select
      value={locale}
      onChange={(event) => change(event.target.value)}
      className={`select !w-auto !py-2 text-xs font-medium ${
        compact ? "!px-2.5 !pr-8" : ""
      } ${className}`}
      aria-label={t("common.language")}
      title={t("common.language")}
    >
      {OPTIONS.map((option) => (
        <option key={option.value} value={option.value}>
          {t(option.labelKey)}
        </option>
      ))}
    </select>
  );
}
