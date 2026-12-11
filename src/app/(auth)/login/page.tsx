"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AlertCircle, ArrowRight, Loader2 } from "lucide-react";
import { useI18n } from "@/components/i18n-provider";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { getBrowserSupabase } from "@/lib/supabase/client";

export default function LoginPage() {
  const { t } = useI18n();
  const router = useRouter();
  const configured = isSupabaseConfigured();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState<{ title: string; body: string } | null>(
    null,
  );
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice(null);
    if (!email.trim()) {
      setError(t("auth.emailRequired"));
      return;
    }
    setLoading(true);
    try {
      const supabase = getBrowserSupabase();
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInError) {
        if (signInError.message.toLowerCase().includes("email not confirmed")) {
          setNotice({
            title: t("auth.checkEmail"),
            body: t("auth.checkEmailBody", { email: email.trim() }),
          });
        } else {
          setError(t("auth.invalidCredentials"));
        }
        return;
      }
      const params = new URLSearchParams(window.location.search);
      const requested = params.get("next") ?? "";
      const safeNext =
        requested.startsWith("/") && !requested.startsWith("//")
          ? requested
          : "/dashboard";
      router.replace(safeNext);
      router.refresh();
    } catch {
      setError(t("errors.supabaseNotConfigured"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="animate-fade-up">
      <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
        {t("auth.loginTitle")}
      </h1>
      <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">
        {t("auth.loginSubtitle")}
      </p>

      {!configured ? (
        <p className="notice mt-5">{t("errors.supabaseNotConfigured")}</p>
      ) : null}

      {notice ? (
        <div className="notice-info mt-5">
          <p className="font-semibold">{notice.title}</p>
          <p className="mt-1">{notice.body}</p>
        </div>
      ) : null}

      {error ? (
        <p className="notice-danger mt-5 flex items-start gap-2">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
        </p>
      ) : null}

      <form onSubmit={onSubmit} className="mt-6 space-y-4">
        <div>
          <label htmlFor="email" className="label">
            {t("auth.email")}
          </label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            className="input"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            required
            disabled={loading}
          />
        </div>
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label htmlFor="password" className="label !mb-0">
              {t("auth.password")}
            </label>
            <Link
              href="/forgot-password"
              className="text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-300"
            >
              {t("auth.forgot")}
            </Link>
          </div>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            className="input"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
            disabled={loading}
          />
        </div>
        <button
          type="submit"
          className="btn-primary w-full"
          disabled={loading || !configured}
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          {loading ? t("common.loading") : t("auth.loginButton")}
          {!loading ? <ArrowRight className="flip-rtl h-4 w-4" /> : null}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-slate-500 dark:text-slate-400">
        {t("auth.noAccount")}{" "}
        <Link href="/signup" className="link">
          {t("auth.signup")}
        </Link>
      </p>
    </div>
  );
}
