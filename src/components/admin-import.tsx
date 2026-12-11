"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Database,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { useI18n } from "@/components/i18n-provider";

export function AdminImport({
  serviceRoleConfigured,
}: {
  serviceRoleConfigured: boolean;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const [force, setForce] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<{
    chapters: number;
    subjects: number;
  } | null>(null);

  async function runImport() {
    setLoading(true);
    setError("");
    setDone(null);
    try {
      const response = await fetch("/api/admin/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ force }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        chapters?: number;
        subjects?: number;
        detail?: string;
      };
      if (
        !response.ok ||
        typeof payload.chapters !== "number" ||
        typeof payload.subjects !== "number"
      ) {
        setError(
          response.status === 503
            ? t("admin.serviceKeyMissing")
            : payload.detail || t("admin.importFailed"),
        );
        return;
      }
      setDone({
        chapters: payload.chapters,
        subjects: payload.subjects,
      });
      router.refresh();
    } catch {
      setError(t("errors.network"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="card p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
          <Database className="h-5 w-5" />
        </span>
        <div>
          <h2 className="section-title">{t("admin.importTitle")}</h2>
          <p className="section-subtitle">{t("admin.importBody")}</p>
        </div>
      </div>

      {!serviceRoleConfigured ? (
        <p className="notice mt-4">{t("admin.serviceKeyMissing")}</p>
      ) : null}
      {error ? (
        <p className="notice-danger mt-4 flex items-start gap-2">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
        </p>
      ) : null}
      {done ? (
        <p className="notice-info mt-4 flex items-start gap-2">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          {t("admin.importDone", {
            chapters: done.chapters,
            subjects: done.subjects,
          })}
        </p>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center gap-4">
        <button
          type="button"
          onClick={runImport}
          disabled={loading || !serviceRoleConfigured}
          className="btn-primary"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <RefreshCw className="h-4 w-4" />
          )}
          {loading ? t("admin.importing") : t("admin.importButton")}
        </button>
        <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
          <input
            type="checkbox"
            checked={force}
            onChange={(event) => setForce(event.target.checked)}
            className="h-4 w-4 rounded accent-emerald-600"
            disabled={loading}
          />
          {t("admin.importForce")}
        </label>
      </div>

      <p className="mt-3 text-xs leading-5 text-slate-400">
        {t("admin.dataNote")}
      </p>
    </section>
  );
}
