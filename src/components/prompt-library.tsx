"use client";

import Link from "next/link";
import { Check, Copy, MessageCircle, Sparkles } from "lucide-react";
import { useState } from "react";
import { useI18n } from "@/components/i18n-provider";
import { STUDY_PROMPTS } from "@/data/study-prompts";

export function PromptLibrary() {
  const { t } = useI18n();
  const [copiedId, setCopiedId] = useState("");

  async function copyPrompt(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(""), 2000);
    } catch {
      // Clipboard permission can be blocked. The text stays selectable.
    }
  }

  return (
    <div className="space-y-5">
      <section className="card overflow-hidden">
        <div className="border-b border-stone-200 bg-gradient-to-br from-emerald-50 via-white to-amber-50 px-5 py-5 dark:border-slate-800 dark:from-emerald-950/40 dark:via-slate-900 dark:to-slate-900">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
              <Sparkles className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {t("chat.promptsTitle")}
              </h2>
              <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-600 dark:text-slate-300">
                {t("chat.promptsSubtitle")}
              </p>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <span className="badge-emerald">{t("chat.promptTipNew")}</span>
            <span className="badge-amber">{t("chat.promptTipExam")}</span>
            <span className="badge-neutral">{t("chat.promptTipTired")}</span>
          </div>
        </div>
        <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">
            {t("chat.promptPickerHint")}
          </p>
          <Link href="/chat" className="btn-secondary shrink-0">
            <MessageCircle className="h-4 w-4" />
            {t("chat.useInChat")}
          </Link>
        </div>
      </section>

      <div className="grid gap-4">
        {STUDY_PROMPTS.map((prompt, index) => (
          <section key={prompt.id} className="card p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-sm font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                  {index + 1}
                </span>
                <div className="min-w-0">
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    {prompt.name}
                  </h3>
                  <p className="mt-0.5 text-xs leading-5 text-slate-500 dark:text-slate-400">
                    {prompt.tip}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => copyPrompt(prompt.id, prompt.text)}
                className="btn-secondary shrink-0"
              >
                {copiedId === prompt.id ? (
                  <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
                {copiedId === prompt.id
                  ? t("chat.promptCopied")
                  : t("chat.copyPrompt")}
              </button>
            </div>
            <pre className="mt-4 max-h-72 overflow-y-auto whitespace-pre-wrap break-words rounded-xl bg-stone-50 p-4 font-sans text-sm leading-6 text-slate-700 dark:bg-slate-800/60 dark:text-slate-200">
              {prompt.text}
            </pre>
          </section>
        ))}
      </div>
    </div>
  );
}
