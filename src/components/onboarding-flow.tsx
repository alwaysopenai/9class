"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Compass,
  GraduationCap,
  Languages,
  Loader2,
  Palette,
  UserRound,
} from "lucide-react";
import { useI18n } from "@/components/i18n-provider";
import { Avatar } from "@/components/avatar";
import { Logo } from "@/components/logo";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { LOCALE_COOKIE, THEME_COOKIE } from "@/lib/constants";
import {
  englishLevels,
  type EnglishLevel,
  type Locale,
  type Theme,
  type TranslationKey,
} from "@/lib/i18n";
import { getBrowserSupabase } from "@/lib/supabase/client";
import type { Profile } from "@/lib/types";

const LEVEL_KEYS: Record<EnglishLevel, { name: TranslationKey; desc: TranslationKey }> = {
  A1: { name: "level.A1", desc: "level.A1.desc" },
  A2: { name: "level.A2", desc: "level.A2.desc" },
  B1: { name: "level.B1", desc: "level.B1.desc" },
  B2: { name: "level.B2", desc: "level.B2.desc" },
  C1: { name: "level.C1", desc: "level.C1.desc" },
  C2: { name: "level.C2", desc: "level.C2.desc" },
};

const LANGUAGES: Array<{ value: Locale; key: TranslationKey }> = [
  { value: "en", key: "settings.language.en" },
  { value: "ur", key: "settings.language.ur" },
  { value: "roman", key: "settings.language.roman" },
];

const THEMES: Array<{
  value: Theme;
  key: TranslationKey;
  swatch: string;
}> = [
  { value: "light", key: "settings.theme.light", swatch: "bg-stone-100" },
  { value: "dark", key: "settings.theme.dark", swatch: "bg-slate-900" },
  {
    value: "system",
    key: "settings.theme.system",
    swatch: "bg-gradient-to-r from-stone-100 to-slate-900",
  },
];

export function OnboardingFlow({ profile }: { profile: Profile }) {
  const { t } = useI18n();
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [name, setName] = useState(profile.display_name);
  const [level, setLevel] = useState<EnglishLevel>(profile.english_level);
  const [locale, setLocale] = useState<Locale>(profile.locale);
  const [theme, setTheme] = useState<Theme>(profile.theme);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const totalSteps = 4;
  const messages = useMemo(() => {
    const list: Array<{ role: "guide" | "user"; text: string }> = [
      { role: "guide", text: t("onboarding.welcome") },
      { role: "guide", text: t("onboarding.qName") },
    ];
    if (step > 0) {
      list.push({ role: "user", text: name.trim() });
      list.push({ role: "guide", text: t("onboarding.qBoard") });
    }
    if (step > 1) {
      list.push({ role: "user", text: t("onboarding.boardTitle") });
      list.push({ role: "guide", text: t("onboarding.qLevel") });
    }
    if (step > 2) {
      list.push({ role: "user", text: t(LEVEL_KEYS[level].name) });
      list.push({ role: "guide", text: t("onboarding.qFinish") });
    }
    return list;
  }, [step, name, level, t]);

  function setThemePreview(value: Theme) {
    setTheme(value);
    document.documentElement.classList.toggle(
      "dark",
      value === "dark" ||
        (value === "system" &&
          window.matchMedia("(prefers-color-scheme: dark)").matches),
    );
  }

  function next() {
    setError("");
    if (step === 0 && !name.trim()) {
      setError(t("onboarding.nameRequired"));
      return;
    }
    setStep((current) => Math.min(totalSteps - 1, current + 1));
  }

  function back() {
    setError("");
    setStep((current) => Math.max(0, current - 1));
  }

  async function finish() {
    setError("");
    if (!name.trim()) {
      setError(t("onboarding.nameRequired"));
      return;
    }
    setSaving(true);
    try {
      const supabase = getBrowserSupabase();
      const { error: updateError } = await supabase
        .from("profiles")
        .update({
          display_name: name.trim().slice(0, 80),
          english_level: level,
          locale,
          theme,
          onboarded: true,
        })
        .eq("id", profile.id);
      if (updateError) {
        setError(t("onboarding.saveFailed"));
        return;
      }
      document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=31536000; samesite=lax`;
      document.cookie = `${THEME_COOKIE}=${theme}; path=/; max-age=31536000; samesite=lax`;
      router.replace("/dashboard");
      router.refresh();
    } catch {
      setError(t("onboarding.saveFailed"));
    } finally {
      setSaving(false);
    }
  }

  const canContinue = step < totalSteps - 1;
  const stepIcons = [UserRound, GraduationCap, Languages, Palette];

  return (
    <div className="min-h-screen bg-stone-50 dark:bg-slate-950">
      <header className="border-b border-stone-200 bg-white/80 backdrop-blur dark:border-slate-800 dark:bg-slate-950/80">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:px-6 lg:px-8">
          <Logo subtitle={t("onboarding.guide")} href="/onboarding" />
          <div className="ms-auto flex items-center gap-2">
            <LocaleSwitcher compact />
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        <div className="mx-auto max-w-3xl">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>{t("onboarding.step", { current: step + 1, total: totalSteps })}</span>
            <span>{Math.round(((step + 1) / totalSteps) * 100)}%</span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-stone-200 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-emerald-600 transition-all duration-300 dark:bg-emerald-500"
              style={{ width: `${((step + 1) / totalSteps) * 100}%` }}
            />
          </div>
        </div>

        <div className="mt-8 grid gap-6 lg:grid-cols-[0.9fr_1.1fr] lg:items-start">
          <section className="card overflow-hidden">
            <div className="flex items-center gap-3 border-b border-stone-200 bg-stone-50/70 px-5 py-4 dark:border-slate-800 dark:bg-slate-900/60">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                <Compass className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold">{t("onboarding.guide")}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {t("onboarding.guideNote")}
                </p>
              </div>
            </div>
            <div className="space-y-3 p-5">
              {messages.map((message, index) => (
                <div
                  key={`${message.role}-${index}`}
                  className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[92%] rounded-2xl px-4 py-2.5 text-sm leading-6 ${
                      message.role === "user"
                        ? "rounded-br-md bg-emerald-600 text-white"
                        : "rounded-bl-md bg-stone-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    }`}
                  >
                    {message.text}
                  </div>
                </div>
              ))}
              <div className="flex items-center gap-2 pt-1 text-xs text-slate-400 dark:text-slate-500">
                <span className="inline-flex gap-1">
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-emerald-400 [animation-delay:-0.2s]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-emerald-400 [animation-delay:-0.1s]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-emerald-400" />
                </span>
                {t("onboarding.guideNote")}
              </div>
            </div>
          </section>

          <section className="card p-5 sm:p-6">
            {step === 0 ? (
              <div className="animate-fade-in">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                  <UserRound className="h-5 w-5" />
                </div>
                <h1 className="mt-4 text-xl font-bold tracking-tight">
                  {t("onboarding.yourName")}
                </h1>
                <p className="mt-1 text-sm leading-6 text-slate-500 dark:text-slate-400">
                  {t("onboarding.qName")}
                </p>
                <div className="mt-5">
                  <label htmlFor="display-name" className="label">
                    {t("common.name")}
                  </label>
                  <input
                    id="display-name"
                    className="input"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder={t("onboarding.namePlaceholder")}
                    maxLength={80}
                    autoFocus
                  />
                </div>
              </div>
            ) : null}

            {step === 1 ? (
              <div className="animate-fade-in">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                  <GraduationCap className="h-5 w-5" />
                </div>
                <h1 className="mt-4 text-xl font-bold tracking-tight">
                  {t("onboarding.boardTitle")}
                </h1>
                <p className="mt-1 text-sm leading-6 text-slate-500 dark:text-slate-400">
                  {t("onboarding.boardBody")}
                </p>
                <ul className="mt-5 space-y-3">
                  {[
                    t("onboarding.boardPoint1"),
                    t("onboarding.boardPoint2"),
                    t("onboarding.boardPoint3"),
                  ].map((point) => (
                    <li
                      key={point}
                      className="flex items-start gap-3 rounded-xl bg-stone-50 px-4 py-3 text-sm text-slate-700 dark:bg-slate-800/60 dark:text-slate-200"
                    >
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      {point}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {step === 2 ? (
              <div className="animate-fade-in">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                  <Languages className="h-5 w-5" />
                </div>
                <h1 className="mt-4 text-xl font-bold tracking-tight">
                  {t("onboarding.levelTitle")}
                </h1>
                <p className="mt-1 text-sm leading-6 text-slate-500 dark:text-slate-400">
                  {t("onboarding.levelBody")}
                </p>
                <div className="mt-5 grid gap-2 sm:grid-cols-2">
                  {englishLevels.map((value) => {
                    const active = level === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setLevel(value)}
                        className={`rounded-xl border p-3 text-start transition ${
                          active
                            ? "border-emerald-500 bg-emerald-50 ring-1 ring-emerald-500 dark:bg-emerald-950/40"
                            : "border-stone-200 hover:border-emerald-300 dark:border-slate-700 dark:hover:border-emerald-800"
                        }`}
                      >
                        <span className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold">
                            {t(LEVEL_KEYS[value].name)}
                          </span>
                          {active ? (
                            <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                          ) : null}
                        </span>
                        <span className="mt-1 block text-xs leading-5 text-slate-500 dark:text-slate-400">
                          {t(LEVEL_KEYS[value].desc)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {step === 3 ? (
              <div className="animate-fade-in">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                  <Palette className="h-5 w-5" />
                </div>
                <h1 className="mt-4 text-xl font-bold tracking-tight">
                  {t("onboarding.languageTitle")}
                </h1>
                <p className="mt-1 text-sm leading-6 text-slate-500 dark:text-slate-400">
                  {t("onboarding.languageBody")}
                </p>

                <div className="mt-5">
                  <p className="label">{t("common.language")}</p>
                  <div className="grid grid-cols-3 gap-2">
                    {LANGUAGES.map((item) => (
                      <button
                        key={item.value}
                        type="button"
                        onClick={() => setLocale(item.value)}
                        className={`rounded-xl border px-2 py-2.5 text-sm font-medium transition ${
                          locale === item.value
                            ? "border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                            : "border-stone-200 hover:border-emerald-300 dark:border-slate-700"
                        }`}
                      >
                        {t(item.key)}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-5">
                  <p className="label">{t("common.theme")}</p>
                  <div className="grid grid-cols-3 gap-2">
                    {THEMES.map((item) => (
                      <button
                        key={item.value}
                        type="button"
                        onClick={() => setThemePreview(item.value)}
                        className={`rounded-xl border px-2 py-2.5 text-sm font-medium transition ${
                          theme === item.value
                            ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40"
                            : "border-stone-200 hover:border-emerald-300 dark:border-slate-700"
                        }`}
                      >
                        <span
                          className={`mx-auto mb-1.5 block h-6 w-full rounded-md border border-black/5 ${item.swatch}`}
                        />
                        {t(item.key)}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-5 flex items-center gap-3 rounded-xl bg-stone-50 px-3.5 py-3 dark:bg-slate-800/60">
                  <Avatar name={name || "9"} size={34} />
                  <div className="min-w-0 text-sm">
                    <p className="truncate font-medium">{name || t("common.student")}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {t(LEVEL_KEYS[level].name)}
                    </p>
                  </div>
                </div>

                <p className="mt-4 text-xs leading-5 text-slate-500 dark:text-slate-400">
                  {t("onboarding.welcomeBack", { name: name.trim() || t("common.student") })}{" "}
                  {t("onboarding.ready")}
                </p>
              </div>
            ) : null}

            {error ? <p className="notice-danger mt-4">{error}</p> : null}

            <div className="mt-6 flex items-center justify-between gap-3 border-t border-stone-200 pt-4 dark:border-slate-800">
              <button
                type="button"
                onClick={back}
                disabled={step === 0 || saving}
                className="btn-ghost"
              >
                <ChevronLeft className="flip-rtl h-4 w-4" />
                {t("common.back")}
              </button>
              {canContinue ? (
                <button type="button" onClick={next} className="btn-primary">
                  {t("common.continue")}
                  <ChevronRight className="flip-rtl h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={finish}
                  disabled={saving}
                  className="btn-primary"
                >
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  {saving ? t("onboarding.saving") : t("onboarding.startLearning")}
                </button>
              )}
            </div>
          </section>
        </div>

        <div className="mx-auto mt-8 flex max-w-3xl justify-center">
          <div className="flex items-center gap-2">
            {stepIcons.map((Icon, index) => (
              <span
                key={index}
                className={`flex h-8 w-8 items-center justify-center rounded-full border text-xs ${
                  index <= step
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-300"
                    : "border-stone-200 text-slate-400 dark:border-slate-800 dark:text-slate-600"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
              </span>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}
