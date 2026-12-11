"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import {
  AlertCircle,
  Camera,
  Check,
  KeyRound,
  Loader2,
  LogOut,
  Mail,
  Palette,
  ShieldCheck,
  Sparkles,
  UserRound,
} from "lucide-react";
import { Avatar } from "@/components/avatar";
import { PageHeader } from "@/components/page-header";
import { useI18n } from "@/components/i18n-provider";
import { LOCALE_COOKIE, THEME_COOKIE } from "@/lib/constants";
import {
  englishLevels,
  formatDate,
  isEnglishLevel,
  isLocale,
  isTheme,
  type EnglishLevel,
  type Locale,
  type Theme,
  type TranslationKey,
} from "@/lib/i18n";
import { getBrowserSupabase } from "@/lib/supabase/client";
import type { Profile } from "@/lib/types";

const LEVEL_KEYS: Record<EnglishLevel, TranslationKey> = {
  A1: "level.A1",
  A2: "level.A2",
  B1: "level.B1",
  B2: "level.B2",
  C1: "level.C1",
  C2: "level.C2",
};

const LANGUAGES: Array<{ value: Locale; key: TranslationKey }> = [
  { value: "en", key: "settings.language.en" },
  { value: "ur", key: "settings.language.ur" },
  { value: "roman", key: "settings.language.roman" },
];

const THEMES: Array<{ value: Theme; key: TranslationKey }> = [
  { value: "light", key: "settings.theme.light" },
  { value: "dark", key: "settings.theme.dark" },
  { value: "system", key: "settings.theme.system" },
];

function applyTheme(theme: Theme) {
  const dark =
    theme === "dark" ||
    (theme === "system" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
}

export function SettingsForm({
  profile,
  aiConfigured,
}: {
  profile: Profile;
  aiConfigured: boolean;
}) {
  const { locale, t } = useI18n();
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [name, setName] = useState(profile.display_name);
  const [level, setLevel] = useState<EnglishLevel>(profile.english_level);
  const [selectedLocale, setSelectedLocale] = useState<Locale>(profile.locale);
  const [theme, setTheme] = useState<Theme>(profile.theme);
  const [avatarUrl, setAvatarUrl] = useState(profile.avatar_url);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [resetNotice, setResetNotice] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);

  function changeTheme(value: Theme) {
    setTheme(value);
    applyTheme(value);
    document.cookie = `${THEME_COOKIE}=${value}; path=/; max-age=31536000; samesite=lax`;
  }

  function changeLocale(value: string) {
    if (!isLocale(value)) return;
    setSelectedLocale(value);
    setSaved(false);
  }

  async function uploadAvatar(file: File) {
    setError("");
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setError(t("settings.avatarFailed"));
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError(t("settings.avatarFailed"));
      return;
    }
    setUploading(true);
    try {
      const supabase = getBrowserSupabase();
      const extension =
        file.type === "image/png"
          ? "png"
          : file.type === "image/webp"
            ? "webp"
            : "jpg";
      const path = `${profile.id}/avatar-${Date.now()}.${extension}`;
      const { error: uploadError } = await supabase.storage
        .from("avatars")
        .upload(path, file, {
          contentType: file.type,
          cacheControl: "3600",
          upsert: true,
        });
      if (uploadError) {
        setError(t("settings.avatarFailed"));
        return;
      }
      const { data: publicUrl } = supabase.storage
        .from("avatars")
        .getPublicUrl(path);
      const url = publicUrl.publicUrl;
      const { error: updateError } = await supabase
        .from("profiles")
        .update({ avatar_url: url })
        .eq("id", profile.id);
      if (updateError) {
        setError(t("settings.avatarFailed"));
        return;
      }
      setAvatarUrl(url);
      setSaved(false);
      router.refresh();
    } catch {
      setError(t("settings.avatarFailed"));
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSaved(false);
    if (!name.trim()) {
      setError(t("auth.nameRequired"));
      return;
    }
    setSaving(true);
    try {
      const supabase = getBrowserSupabase();
      const { error: updateError } = await supabase
        .from("profiles")
        .update({
          display_name: name.trim().slice(0, 80),
          english_level: isEnglishLevel(level) ? level : "B1",
          locale: isLocale(selectedLocale) ? selectedLocale : "en",
          theme: isTheme(theme) ? theme : "system",
        })
        .eq("id", profile.id);
      if (updateError) {
        setError(t("settings.saveFailed"));
        return;
      }
      document.cookie = `${LOCALE_COOKIE}=${selectedLocale}; path=/; max-age=31536000; samesite=lax`;
      document.cookie = `${THEME_COOKIE}=${theme}; path=/; max-age=31536000; samesite=lax`;
      applyTheme(theme);
      setSaved(true);
      router.refresh();
    } catch {
      setError(t("settings.saveFailed"));
    } finally {
      setSaving(false);
    }
  }

  async function sendReset() {
    setError("");
    setResetNotice("");
    if (!profile.email) return;
    try {
      const supabase = getBrowserSupabase();
      await supabase.auth.resetPasswordForEmail(profile.email, {
        redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
      });
      setResetNotice(t("settings.resetSent"));
    } catch {
      setResetNotice(t("settings.resetSent"));
    }
  }

  async function logout() {
    if (!window.confirm(t("settings.logoutConfirm"))) return;
    setLoggingOut(true);
    try {
      await getBrowserSupabase().auth.signOut();
    } catch {
      // The local session may already be gone; always return to login.
    }
    window.location.href = "/login";
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("settings.title")}
        subtitle={t("settings.subtitle")}
        eyebrow={t("nav.settings")}
      />

      {error ? (
        <p className="notice-danger flex items-start gap-2">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
        </p>
      ) : null}
      {saved ? (
        <p className="notice-info flex items-start gap-2">
          <Check className="mt-0.5 h-4 w-4 shrink-0" />
          {t("settings.saved")}
        </p>
      ) : null}

      <form onSubmit={save} className="grid gap-4 lg:grid-cols-[1.25fr_1fr]">
        <div className="space-y-4">
          <section className="card p-5 sm:p-6">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                <UserRound className="h-4 w-4" />
              </span>
              <h2 className="section-title">{t("settings.profile")}</h2>
            </div>

            <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-center">
              <div className="relative">
                <Avatar name={name || "9"} url={avatarUrl} size={76} />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  disabled={uploading}
                  className="absolute -bottom-1 -end-1 flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-emerald-600 text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60 dark:border-slate-900"
                  title={t("settings.uploadAvatar")}
                  aria-label={t("settings.uploadAvatar")}
                >
                  {uploading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Camera className="h-3.5 w-3.5" />
                  )}
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void uploadAvatar(file);
                  }}
                />
              </div>
              <div>
                <p className="text-sm font-semibold">{t("settings.avatar")}</p>
                <p className="mt-1 max-w-xs text-xs leading-5 text-slate-500 dark:text-slate-400">
                  {t("settings.avatarHint")}
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  {t("settings.storageHint")}
                </p>
              </div>
            </div>

            <div className="mt-5">
              <label htmlFor="profile-name" className="label">
                {t("settings.name")}
              </label>
              <input
                id="profile-name"
                className="input"
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  setSaved(false);
                }}
                maxLength={80}
                required
              />
            </div>

            <div className="mt-4">
              <label htmlFor="profile-email" className="label">
                {t("common.email")}
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="profile-email"
                  className="input ps-9"
                  value={profile.email ?? ""}
                  readOnly
                  disabled
                />
              </div>
              <p className="mt-1.5 text-xs text-slate-400">
                {t("settings.emailLocked")}
              </p>
            </div>
          </section>

          <section className="card p-5 sm:p-6">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-50 text-violet-700 dark:bg-violet-950 dark:text-violet-300">
                <Sparkles className="h-4 w-4" />
              </span>
              <div>
                <h2 className="section-title">{t("settings.level")}</h2>
                <p className="section-subtitle">{t("settings.levelHint")}</p>
              </div>
            </div>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {englishLevels.map((value) => {
                const active = level === value;
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => {
                      setLevel(value);
                      setSaved(false);
                    }}
                    className={`rounded-xl border px-3.5 py-2.5 text-start text-sm font-medium transition ${
                      active
                        ? "border-emerald-500 bg-emerald-50 text-emerald-900 ring-1 ring-emerald-500 dark:bg-emerald-950/40 dark:text-emerald-100"
                        : "border-stone-200 hover:border-emerald-300 dark:border-slate-700 dark:hover:border-emerald-800"
                    }`}
                  >
                    {t(LEVEL_KEYS[value])}
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        <div className="space-y-4">
          <section className="card p-5 sm:p-6">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300">
                <Palette className="h-4 w-4" />
              </span>
              <h2 className="section-title">{t("settings.preferences")}</h2>
            </div>

            <div className="mt-5">
              <label htmlFor="profile-language" className="label">
                {t("common.language")}
              </label>
              <select
                id="profile-language"
                className="select"
                value={selectedLocale}
                onChange={(event) => changeLocale(event.target.value)}
              >
                {LANGUAGES.map((item) => (
                  <option key={item.value} value={item.value}>
                    {t(item.key)}
                  </option>
                ))}
              </select>
              <p className="mt-1.5 text-xs text-slate-400">
                {t("settings.languageHint")}
              </p>
            </div>

            <div className="mt-5">
              <p className="label">{t("common.theme")}</p>
              <div className="grid grid-cols-3 gap-2">
                {THEMES.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => changeTheme(item.value)}
                    className={`rounded-xl border px-2 py-2.5 text-xs font-medium transition ${
                      theme === item.value
                        ? "border-emerald-500 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100"
                        : "border-stone-200 hover:border-emerald-300 dark:border-slate-700 dark:hover:border-emerald-800"
                    }`}
                  >
                    {t(item.key)}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-xs text-slate-400">
                {t("settings.themeHint")}
              </p>
            </div>

            <button
              type="submit"
              disabled={saving || uploading}
              className="btn-primary mt-5 w-full"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              {saving ? t("common.saving") : t("settings.save")}
            </button>
          </section>

          <section className="card p-5">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300">
                <ShieldCheck className="h-4 w-4" />
              </span>
              <h2 className="section-title">{t("settings.account")}</h2>
            </div>

            <dl className="mt-4 space-y-2.5 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-500 dark:text-slate-400">
                  {t("settings.role")}
                </dt>
                <dd className="font-medium">
                  {profile.role === "admin"
                    ? t("common.admin")
                    : t("common.student")}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-500 dark:text-slate-400">
                  {t("common.joined")}
                </dt>
                <dd className="font-medium">
                  {formatDate(profile.created_at, locale)}
                </dd>
              </div>
            </dl>

            <div className="mt-4 rounded-xl bg-stone-50 px-3.5 py-3 dark:bg-slate-800/60">
              <p className="text-xs font-semibold">{t("settings.aiStatus")}</p>
              <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                {aiConfigured ? t("settings.aiOn") : t("settings.aiOff")}
              </p>
            </div>

            {profile.role === "admin" ? (
              <Link href="/admin" className="btn-secondary mt-4 w-full">
                <ShieldCheck className="h-4 w-4" />
                {t("settings.adminLink")}
              </Link>
            ) : null}
          </section>
        </div>
      </form>

      <section className="card p-5 sm:p-6">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-stone-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            <KeyRound className="h-4 w-4" />
          </span>
          <div>
            <h2 className="section-title">{t("settings.password")}</h2>
            <p className="section-subtitle">{t("settings.passwordHint")}</p>
          </div>
        </div>
        {resetNotice ? <p className="notice-info mt-4">{resetNotice}</p> : null}
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={sendReset}
            className="btn-secondary btn-sm"
          >
            <Mail className="h-3.5 w-3.5" />
            {t("settings.sendReset")}
          </button>
          <button
            type="button"
            onClick={logout}
            disabled={loggingOut}
            className="btn-danger btn-sm"
          >
            {loggingOut ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <LogOut className="h-3.5 w-3.5" />
            )}
            {t("settings.logout")}
          </button>
        </div>
      </section>
    </div>
  );
}
