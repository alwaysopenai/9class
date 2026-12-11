"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock3,
  Loader2,
  RotateCcw,
  Sparkles,
  XCircle,
} from "lucide-react";
import { useI18n } from "@/components/i18n-provider";
import type {
  TestAnswers,
  TestResult,
  TestRow,
  WrittenQuestion,
} from "@/lib/types";
import type { TranslationKey } from "@/lib/i18n";

interface ClientMcq {
  question: string;
  options: string[];
}

interface ClientQuestions {
  mcqs: ClientMcq[];
  written: Array<Pick<WrittenQuestion, "question" | "marks">>;
}

export interface ClientTest {
  id: string;
  status: TestRow["status"];
  questions: ClientQuestions | null;
  answers: TestAnswers | null;
  result: TestResult | null;
  score: number | null;
}

type Answers = {
  mcqs: Array<number | null>;
  written: string[];
};

function emptyAnswers(questions: ClientQuestions | null): Answers {
  return {
    mcqs: Array.from({ length: questions?.mcqs.length ?? 10 }, () => null),
    written: Array.from({ length: questions?.written.length ?? 3 }, () => ""),
  };
}

function fromSaved(
  questions: ClientQuestions | null,
  saved: TestAnswers | null,
): Answers {
  const blank = emptyAnswers(questions);
  if (!saved) return blank;
  return {
    mcqs: blank.mcqs.map((value, index) => {
      const candidate = saved.mcqs?.[index];
      return typeof candidate === "number" ? candidate : value;
    }),
    written: blank.written.map(
      (value, index) => saved.written?.[index] ?? value,
    ),
  };
}

function errorKeyFor(status: number, code?: string): TranslationKey {
  if (code === "service_role_missing") return "errors.serviceRoleMissing";
  if (status === 503) return "test.noAi";
  if (status === 429) return "errors.rateLimited";
  if (status === 401) return "errors.unauthorized";
  return "errors.aiFailed";
}

export function TestRunner({
  test,
  chapterTitle,
  chapterNumber,
  aiConfigured,
}: {
  test: ClientTest;
  chapterTitle: string;
  chapterNumber: number;
  aiConfigured: boolean;
}) {
  const { t } = useI18n();
  const [status, setStatus] = useState<TestRow["status"]>(test.status);
  const [result, setResult] = useState<TestResult | null>(test.result);
  const [score, setScore] = useState<number | null>(test.score);
  const [answers, setAnswers] = useState<Answers>(() =>
    fromSaved(test.questions, test.answers),
  );
  const [submitting, setSubmitting] = useState(false);
  const [marking, setMarking] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const questions = test.questions;
  const draftKey = `nineclass-test-${test.id}`;

  useEffect(() => {
    if (status !== "ready" || !questions) return;
    try {
      const raw = window.localStorage.getItem(draftKey);
      if (!raw) return;
      const saved = JSON.parse(raw) as Answers;
      if (
        Array.isArray(saved.mcqs) &&
        Array.isArray(saved.written) &&
        saved.mcqs.length === questions.mcqs.length &&
        saved.written.length === questions.written.length
      ) {
        setAnswers(saved);
      }
    } catch {
      // A broken local draft is ignored; the DB copy remains authoritative.
    }
  }, [draftKey, questions, status]);

  useEffect(() => {
    if (status !== "ready") return;
    try {
      window.localStorage.setItem(draftKey, JSON.stringify(answers));
    } catch {
      // Local draft saving is a convenience, not a requirement.
    }
  }, [answers, draftKey, status]);

  const answeredMcqs = answers.mcqs.filter(
    (value) => typeof value === "number",
  ).length;
  const answeredWritten = answers.written.filter(
    (value) => value.trim().length > 0,
  ).length;
  const allAnswered =
    questions !== null &&
    answeredMcqs === questions.mcqs.length &&
    answeredWritten === questions.written.length;

  const completedPercent = useMemo(() => {
    if (!questions) return 0;
    const total = questions.mcqs.length + questions.written.length;
    return total ? Math.round(((answeredMcqs + answeredWritten) / total) * 100) : 0;
  }, [answeredMcqs, answeredWritten, questions]);

  async function submit() {
    if (!questions) return;
    setError("");
    setNotice("");
    if (!allAnswered) {
      setError(t("test.answerAll"));
      return;
    }
    setSubmitting(true);
    try {
      const response = await fetch(`/api/tests/${test.id}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          answers: {
            mcqs: answers.mcqs,
            written: answers.written,
          },
        }),
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => ({}))) as {
          code?: string;
        };
        setError(
          payload.code === "service_role_missing"
            ? t("errors.serviceRoleMissing")
            : response.status === 429
              ? t("errors.rateLimited")
              : t("test.submitFailed"),
        );
        return;
      }
      try {
        window.localStorage.removeItem(draftKey);
      } catch {
        // Ignore storage restrictions.
      }
      setStatus("submitted");
      setNotice(t("test.answersSaved"));
      await mark();
    } catch {
      setError(t("errors.network"));
    } finally {
      setSubmitting(false);
    }
  }

  async function mark() {
    setError("");
    if (!aiConfigured) {
      setError(t("test.noAi"));
      return;
    }
    setMarking(true);
    try {
      const response = await fetch(`/api/tests/${test.id}/mark`, {
        method: "POST",
      });
      const payload = (await response.json().catch(() => ({}))) as {
        result?: TestResult;
        score?: number;
        code?: string;
      };
      if (!response.ok || !payload.result) {
        setError(t(errorKeyFor(response.status, payload.code)));
        return;
      }
      setResult(payload.result);
      setScore(
        typeof payload.score === "number" ? payload.score : payload.result.score,
      );
      setStatus("marked");
      setNotice("");
    } catch {
      setError(t("errors.network"));
    } finally {
      setMarking(false);
    }
  }

  const backLink = (
    <Link
      href="/tests"
      className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
    >
      <ArrowLeft className="flip-rtl h-4 w-4" />
      {t("test.back")}
    </Link>
  );

  if (!questions) {
    return (
      <div className="space-y-6">
        {backLink}
        <div className="card p-6">
          <h1 className="text-xl font-semibold">{t("test.title")}</h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            {t("test.noQuestions")}
          </p>
        </div>
      </div>
    );
  }

  if (status === "marked" && result) {
    return (
      <div className="space-y-7">
        {backLink}

        <header className="card overflow-hidden">
          <div className="hero-grid p-6 sm:p-8">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-400">
              {t("test.resultTitle")}
            </p>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {chapterNumber
                ? t("tests.forChapter", {
                    number: chapterNumber,
                    title: chapterTitle,
                  })
                : t("test.title")}
            </h1>
            <div className="mt-6 grid gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-stone-200/80 bg-white/85 p-4 dark:border-slate-800 dark:bg-slate-900/80">
                <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                  {t("test.scoreLabel")}
                </p>
                <p className="mt-1 text-4xl font-bold tracking-tight text-emerald-700 dark:text-emerald-300">
                  {Math.round(Number(score ?? result.score))}%
                </p>
              </div>
              <div className="rounded-2xl border border-stone-200/80 bg-white/85 p-4 dark:border-slate-800 dark:bg-slate-900/80">
                <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                  {t("test.correctMcqs")}
                </p>
                <p className="mt-1 text-2xl font-semibold text-slate-900 dark:text-white">
                  {result.mcq_correct} / {result.mcq_total}
                </p>
              </div>
              <div className="rounded-2xl border border-stone-200/80 bg-white/85 p-4 dark:border-slate-800 dark:bg-slate-900/80">
                <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                  {t("test.writtenMarks")}
                </p>
                <p className="mt-1 text-2xl font-semibold text-slate-900 dark:text-white">
                  {result.written_awarded} / {result.written_total}
                </p>
              </div>
            </div>
          </div>
        </header>

        <div className="grid gap-4 lg:grid-cols-2">
          <section className="card p-5">
            <h2 className="section-title">{t("test.strongAreas")}</h2>
            {result.strong_areas.length ? (
              <ul className="mt-3 space-y-2">
                {result.strong_areas.map((area) => (
                  <li
                    key={area}
                    className="flex items-start gap-2 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    {area}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                {t("common.none")}
              </p>
            )}
          </section>

          <section className="card p-5">
            <h2 className="section-title">{t("test.weakAreas")}</h2>
            {result.weak_areas.length ? (
              <ul className="mt-3 space-y-2">
                {result.weak_areas.map((area) => (
                  <li
                    key={area}
                    className="flex items-start gap-2 rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    {area}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                {t("common.none")}
              </p>
            )}
          </section>
        </div>

        <section className="card p-5 sm:p-6">
          <h2 className="section-title">{t("test.overallFeedback")}</h2>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-slate-600 dark:text-slate-300">
            {result.overall_feedback}
          </p>
          {result.mistakes.length ? (
            <>
              <h3 className="mt-6 text-sm font-semibold text-slate-900 dark:text-white">
                {t("test.mistakes")}
              </h3>
              <ul className="mt-2 space-y-2">
                {result.mistakes.map((mistake) => (
                  <li
                    key={mistake}
                    className="flex items-start gap-2 rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm leading-6 text-rose-900 dark:bg-rose-950/40 dark:text-rose-200"
                  >
                    <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    {mistake}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </section>

        <section className="card p-5 sm:p-6">
          <h2 className="section-title">{t("test.mcqFeedback")}</h2>
          <div className="mt-4 space-y-3">
            {result.mcq_results.map((item) => {
              const question = questions.mcqs[item.index];
              if (!question) return null;
              return (
                <div
                  key={item.index}
                  className="rounded-2xl border border-stone-200 p-4 dark:border-slate-800"
                >
                  <div className="flex items-start gap-3">
                    <span
                      className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                        item.correct
                          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                          : "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300"
                      }`}
                    >
                      {item.correct ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium leading-6 text-slate-800 dark:text-slate-100">
                        {item.index + 1}. {question.question}
                      </p>
                      <div className="mt-2 grid gap-2 sm:grid-cols-2">
                        <p className="rounded-lg bg-stone-50 px-3 py-2 text-xs leading-5 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
                          <span className="font-semibold">
                            {t("test.yourChoice")}:
                          </span>{" "}
                          {item.selected === null
                            ? t("test.unanswered")
                            : question.options[item.selected] ?? "—"}
                        </p>
                        <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs leading-5 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
                          <span className="font-semibold">
                            {t("test.correctAnswer")}:
                          </span>{" "}
                          {question.options[item.correct_index] ?? "—"}
                        </p>
                      </div>
                      {item.explanation ? (
                        <p className="mt-2 text-xs leading-6 text-slate-500 dark:text-slate-400">
                          <span className="font-semibold">
                            {t("test.explanation")}:
                          </span>{" "}
                          {item.explanation}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="card p-5 sm:p-6">
          <h2 className="section-title">{t("test.writtenFeedback")}</h2>
          <div className="mt-4 space-y-4">
            {result.written_results.map((item) => {
              const question = questions.written[item.index];
              if (!question) return null;
              return (
                <div
                  key={item.index}
                  className="rounded-2xl border border-stone-200 p-4 dark:border-slate-800"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="text-sm font-medium leading-6 text-slate-800 dark:text-slate-100">
                      {item.index + 1}. {question.question}
                    </p>
                    <span className="badge-emerald">
                      {t("test.marksAwarded", {
                        awarded: item.marks_awarded,
                        max: item.max_marks,
                      })}
                    </span>
                  </div>
                  <p className="mt-3 whitespace-pre-wrap rounded-xl bg-stone-50 px-3.5 py-3 text-sm leading-7 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
                    {item.answer}
                  </p>
                  <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-300">
                    {item.feedback}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        <div className="flex flex-wrap gap-3">
          <Link href="/tests" className="btn-primary">
            {t("test.returnToTests")}
          </Link>
          <Link href="/subjects" className="btn-secondary">
            {t("tests.browseSubjects")}
          </Link>
        </div>
      </div>
    );
  }

  if (status === "submitted" || status === "failed" || status === "marking") {
    return (
      <div className="space-y-6">
        {backLink}
        <header className="card p-6">
          <p className="badge-amber">
            <Clock3 className="h-3.5 w-3.5" />
            {status === "failed" ? t("tests.status.failed") : t("test.pending")}
          </p>
          <h1 className="mt-3 text-2xl font-bold tracking-tight">
            {chapterNumber
              ? t("tests.forChapter", {
                  number: chapterNumber,
                  title: chapterTitle,
                })
              : t("test.title")}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500 dark:text-slate-400">
            {t("test.answersSavedBody")}
          </p>

          {notice ? <p className="notice-info mt-4">{notice}</p> : null}
          {error ? <p className="notice-danger mt-4">{error}</p> : null}
          {!aiConfigured ? <p className="notice mt-4">{t("test.noAi")}</p> : null}

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={mark}
              disabled={marking || !aiConfigured}
              className="btn-primary"
            >
              {marking ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RotateCcw className="h-4 w-4" />
              )}
              {marking ? t("test.marking") : t("test.retryMark")}
            </button>
            <Link href="/tests" className="btn-secondary">
              {t("test.returnToTests")}
            </Link>
          </div>
        </header>

        {marking ? (
          <div className="card p-6">
            <div className="flex items-center gap-3 text-sm text-slate-600 dark:text-slate-300">
              <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
              <div>
                <p className="font-semibold">{t("test.marking")}</p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {t("test.markingBody")}
                </p>
              </div>
            </div>
          </div>
        ) : null}

        <section className="card p-5 sm:p-6">
          <h2 className="section-title">{t("test.writtenTitle")}</h2>
          <div className="mt-4 space-y-4">
            {questions.written.map((question, index) => (
              <div
                key={index}
                className="rounded-2xl border border-stone-200 p-4 dark:border-slate-800"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-medium leading-6">
                    {index + 1}. {question.question}
                  </p>
                  <span className="badge-neutral">
                    {t("test.marks", { count: question.marks })}
                  </span>
                </div>
                <p className="mt-3 whitespace-pre-wrap rounded-xl bg-stone-50 px-3.5 py-3 text-sm leading-7 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
                  {answers.written[index]}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {backLink}

      <header className="card p-6 sm:p-7">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-400">
          {t("test.mcqTitle")} + {t("test.writtenTitle")}
        </p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight">
          {chapterNumber
            ? t("tests.forChapter", {
                number: chapterNumber,
                title: chapterTitle,
              })
            : t("test.title")}
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500 dark:text-slate-400">
          {t("test.aiGenerated")}
        </p>
        <div className="mt-4 flex items-center gap-3">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-stone-200 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-emerald-600 transition-all"
              style={{ width: `${completedPercent}%` }}
            />
          </div>
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            {answeredMcqs + answeredWritten}/{questions.mcqs.length + questions.written.length}
          </span>
        </div>
      </header>

      {error ? (
        <p className="notice-danger flex items-start gap-2">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
        </p>
      ) : null}
      {!aiConfigured ? <p className="notice">{t("chapter.aiRequired")}</p> : null}

      <section className="card p-5 sm:p-6">
        <h2 className="section-title">{t("test.mcqTitle")}</h2>
        <p className="section-subtitle">{t("test.mcqHint")}</p>
        <div className="mt-5 space-y-5">
          {questions.mcqs.map((question, index) => (
            <fieldset
              key={index}
              className="rounded-2xl border border-stone-200 p-4 dark:border-slate-800"
            >
              <legend className="px-1 text-sm font-medium leading-6 text-slate-800 dark:text-slate-100">
                {index + 1}. {question.question}
              </legend>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {question.options.map((option, optionIndex) => {
                  const selected = answers.mcqs[index] === optionIndex;
                  return (
                    <label
                      key={optionIndex}
                      className={`flex cursor-pointer items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm leading-6 transition ${
                        selected
                          ? "border-emerald-500 bg-emerald-50 text-emerald-900 ring-1 ring-emerald-500 dark:bg-emerald-950/40 dark:text-emerald-100"
                          : "border-stone-200 hover:border-emerald-300 dark:border-slate-700 dark:hover:border-emerald-800"
                      }`}
                    >
                      <input
                        type="radio"
                        name={`mcq-${index}`}
                        value={optionIndex}
                        checked={selected}
                        onChange={() =>
                          setAnswers((current) => {
                            const mcqs = [...current.mcqs];
                            mcqs[index] = optionIndex;
                            return { ...current, mcqs };
                          })
                        }
                        className="mt-1 h-3.5 w-3.5 shrink-0 accent-emerald-600"
                      />
                      {option}
                    </label>
                  );
                })}
              </div>
            </fieldset>
          ))}
        </div>
      </section>

      <section className="card p-5 sm:p-6">
        <h2 className="section-title">{t("test.writtenTitle")}</h2>
        <p className="section-subtitle">{t("test.writtenHint")}</p>
        <div className="mt-5 space-y-5">
          {questions.written.map((question, index) => (
            <div key={index}>
              <div className="flex items-start justify-between gap-3">
                <label
                  htmlFor={`written-${index}`}
                  className="text-sm font-medium leading-6 text-slate-800 dark:text-slate-100"
                >
                  {index + 1}. {question.question}
                </label>
                <span className="badge-neutral shrink-0">
                  {question.marks}
                </span>
              </div>
              <textarea
                id={`written-${index}`}
                className="textarea mt-2"
                value={answers.written[index]}
                onChange={(event) =>
                  setAnswers((current) => {
                    const written = [...current.written];
                    written[index] = event.target.value.slice(0, 10000);
                    return { ...current, written };
                  })
                }
                placeholder={t("test.answerPlaceholder")}
                rows={6}
              />
            </div>
          ))}
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={submit}
          disabled={submitting || marking}
          className="btn-primary"
        >
          {submitting ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="h-4 w-4" />
          )}
          {submitting ? t("test.submitting") : t("test.submit")}
        </button>
        <Link href="/tests" className="btn-secondary">
          {t("common.cancel")}
        </Link>
        {answeredMcqs + answeredWritten > 0 ? (
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {t("test.answersSaved")} · {completedPercent}%
          </span>
        ) : null}
      </div>

      <p className="text-xs leading-5 text-slate-400 dark:text-slate-500">
        {t("test.aiGenerated")}
      </p>
    </div>
  );
}
