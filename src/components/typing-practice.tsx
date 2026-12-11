"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Keyboard,
  Loader2,
  RotateCcw,
  Timer,
  Trophy,
  Zap,
} from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { useI18n } from "@/components/i18n-provider";
import { MAX_TYPING_RESULT_WPM } from "@/lib/constants";
import { countWords, formatDateTime } from "@/lib/i18n";
import { getBrowserSupabase } from "@/lib/supabase/client";
import type { TypingPassage, TypingResult } from "@/lib/types";

interface LocalResult {
  wpm: number;
  accuracy: number;
  duration_seconds: number;
  created_at: string;
}

function computeStats(target: string, typed: string, elapsedMs: number) {
  let correct = 0;
  const total = Math.min(typed.length, target.length);
  for (let index = 0; index < total; index += 1) {
    if (typed[index] === target[index]) correct += 1;
  }
  const seconds = Math.max(1, elapsedMs / 1000);
  const wpm = Math.min(
    MAX_TYPING_RESULT_WPM,
    Math.max(0, Math.round(correct / 5 / (seconds / 60))),
  );
  const accuracy =
    typed.length > 0
      ? Math.round((correct / typed.length) * 1000) / 10
      : 100;
  return { correct, seconds, wpm, accuracy };
}

function finalStats(target: string, typed: string, elapsedMs: number) {
  const total = target.length || 1;
  let correct = 0;
  for (let index = 0; index < target.length; index += 1) {
    if (typed[index] === target[index]) correct += 1;
  }
  const seconds = Math.max(1, Math.round(elapsedMs / 1000));
  const wpm = Math.min(
    MAX_TYPING_RESULT_WPM,
    Math.max(0, Math.round(correct / 5 / (seconds / 60))),
  );
  const accuracy = Math.round((correct / total) * 1000) / 10;
  return { wpm, accuracy, duration_seconds: seconds };
}

export function TypingPractice({
  passages,
  initialHistory,
  userId,
}: {
  passages: TypingPassage[];
  initialHistory: TypingResult[];
  userId: string;
}) {
  const { locale, t } = useI18n();
  const [selectedId, setSelectedId] = useState(passages[0]?.id ?? "");
  const [input, setInput] = useState("");
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState<number>(() => Date.now());
  const [finished, setFinished] = useState<LocalResult | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [pasteNotice, setPasteNotice] = useState("");
  const [history, setHistory] = useState<TypingResult[]>(initialHistory);
  const savedRef = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const startedRef = useRef<number | null>(null);
  const finishedRef = useRef(false);

  const passage =
    passages.find((item) => item.id === selectedId) ?? passages[0] ?? null;

  useEffect(() => {
    if (!startedAt || finished) return;
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [finished, startedAt]);

  useEffect(() => {
    setInput("");
    setStartedAt(null);
    startedRef.current = null;
    finishedRef.current = false;
    setFinished(null);
    setError("");
    setPasteNotice("");
    setNow(Date.now());
    savedRef.current = false;
  }, [selectedId]);

  const target = passage?.text ?? "";
  const elapsedMs = startedAt ? Math.max(0, now - startedAt) : 0;
  const live = useMemo(
    () => computeStats(target, input, elapsedMs),
    [elapsedMs, input, target],
  );
  const progress = target ? Math.min(100, (input.length / target.length) * 100) : 0;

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

  async function saveResult(result: LocalResult) {
    if (savedRef.current || !passage) return;
    savedRef.current = true;
    setSaving(true);
    try {
      const supabase = getBrowserSupabase();
      const { data, error: saveError } = await supabase
        .from("typing_results")
        .insert({
          user_id: userId,
          passage_id: passage.id,
          wpm: result.wpm,
          accuracy: result.accuracy,
          duration_seconds: result.duration_seconds,
        })
        .select("*")
        .single();
      if (saveError || !data) {
        savedRef.current = false;
        setError(t("typing.saveFailed"));
        return;
      }
      setHistory((current) => [data as TypingResult, ...current]);
    } catch {
      savedRef.current = false;
      setError(t("typing.saveFailed"));
    } finally {
      setSaving(false);
    }
  }

  function finish(typedValue: string) {
    if (!passage || finishedRef.current) return;
    const began = startedRef.current ?? Date.now();
    const result = finalStats(
      passage.text,
      typedValue,
      Math.max(1000, Date.now() - began),
    );
    finishedRef.current = true;
    const createdAt = new Date().toISOString();
    setFinished({ ...result, created_at: createdAt });
    setError("");
    void saveResult({ ...result, created_at: createdAt });
  }

  function onChange(value: string) {
    if (finishedRef.current) return;
    setInput(value);
    if (!startedRef.current) {
      const nowValue = Date.now();
      startedRef.current = nowValue;
      setStartedAt(nowValue);
      setNow(nowValue);
    }
    if (value.length >= target.length && target.length > 0) {
      finish(value);
    }
  }

  function reset() {
    setInput("");
    setStartedAt(null);
    startedRef.current = null;
    finishedRef.current = false;
    setFinished(null);
    setError("");
    setPasteNotice("");
    setNow(Date.now());
    savedRef.current = false;
    textareaRef.current?.focus();
  }

  function nextPassage() {
    const index = passages.findIndex((item) => item.id === selectedId);
    const next = passages[(index + 1) % passages.length];
    if (next) setSelectedId(next.id);
  }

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

  const displayWpm = finished?.wpm ?? live.wpm;
  const displayAccuracy = finished?.accuracy ?? live.accuracy;
  const displaySeconds = finished?.duration_seconds ?? Math.round(live.seconds);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("typing.title")}
        subtitle={t("typing.subtitle")}
        eyebrow={t("nav.typing")}
        action={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={reset}
              className="btn-secondary btn-sm"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {t("typing.reset")}
            </button>
            <button
              type="button"
              onClick={nextPassage}
              className="btn-primary btn-sm"
            >
              <Keyboard className="h-3.5 w-3.5" />
              {t("typing.tryAgain")}
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="stat-card">
          <Zap className="h-[18px] w-[18px] text-amber-600 dark:text-amber-400" />
          <p className="stat-value mt-2">{displayWpm}</p>
          <p className="stat-label">{t("typing.wpm")}</p>
        </div>
        <div className="stat-card">
          <Trophy className="h-[18px] w-[18px] text-emerald-600 dark:text-emerald-400" />
          <p className="stat-value mt-2">{displayAccuracy}%</p>
          <p className="stat-label">{t("typing.accuracy")}</p>
        </div>
        <div className="stat-card">
          <Timer className="h-[18px] w-[18px] text-sky-600 dark:text-sky-400" />
          <p className="stat-value mt-2">{displaySeconds}s</p>
          <p className="stat-label">{t("typing.time")}</p>
        </div>
        <div className="stat-card">
          <Keyboard className="h-[18px] w-[18px] text-violet-600 dark:text-violet-400" />
          <p className="stat-value mt-2">{attempts}</p>
          <p className="stat-label">{t("typing.attempts")}</p>
        </div>
      </div>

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
              {t("typing.words", { count: countWords(passage.text) })} ·{" "}
              {passage.characters} {t("common.chars")}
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
              <div className="max-h-64 overflow-y-auto whitespace-pre-wrap font-mono text-sm leading-7">
                {target.split("").map((character, index) => {
                  const typed = input[index];
                  const isCurrent = index === input.length && !finished;
                  const className =
                    typed === undefined
                      ? isCurrent
                        ? "rounded bg-emerald-100 text-slate-900 dark:bg-emerald-900/60 dark:text-white"
                        : "text-slate-400 dark:text-slate-500"
                      : typed === character
                        ? "text-emerald-700 dark:text-emerald-300"
                        : "bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300";
                  return (
                    <span key={index} className={className}>
                      {character === "\n" ? "↵\n" : character}
                    </span>
                  );
                })}
              </div>
            </div>

            <div className="mt-4">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-500 dark:text-slate-400">
                  {t("typing.start")}
                </span>
                <span className="font-semibold text-slate-600 dark:text-slate-300">
                  {Math.round(progress)}%
                </span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-stone-100 dark:bg-slate-800">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>

            <textarea
              ref={textareaRef}
              className="textarea mt-4 min-h-36 font-mono text-sm leading-7"
              value={input}
              onChange={(event) => onChange(event.target.value)}
              onPaste={(event) => {
                event.preventDefault();
                setPasteNotice(t("typing.pasteBlocked"));
                window.setTimeout(() => setPasteNotice(""), 2500);
              }}
              placeholder={t("typing.placeholder")}
              disabled={Boolean(finished)}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
            />

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => finish(input)}
                disabled={!input || Boolean(finished)}
                className="btn-secondary btn-sm"
              >
                {t("typing.finish")}
              </button>
              {saving ? (
                <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  {t("typing.saving")}
                </span>
              ) : null}
              {pasteNotice ? (
                <span className="badge-amber">{pasteNotice}</span>
              ) : null}
            </div>

            {error ? (
              <p className="notice-danger mt-4 flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                {error}
              </p>
            ) : null}

            {finished ? (
              <div className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-900 dark:bg-emerald-950/40">
                <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-100">
                  {t("typing.completeTitle")}
                </p>
                <p className="mt-1 text-sm leading-6 text-emerald-800 dark:text-emerald-200">
                  {t("typing.result", {
                    wpm: finished.wpm,
                    accuracy: finished.accuracy,
                  })}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={reset}
                    className="btn-secondary btn-sm"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    {t("typing.reset")}
                  </button>
                  <button
                    type="button"
                    onClick={nextPassage}
                    className="btn-primary btn-sm"
                  >
                    {t("typing.tryAgain")}
                  </button>
                </div>
              </div>
            ) : null}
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
