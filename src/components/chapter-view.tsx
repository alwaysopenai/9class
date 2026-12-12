"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  FileWarning,
  Lightbulb,
  ListChecks,
  Loader2,
  MessageCircle,
  Send,
  Sparkles,
} from "lucide-react";
import dynamic from "next/dynamic";

// Markdown rendering (react-markdown) is only needed for the AI
// summary/questions after a tap, so it loads lazily instead of
// weighing down the chapter page's first load.
const Markdown = dynamic(
  () => import("@/components/markdown").then((mod) => mod.Markdown),
  { ssr: false },
);
import { useI18n } from "@/components/i18n-provider";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { countWords, type TranslationKey } from "@/lib/i18n";
import { subjectNameKey } from "@/lib/subjects";
import type {
  AskAiResponse,
  Chapter,
  ImportantQuestion,
} from "@/lib/types";

type Tab = "read" | "summary" | "questions" | "ask";

interface AskEntry {
  question: string;
  answer: string;
  mode: "ai" | "excerpt";
  notice?: string;
}

function errorKeyFor(status: number, code?: string): TranslationKey {
  if (code === "service_role_missing") return "errors.serviceRoleMissing";
  if (status === 503) return "errors.aiNotConfigured";
  if (status === 429) return "errors.rateLimited";
  if (status === 422) return "chapter.noExcerpt";
  return "errors.aiFailed";
}

export function ChapterView({
  chapter,
  userId,
  initialStatus,
  aiConfigured,
}: {
  chapter: Chapter;
  userId: string;
  initialStatus: "completed" | "in_progress" | null;
  aiConfigured: boolean;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("read");
  const [status, setStatus] = useState(initialStatus);
  const [savingProgress, setSavingProgress] = useState(false);
  const [summary, setSummary] = useState(chapter.summary ?? "");
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState("");
  const [questions, setQuestions] = useState<ImportantQuestion[]>(
    Array.isArray(chapter.important_questions) ? chapter.important_questions : [],
  );
  const [questionsLoading, setQuestionsLoading] = useState(false);
  const [questionsError, setQuestionsError] = useState("");
  const [askInput, setAskInput] = useState("");
  const [askLoading, setAskLoading] = useState(false);
  const [askError, setAskError] = useState("");
  const [askHistory, setAskHistory] = useState<AskEntry[]>([]);
  const [testLoading, setTestLoading] = useState(false);
  const [testError, setTestError] = useState("");
  const startedRef = useRef(false);

  const loaded = chapter.status === "loaded" && Boolean(chapter.content_text.trim());
  const words = useMemo(() => countWords(chapter.content_text), [chapter.content_text]);

  useEffect(() => {
    if (!loaded || initialStatus || startedRef.current) return;
    startedRef.current = true;
    const supabase = getBrowserSupabase();
    void supabase
      .from("chapter_progress")
      .upsert(
        {
          user_id: userId,
          chapter_id: chapter.id,
          status: "in_progress",
          last_read_at: new Date().toISOString(),
        },
        { onConflict: "user_id,chapter_id" },
      )
      .then(() => setStatus((current) => current ?? "in_progress"));
  }, [chapter.id, initialStatus, loaded, userId]);

  async function markStudied() {
    setSavingProgress(true);
    try {
      const now = new Date().toISOString();
      const supabase = getBrowserSupabase();
      const { error } = await supabase.from("chapter_progress").upsert(
        {
          user_id: userId,
          chapter_id: chapter.id,
          status: "completed",
          last_read_at: now,
          completed_at: now,
        },
        { onConflict: "user_id,chapter_id" },
      );
      if (!error) setStatus("completed");
      router.refresh();
    } finally {
      setSavingProgress(false);
    }
  }

  async function generateSummary() {
    setSummaryError("");
    setSummaryLoading(true);
    try {
      const response = await fetch("/api/ai/summary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chapterId: chapter.id }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        summary?: string;
      };
      if (!response.ok || !payload.summary) {
        setSummaryError(t(errorKeyFor(response.status)));
        return;
      }
      setSummary(payload.summary);
    } catch {
      setSummaryError(t("errors.network"));
    } finally {
      setSummaryLoading(false);
    }
  }

  async function generateQuestions() {
    setQuestionsError("");
    setQuestionsLoading(true);
    try {
      const response = await fetch("/api/ai/questions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chapterId: chapter.id }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        questions?: ImportantQuestion[];
      };
      if (!response.ok || !Array.isArray(payload.questions)) {
        setQuestionsError(t(errorKeyFor(response.status)));
        return;
      }
      setQuestions(payload.questions);
    } catch {
      setQuestionsError(t("errors.network"));
    } finally {
      setQuestionsLoading(false);
    }
  }

  async function ask(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const question = askInput.trim();
    if (!question) return;
    setAskError("");
    setAskLoading(true);
    try {
      const response = await fetch("/api/ai/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chapterId: chapter.id, question }),
      });
      const payload = (await response.json().catch(() => ({}))) as
        | AskAiResponse
        | { error?: string };
      if (!response.ok || !("answer" in payload) || !payload.answer) {
        setAskError(t(errorKeyFor(response.status)));
        return;
      }
      setAskHistory((current) => [
        ...current,
        {
          question,
          answer: payload.answer,
          mode: payload.mode,
          notice: payload.notice,
        },
      ]);
      setAskInput("");
    } catch {
      setAskError(t("errors.network"));
    } finally {
      setAskLoading(false);
    }
  }

  async function generateTest() {
    setTestError("");
    setTestLoading(true);
    try {
      const response = await fetch("/api/tests/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chapterId: chapter.id }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        testId?: string;
        code?: string;
      };
      if (!response.ok || !payload.testId) {
        setTestError(t(errorKeyFor(response.status, payload.code)));
        return;
      }
      router.push(`/tests/${payload.testId}`);
      router.refresh();
    } catch {
      setTestError(t("errors.network"));
    } finally {
      setTestLoading(false);
    }
  }

  const tabs: Array<{ id: Tab; labelKey: TranslationKey; icon: typeof BookOpen }> = [
    { id: "read", labelKey: "chapter.tabRead", icon: BookOpen },
    { id: "summary", labelKey: "chapter.tabSummary", icon: Sparkles },
    { id: "questions", labelKey: "chapter.tabQuestions", icon: ListChecks },
    { id: "ask", labelKey: "chapter.tabAsk", icon: MessageCircle },
  ];

  return (
    <div className="space-y-6">
      <Link
        href={`/subjects/${chapter.subject_slug}`}
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
      >
        <ArrowLeft className="flip-rtl h-4 w-4" />
        {t("chapter.back")}
      </Link>

      <header className="card overflow-hidden">
        <div className="p-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="badge-emerald">
              {t(subjectNameKey(chapter.subject_slug))}
            </span>
            <span className="badge-neutral">
              {t("detail.chapter", { number: chapter.chapter_no })}
            </span>
            {status === "completed" ? (
              <span className="badge-emerald">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {t("chapter.studied")}
              </span>
            ) : status === "in_progress" ? (
              <span className="badge-neutral">{t("chapter.inProgress")}</span>
            ) : null}
            {loaded ? (
              <span className="badge-neutral">
                {t("chapter.wordCount", { count: words })}
              </span>
            ) : (
              <span className="badge-amber">
                <FileWarning className="h-3.5 w-3.5" />
                {t("detail.notLoaded")}
              </span>
            )}
          </div>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            {chapter.title}
          </h1>
          <div className="mt-2 space-y-1 text-xs text-slate-400">
            {chapter.source ? (
              <p>{t("chapter.sourceLabel", { source: chapter.source })}</p>
            ) : null}
            {chapter.source_pages ? (
              <p>{t("chapter.pagesLabel", { pages: chapter.source_pages.replace(/^PDF pages\s*/i, "") })}</p>
            ) : null}
          </div>

          {loaded ? (
            <div className="mt-5 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={markStudied}
                disabled={savingProgress || status === "completed"}
                className={status === "completed" ? "btn-secondary" : "btn-primary"}
              >
                {savingProgress ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : status === "completed" ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : null}
                {status === "completed"
                  ? t("chapter.studied")
                  : t("chapter.markStudied")}
              </button>
              <button
                type="button"
                onClick={generateTest}
                disabled={testLoading || !aiConfigured}
                className="btn-secondary"
                title={!aiConfigured ? t("chapter.aiRequired") : undefined}
              >
                {testLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ClipboardCheck className="h-4 w-4" />
                )}
                {testLoading ? t("chapter.makingTest") : t("chapter.makeTest")}
              </button>
            </div>
          ) : null}

          {testError ? <p className="notice-danger mt-3">{testError}</p> : null}
          {loaded ? (
            <p className="mt-3 text-xs leading-5 text-slate-400">
              {t("chapter.testNote")}
            </p>
          ) : null}
          {!aiConfigured ? (
            <p className="notice mt-4">{t("chapter.aiRequired")}</p>
          ) : null}
        </div>

        <div className="border-t border-stone-200 px-3 dark:border-slate-800">
          <div className="flex gap-1 overflow-x-auto py-2" role="tablist">
            {tabs.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === item.id}
                  onClick={() => setTab(item.id)}
                  className={`tab ${tab === item.id ? "tab-active" : ""}`}
                  disabled={!loaded}
                >
                  <Icon className="h-4 w-4" />
                  {t(item.labelKey)}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {!loaded ? (
        <div className="card flex flex-col items-center px-6 py-14 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300">
            <FileWarning className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-lg font-semibold">{t("chapter.notLoadedTitle")}</h2>
          <p className="mt-2 max-w-lg text-sm leading-6 text-slate-500 dark:text-slate-400">
            {t("chapter.notLoadedBody")}
          </p>
        </div>
      ) : null}

      {loaded && tab === "read" ? (
        <article className="card p-5 sm:p-7">
          <p className="mb-5 text-xs leading-5 text-slate-400">
            {t("chapter.contentNotice")}
          </p>
          <div className="chapter-text">{chapter.content_text}</div>
          <div className="mt-8 border-t border-stone-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={markStudied}
              disabled={savingProgress || status === "completed"}
              className={status === "completed" ? "btn-secondary" : "btn-primary"}
            >
              {status === "completed" ? (
                <CheckCircle2 className="h-4 w-4" />
              ) : null}
              {status === "completed"
                ? t("chapter.studied")
                : t("chapter.markStudied")}
            </button>
          </div>
        </article>
      ) : null}

      {loaded && tab === "summary" ? (
        <section className="card p-5 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="section-title">{t("chapter.summary")}</h2>
              <p className="section-subtitle">{t("chapter.summaryEmpty")}</p>
            </div>
            <button
              type="button"
              onClick={generateSummary}
              disabled={summaryLoading || !aiConfigured}
              className="btn-primary btn-sm"
            >
              {summaryLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              {summaryLoading
                ? t("chapter.summaryWorking")
                : summary
                  ? t("chapter.regenerateSummary")
                  : t("chapter.generateSummary")}
            </button>
          </div>
          {summaryError ? <p className="notice-danger mt-4">{summaryError}</p> : null}
          {!aiConfigured ? <p className="notice mt-4">{t("chapter.aiRequired")}</p> : null}
          {summary ? (
            <div className="mt-5">
              <span className="badge-emerald">
                {t("chapter.cached")}
              </span>
              <Markdown className="mt-4">{summary}</Markdown>
            </div>
          ) : (
            <p className="mt-5 rounded-xl bg-stone-50 px-4 py-4 text-sm text-slate-500 dark:bg-slate-800/50 dark:text-slate-400">
              {t("chapter.summaryEmpty")}
            </p>
          )}
        </section>
      ) : null}

      {loaded && tab === "questions" ? (
        <section className="card p-5 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="section-title">{t("chapter.questions")}</h2>
              <p className="section-subtitle">{t("chapter.questionsEmpty")}</p>
            </div>
            <button
              type="button"
              onClick={generateQuestions}
              disabled={questionsLoading || !aiConfigured}
              className="btn-primary btn-sm"
            >
              {questionsLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ListChecks className="h-3.5 w-3.5" />
              )}
              {questionsLoading
                ? t("chapter.questionsWorking")
                : t("common.generate")}
            </button>
          </div>
          {questionsError ? <p className="notice-danger mt-4">{questionsError}</p> : null}
          {!aiConfigured ? <p className="notice mt-4">{t("chapter.aiRequired")}</p> : null}
          {questions.length ? (
            <ol className="mt-5 space-y-3">
              {questions.map((question, index) => (
                <li
                  key={`${question.question}-${index}`}
                  className="rounded-xl border border-stone-200 p-4 dark:border-slate-800"
                >
                  <div className="flex items-start gap-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-stone-100 text-xs font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                      {index + 1}
                    </span>
                    <div>
                      <p className="text-sm font-medium leading-6 text-slate-800 dark:text-slate-100">
                        {question.question}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <span className="badge-neutral">
                          {question.type === "long"
                            ? t("chapter.long")
                            : t("chapter.short")}
                        </span>
                        {question.hint ? (
                          <span className="inline-flex items-start gap-1.5 text-xs leading-5 text-slate-400">
                            <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                            {question.hint}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-5 rounded-xl bg-stone-50 px-4 py-4 text-sm text-slate-500 dark:bg-slate-800/50 dark:text-slate-400">
              {t("chapter.questionsEmpty")}
            </p>
          )}
        </section>
      ) : null}

      {loaded && tab === "ask" ? (
        <section className="card p-5 sm:p-7">
          <h2 className="section-title">{t("chapter.askTitle")}</h2>
          <p className="section-subtitle">{t("chapter.askSubtitle")}</p>

          <div className="mt-5 space-y-4">
            {askHistory.length === 0 ? (
              <p className="rounded-xl bg-stone-50 px-4 py-4 text-sm leading-6 text-slate-500 dark:bg-slate-800/50 dark:text-slate-400">
                {aiConfigured ? t("chapter.askSubtitle") : t("chapter.excerptNotice")}
              </p>
            ) : (
              askHistory.map((entry, index) => (
                <div key={index} className="space-y-2.5">
                  <div className="flex justify-end">
                    <p className="max-w-[90%] rounded-2xl rounded-br-md bg-emerald-600 px-4 py-2.5 text-sm leading-6 text-white">
                      {entry.question}
                    </p>
                  </div>
                  <div className="rounded-2xl rounded-bl-md bg-stone-100 px-4 py-3 dark:bg-slate-800">
                    <div className="mb-1.5 flex items-center gap-2">
                      <span className="badge-neutral">
                        {entry.mode === "ai" ? t("common.ai") : t("chapter.excerpt")}
                      </span>
                    </div>
                    {entry.notice ? (
                      <p className="mb-2 text-xs leading-5 text-amber-700 dark:text-amber-300">
                        {t("chapter.excerptNotice")}
                      </p>
                    ) : null}
                    <p className="whitespace-pre-wrap text-sm leading-7 text-slate-700 dark:text-slate-200">
                      {entry.answer}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>

          {askError ? <p className="notice-danger mt-4">{askError}</p> : null}

          <form onSubmit={ask} className="mt-5 flex items-end gap-2">
            <textarea
              className="textarea min-h-[52px] flex-1"
              rows={2}
              value={askInput}
              onChange={(event) => setAskInput(event.target.value)}
              placeholder={t("chapter.askPlaceholder")}
              maxLength={1200}
              disabled={askLoading}
            />
            <button
              type="submit"
              className="btn-primary h-[46px] shrink-0"
              disabled={askLoading || !askInput.trim()}
            >
              {askLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="flip-rtl h-4 w-4" />
              )}
              {askLoading ? t("chapter.askWorking") : t("chapter.askButton")}
            </button>
          </form>
        </section>
      ) : null}
    </div>
  );
}
