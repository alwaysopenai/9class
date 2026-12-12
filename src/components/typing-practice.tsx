"use client";

import Link from "next/link";
import { useState } from "react";
import { Keyboard, Play } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { useI18n } from "@/components/i18n-provider";
import { countWords, formatDateTime } from "@/lib/i18n";
import { cleanTypingText } from "@/lib/typing-text";
import type { TypingPassage, TypingResult } from "@/lib/types";

export function TypingPractice({
  passages,
  initialHistory,
}: {
  passages: TypingPassage[];
  initialHistory: TypingResult[];
  userId: string;
}) {
  const { locale, t } = useI18n();
  const [selectedId, setSelectedId] = useState(passages[0]?.id ?? "");

  const passage =
    passages.find((item) => item.id === selectedId) ?? passages[0] ?? null;
  const history = initialHistory;

  const attempts = history.length;
  const bestWpm = attempts
    ? Math.max(...history.map((item) => Number(item.wpm)))
    : 0;
  const avgAccuracy = attempts
    ? Math.round(
        (history.reduce((sum, item) => sum + Number(item.accuracy), 0) /
          attempts) *
          10,
      ) / 10
    : 0;

  if (!passage) {
    return (
      <div className="space-y-6">
        <PageHeader
          title={t("typing.title")}
          subtitle={t("typing.subtitle")}
          eyebrow={t("nav.typing")}
        />
        <EmptyState
          icon={<Keyboard className="h-6 w-6" />}
          title={t("typing.noPassages")}
          body={t("typing.subtitle")}
        />
      </div>
    );
  }

  const cleanText = cleanTypingText(passage.text);
  const preview =
    cleanText.length > 420 ? `${cleanText.slice(0, 420)}…` : cleanText;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("typing.title")}
        subtitle={t("typing.subtitle")}
        eyebrow={t("nav.typing")}
      />

      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <section className="card overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-stone-200 p-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <label htmlFor="typing-passage" className="label !mb-1">
                {t("typing.passage")}
              </label>
              <select
                id="typing-passage"
                className="select !w-auto max-w-full text-sm"
                value={selectedId}
                onChange={(event) => setSelectedId(event.target.value)}
              >
                {passages.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.subject} — Ch {item.chapter_no}: {item.chapter_title}
                  </option>
                ))}
              </select>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t("typing.words", { count: countWords(cleanText) })} ·{" "}
              {cleanText.length} {t("common.chars")}
            </p>
          </div>

          <div className="p-5 sm:p-6">
            <div className="rounded-2xl border border-stone-200 bg-stone-50/80 p-4 dark:border-slate-800 dark:bg-slate-950/40">
              <p className="mb-2 text-[11px] font-medium uppercase tracking-wide text-slate-400">
                {t("typing.source", {
                  subject: passage.subject,
                  chapter: passage.chapter_no,
                  title: passage.chapter_title,
                })}
              </p>
              <p className="whitespace-pre-wrap font-mono text-sm leading-7 text-slate-600 dark:text-slate-300">
                {preview}
              </p>
            </div>

            <p className="mt-4 text-xs leading-5 text-slate-500 dark:text-slate-400">
              {t("typing.tapToType")}
            </p>

            <div className="mt-4">
              <Link
                href={`/typing/test/${passage.id}`}
                className="btn-primary"
              >
                <Play className="h-4 w-4" />
                {t("typing.startTest")}
              </Link>
            </div>
          </div>
        </section>

        <aside className="space-y-4">
          <section className="card p-5">
            <h2 className="section-title">{t("typing.historyTitle")}</h2>
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              <div className="rounded-xl bg-stone-50 px-3 py-2.5 dark:bg-slate-800/60">
                <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
                  {t("typing.bestWpm")}
                </p>
                <p className="mt-0.5 text-xl font-semibold">{bestWpm}</p>
              </div>
              <div className="rounded-xl bg-stone-50 px-3 py-2.5 dark:bg-slate-800/60">
                <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
                  {t("typing.avgAccuracy")}
                </p>
                <p className="mt-0.5 text-xl font-semibold">{avgAccuracy}%</p>
              </div>
            </div>

            {history.length === 0 ? (
              <p className="mt-4 rounded-xl border border-dashed border-stone-300 px-3.5 py-3 text-xs leading-5 text-slate-500 dark:border-slate-700 dark:text-slate-400">
                {t("typing.historyEmpty")}
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-stone-200 dark:divide-slate-800">
                {history.slice(0, 10).map((item) => {
                  const source = passages.find(
                    (candidate) => candidate.id === item.passage_id,
                  );
                  return (
                    <li key={`${item.id}-${item.created_at}`} className="py-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold">
                          {item.wpm} {t("typing.wpm")}
                        </span>
                        <span className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                          {Math.round(Number(item.accuracy))}%
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-slate-400">
                        {source
                          ? `${source.subject} · Ch ${source.chapter_no}`
                          : item.passage_id}{" "}
                        · {formatDateTime(item.created_at, locale)}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <p className="rounded-xl border border-stone-200 bg-white px-4 py-3 text-xs leading-6 text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
            {t("typing.source", {
              subject: passage.subject,
              chapter: passage.chapter_no,
              title: passage.chapter_title,
            })}
          </p>
        </aside>
      </div>
    </div>
  );
}
