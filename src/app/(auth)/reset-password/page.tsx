"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { useI18n } from "@/components/i18n-provider";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/env";

type Status = "checking" | "valid" | "invalid" | "success";

export default function ResetPasswordPage() {
  const { t } = useI18n();
  const [status, setStatus] = useState<Status>("checking");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    async function check() {
      if (!isSupabaseConfigured()) {
        if (active) setStatus("invalid");
        return;
      }
      try {
        const {
          data: { session },
        } = await getBrowserSupabase().auth.getSession();
        if (active) setStatus(session ? "valid" : "invalid");
      } catch {
        if (active) setStatus("invalid");
      }
    }
    void check();
    return () => {
      active = false;
    };
  }, []);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (password.length < 8) {
      setError(t("auth.passwordShort"));
      return;
    }
    if (password !== confirm) {
      setError(t("auth.passwordMismatch"));
      return;
    }
    setLoading(true);
    try {
      const supabase = getBrowserSupabase();
      const { error: updateError } = await supabase.auth.updateUser({
        password,
      });
      if (updateError) {
        setError(t("auth.resetInvalid"));
        return;
      }
      await supabase.auth.signOut();
      setStatus("success");
    } catch {
      setError(t("auth.resetInvalid"));
    } finally {
      setLoading(false);
    }
  }

  if (status === "checking") {
    return (
      <div className="flex items-center gap-3 text-sm text-slate-500 dark:text-slate-400">
        <Loader2 className="h-4 w-4 animate-spin" />
        {t("common.loading")}
      </div>
    );
  }

  if (status === "invalid") {
    return (
      <div className="animate-fade-up">
        <h1 className="text-2xl font-bold tracking-tight">
          {t("auth.resetTitle")}
        </h1>
        <p className="notice-danger mt-4">{t("auth.resetInvalid")}</p>
        <Link href="/forgot-password" className="btn-primary mt-5">
          {t("auth.sendReset")}
        </Link>
      </div>
    );
  }

  if (status === "success") {
    return (
      <div className="animate-fade-up text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
          <CheckCircle2 className="h-7 w-7" />
        </div>
        <h1 className="mt-5 text-2xl font-bold tracking-tight">
          {t("auth.resetTitle")}
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">
          {t("auth.resetSuccess")}
        </p>
        <Link href="/login" className="btn-primary mt-6">
          {t("auth.loginButton")}
        </Link>
      </div>
    );
  }

  return (
    <div className="animate-fade-up">
      <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
        {t("auth.resetTitle")}
      </h1>
      <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">
        {t("auth.forgotSubtitle")}
      </p>

      {error ? (
        <p className="notice-danger mt-5 flex items-start gap-2">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
        </p>
      ) : null}

      <form onSubmit={onSubmit} className="mt-6 space-y-4">
        <div>
          <label htmlFor="new-password" className="label">
            {t("auth.newPassword")}
          </label>
          <input
            id="new-password"
            type="password"
            autoComplete="new-password"
            className="input"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            minLength={8}
            required
            disabled={loading}
          />
        </div>
        <div>
          <label htmlFor="confirm-password" className="label">
            {t("auth.confirmPassword")}
          </label>
          <input
            id="confirm-password"
            type="password"
            autoComplete="new-password"
            className="input"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            minLength={8}
            required
            disabled={loading}
          />
        </div>
        <button type="submit" className="btn-primary w-full" disabled={loading}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          {loading ? t("common.saving") : t("auth.updatePassword")}
        </button>
      </form>
    </div>
  );
}
