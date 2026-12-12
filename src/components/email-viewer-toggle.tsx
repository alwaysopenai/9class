"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Mail } from "lucide-react";
import { useI18n } from "@/components/i18n-provider";
import { getBrowserSupabase } from "@/lib/supabase/client";

/**
 * Admin-only control on a student's profile: allow or disallow that
 * student seeing emails on profile pages. The list lives in the
 * email_viewers table, whose row level security only lets the admin
 * read or change it, and the profile function checks it server-side.
 */
export function EmailViewerToggle({
  userId,
  adminId,
  initialAllowed,
}: {
  userId: string;
  adminId: string;
  initialAllowed: boolean;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const [allowed, setAllowed] = useState(initialAllowed);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function toggle() {
    if (busy) return;
    const next = !allowed;
    setBusy(true);
    setError("");
    setAllowed(next);
    try {
      const supabase = getBrowserSupabase();
      const { error: writeError } = next
        ? await supabase
            .from("email_viewers")
            .insert({ user_id: userId, granted_by: adminId })
        : await supabase
            .from("email_viewers")
            .delete()
            .eq("user_id", userId);
      if (writeError) throw writeError;
      router.refresh();
    } catch {
      setAllowed(!next);
      setError(t("profile.toggleFailed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
          <Mail className="h-[18px] w-[18px]" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="section-title">{t("profile.allowEmails")}</h2>
          <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
            {t("profile.allowEmailsBody")}
          </p>
          {error ? (
            <p className="mt-2 text-xs font-medium text-rose-600 dark:text-rose-400">
              {error}
            </p>
          ) : null}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <button
            type="button"
            role="switch"
            aria-checked={allowed}
            aria-label={t("profile.allowEmails")}
            onClick={() => void toggle()}
            disabled={busy}
            className={`relative h-7 w-12 rounded-full transition disabled:opacity-60 ${
              allowed
                ? "bg-emerald-600"
                : "bg-stone-300 dark:bg-slate-700"
            }`}
          >
            <span
              className={`absolute top-1 flex h-5 w-5 items-center justify-center rounded-full bg-white shadow transition-all ${
                allowed ? "start-6" : "start-1"
              }`}
            >
              {busy ? (
                <Loader2 className="h-3 w-3 animate-spin text-slate-500" />
              ) : null}
            </span>
          </button>
          <span
            className={`text-[11px] font-semibold ${
              allowed
                ? "text-emerald-700 dark:text-emerald-400"
                : "text-slate-400"
            }`}
          >
            {allowed ? t("profile.allowed") : t("profile.notAllowed")}
          </span>
        </div>
      </div>
    </section>
  );
}
