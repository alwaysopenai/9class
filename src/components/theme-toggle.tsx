"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { useI18n } from "./i18n-provider";
import { THEME_COOKIE } from "@/lib/constants";

export function ThemeToggle({ className = "" }: { className?: string }) {
  const { t } = useI18n();
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    setIsDark(document.documentElement.classList.contains("dark"));
  }, []);

  function toggle() {
    const root = document.documentElement;
    const next = root.classList.contains("dark") ? "light" : "dark";
    root.classList.toggle("dark", next === "dark");
    setIsDark(next === "dark");
    document.cookie = `${THEME_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
  }

  return (
    <button
      type="button"
      onClick={toggle}
      className={`btn-ghost h-10 w-10 !p-0 ${className}`}
      title={isDark ? t("settings.theme.light") : t("settings.theme.dark")}
      aria-label={isDark ? t("settings.theme.light") : t("settings.theme.dark")}
    >
      {isDark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
    </button>
  );
}
