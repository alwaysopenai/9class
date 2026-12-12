"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Loader2,
  RotateCcw,
  Timer,
  Trophy,
  Zap,
} from "lucide-react";
import { useI18n } from "@/components/i18n-provider";
import { MAX_TYPING_RESULT_WPM } from "@/lib/constants";
import { cleanTypingText } from "@/lib/typing-text";
import { getBrowserSupabase } from "@/lib/supabase/client";
import type { TypingPassage } from "@/lib/types";

// Per-character mark: 0 = not typed yet, 1 = correct, 2 = wrong (forgiven).
type Mark = 0 | 1 | 2;

interface LocalResult {
  wpm: number;
  accuracy: number;
  duration_seconds: number;
  created_at: string;
}

/**
 * Typing test with the forgiveness rule:
 * - First wrong key in a row is forgiven: it turns red, counts against
 *   accuracy, and the cursor still moves on.
 * - Second wrong key in a row STOPS the cursor until the correct key is
 *   typed. While stopped, any other key counts as another wrong key.
 * - No Backspace anywhere. Any correct key resets the wrong streak.
 * - A free mistake is fresh at every new word: the streak resets whenever
 *   a word ends (a correct space), so each word allows one forgiven wrong.
 */
export function TypingTest({
  passage,
  userId,
  nextPassageId,
}: {
  passage: TypingPassage;
  userId: string;
  nextPassageId: string | null;
}) {
  const { t } = useI18n();
  const target = cleanTypingText(passage.text);

  const [marks, setMarks] = useState<Mark[]>(() =>
    Array<Mark>(target.length).fill(0),
  );
  const [cursor, setCursor] = useState(0);
  const [stopped, setStopped] = useState(false);
  const [totalKeys, setTotalKeys] = useState(0);
  const [correctKeys, setCorrectKeys] = useState(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState<number>(() => Date.now());
  const [finished, setFinished] = useState<LocalResult | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const startedRef = useRef<number | null>(null);
  const finishedRef = useRef(false);
  const savedRef = useRef(false);
  const streakRef = useRef(0);
  const stoppedRef = useRef(false);
  const cursorRef = useRef(0);
  const totalRef = useRef(0);
  const correctRef = useRef(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const currentCharRef = useRef<HTMLSpanElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  // How far the paragraph is shifted up inside its five-line window.
  const [lineOffset, setLineOffset] = useState(0);

  useEffect(() => {
    if (!startedAt || finished) return;
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [finished, startedAt]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Paragraph window: about five lines are visible. As the student
  // finishes a line, the paragraph shifts up so the current line stays
  // near the top, finished lines disappear above and new lines appear
  // at the bottom. The cursor is always visible; no manual scrolling.
  const syncParagraphWindow = useCallback(() => {
    const viewport = viewportRef.current;
    const content = contentRef.current;
    const current = currentCharRef.current;
    if (!viewport || !content) return;
    const lineHeight =
      Number.parseFloat(window.getComputedStyle(content).lineHeight) || 36;
    if (!current) {
      // Finished: keep the last lines in view.
      const max = Math.max(0, content.scrollHeight - viewport.clientHeight);
      setLineOffset((value) => (value === max ? value : max));
      return;
    }
    const lineIndex = Math.round(current.offsetTop / lineHeight);
    // First line at the top; after that the current line sits on the
    // second visible row, so one finished line shows above it.
    const desiredRow = lineIndex === 0 ? 0 : 1;
    const max = Math.max(0, content.scrollHeight - viewport.clientHeight);
    const next = Math.min(
      max,
      Math.max(0, (lineIndex - desiredRow) * lineHeight),
    );
    setLineOffset((value) => (value === next ? value : next));
  }, []);

  useEffect(() => {
    const frame = window.requestAnimationFrame(syncParagraphWindow);
    return () => window.cancelAnimationFrame(frame);
  }, [cursor, finished, syncParagraphWindow]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const observer = new ResizeObserver(() => syncParagraphWindow());
    observer.observe(viewport);
    window.addEventListener("resize", syncParagraphWindow);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", syncParagraphWindow);
    };
  }, [syncParagraphWindow]);

  const elapsedMs = startedAt ? Math.max(0, now - startedAt) : 0;
  const seconds = Math.max(1, Math.round(elapsedMs / 1000));
  const minutes = Math.max(elapsedMs / 60000, 1 / 60);
  const liveWpm = finished
    ? finished.wpm
    : Math.min(
        MAX_TYPING_RESULT_WPM,
        Math.max(0, Math.round(correctKeys / 5 / minutes)),
      );
  const liveAccuracy = finished
    ? finished.accuracy
    : totalKeys > 0
      ? Math.round((correctKeys / totalKeys) * 1000) / 10
      : 100;
  const progress = target ? Math.min(100, (cursor / target.length) * 100) : 0;

  const saveResult = useCallback(
    async (result: LocalResult) => {
      if (savedRef.current) return;
      savedRef.current = true;
      setSaving(true);
      try {
        const supabase = getBrowserSupabase();
        const { error: saveError } = await supabase
          .from("typing_results")
          .insert({
            user_id: userId,
            passage_id: passage.id,
            wpm: result.wpm,
            accuracy: result.accuracy,
            duration_seconds: result.duration_seconds,
          });
        if (saveError) {
          savedRef.current = false;
          setError(t("typing.saveFailed"));
        }
      } catch {
        savedRef.current = false;
        setError(t("typing.saveFailed"));
      } finally {
        setSaving(false);
      }
    },
    [passage.id, t, userId],
  );

  function finish() {
    if (finishedRef.current) return;
    finishedRef.current = true;
    const began = startedRef.current ?? Date.now();
    const elapsed = Math.max(1000, Date.now() - began);
    const secs = Math.max(1, Math.round(elapsed / 1000));
    const result: LocalResult = {
      wpm: Math.min(
        MAX_TYPING_RESULT_WPM,
        Math.max(
          0,
          Math.round(correctRef.current / 5 / (elapsed / 60000)),
        ),
      ),
      accuracy:
        totalRef.current > 0
          ? Math.round(
              (correctRef.current / totalRef.current) * 1000,
            ) / 10
          : 100,
      duration_seconds: secs,
      created_at: new Date().toISOString(),
    };
    setFinished(result);
    setError("");
    void saveResult(result);
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (finishedRef.current) return;
    // Tab moves focus normally; everything else is captured by the test.
    if (event.key === "Tab") return;
    event.preventDefault();
    if (event.key === "Backspace") return; // No Backspace anywhere.
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key.length !== 1) return;

    const key = event.key;
    const at = cursorRef.current;
    if (at >= target.length) {
      finish();
      return;
    }
    if (!startedRef.current) {
      const nowValue = Date.now();
      startedRef.current = nowValue;
      setStartedAt(nowValue);
      setNow(nowValue);
    }

    const expected = target[at];
    totalRef.current += 1;
    setTotalKeys(totalRef.current);

    if (stoppedRef.current) {
      // Stopped: only the correct key moves the cursor on.
      if (key === expected) {
        correctRef.current += 1;
        setCorrectKeys(correctRef.current);
        streakRef.current = 0;
        stoppedRef.current = false;
        setStopped(false);
        setMarks((current) => {
          const next = [...current];
          next[at] = 1;
          return next;
        });
        cursorRef.current = at + 1;
        setCursor(at + 1);
        if (at + 1 >= target.length) finish();
      }
      // Any other key while stopped is another wrong key: accuracy only.
      return;
    }

    if (key === expected) {
      correctRef.current += 1;
      setCorrectKeys(correctRef.current);
      // A correct key resets the wrong streak; a correct space also opens
      // a fresh word, so the next word gets its own free mistake.
      streakRef.current = 0;
      setMarks((current) => {
        const next = [...current];
        next[at] = 1;
        return next;
      });
      cursorRef.current = at + 1;
      setCursor(at + 1);
      if (at + 1 >= target.length) finish();
      return;
    }

    // First wrong key in a row: forgiven, turns red, cursor moves on.
    setMarks((current) => {
      const next = [...current];
      next[at] = 2;
      return next;
    });
    streakRef.current += 1;
    if (streakRef.current >= 2) {
      stoppedRef.current = true;
      setStopped(true);
    }
    cursorRef.current = at + 1;
    setCursor(at + 1);
    if (at + 1 >= target.length) finish();
  }

  function reset() {
    setMarks(Array<Mark>(target.length).fill(0));
    setCursor(0);
    setStopped(false);
    setTotalKeys(0);
    setCorrectKeys(0);
    setStartedAt(null);
    setNow(Date.now());
    setFinished(null);
    setError("");
    setLineOffset(0);
    startedRef.current = null;
    finishedRef.current = false;
    savedRef.current = false;
    streakRef.current = 0;
    stoppedRef.current = false;
    cursorRef.current = 0;
    totalRef.current = 0;
    correctRef.current = 0;
    inputRef.current?.focus();
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Link href="/typing" className="btn-secondary btn-sm">
          <ArrowLeft className="h-3.5 w-3.5" />
          {t("typing.backToTyping")}
        </Link>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
            {passage.subject} — Ch {passage.chapter_no}:{" "}
            {passage.chapter_title}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t("typing.testTitle")} · {target.length}{" "}
            {t("common.chars")}
          </p>
        </div>
        <button
          type="button"
          onClick={reset}
          className="btn-secondary btn-sm"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          {t("typing.reset")}
        </button>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="stat-card">
          <Zap className="h-[18px] w-[18px] text-amber-600 dark:text-amber-400" />
          <p className="stat-value mt-2">{liveWpm}</p>
          <p className="stat-label">{t("typing.wpm")}</p>
        </div>
        <div className="stat-card">
          <Trophy className="h-[18px] w-[18px] text-emerald-600 dark:text-emerald-400" />
          <p className="stat-value mt-2">{liveAccuracy}%</p>
          <p className="stat-label">{t("typing.accuracy")}</p>
        </div>
        <div className="stat-card">
          <Timer className="h-[18px] w-[18px] text-sky-600 dark:text-sky-400" />
          <p className="stat-value mt-2">{finished?.duration_seconds ?? seconds}s</p>
          <p className="stat-label">{t("typing.time")}</p>
        </div>
      </div>

      <div className="flex items-center gap-2 text-xs">
        <span className="font-medium text-slate-500 dark:text-slate-400">
          {t("typing.tapToType")}
        </span>
        <span className="ms-auto font-semibold text-slate-600 dark:text-slate-300">
          {Math.round(progress)}%
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-stone-100 dark:bg-slate-800">
        <div
          className="h-full rounded-full bg-emerald-500 transition-all"
          style={{ width: `${progress}%` }}
        />
      </div>

      {stopped && !finished ? (
        <p className="notice-danger flex items-start gap-2 !py-2 text-xs">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {t("typing.stoppedHint")}
        </p>
      ) : null}

      {/* The passage IS the input: tap it to focus, then type. It is a
          wrapped paragraph in a five-line window; lines move up as the
          student types, so there is never any sideways scrolling. */}
      <div
        role="textbox"
        aria-label={t("typing.passage")}
        tabIndex={-1}
        onClick={() => inputRef.current?.focus()}
        className="card relative shrink-0 cursor-text overflow-hidden px-5 py-4 sm:px-6"
      >
        <div
          ref={viewportRef}
          className="relative h-40 overflow-hidden sm:h-[11.25rem]"
        >
          <div
            ref={contentRef}
            className="absolute inset-x-0 top-0 whitespace-pre-wrap break-words font-mono text-base leading-8 transition-transform duration-200 ease-out sm:text-lg sm:leading-9"
            style={{ transform: `translateY(-${lineOffset}px)` }}
          >
          {target.split("").map((character, index) => {
            const mark = marks[index] ?? 0;
            const isCurrent = index === cursor && !finished;
            const className =
              mark === 1
                ? "text-emerald-700 dark:text-emerald-300"
                : mark === 2
                  ? "rounded bg-rose-200 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300"
                  : isCurrent
                    ? stopped
                      ? "rounded bg-amber-200 text-slate-900 dark:bg-amber-900/60 dark:text-white"
                      : "rounded bg-emerald-200 text-slate-900 dark:bg-emerald-900/60 dark:text-white"
                    : "text-slate-400 dark:text-slate-500";
            return (
              <span
                key={index}
                ref={isCurrent ? currentCharRef : undefined}
                className={className}
              >
                {character}
              </span>
            );
          })}
          </div>
        </div>
        {/* Hidden input captures the keyboard (including on mobile). */}
        <input
          ref={inputRef}
          className="absolute h-0 w-0 opacity-0"
          aria-hidden="true"
          tabIndex={0}
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          onKeyDown={handleKeyDown}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={finish}
          disabled={cursor === 0 || Boolean(finished)}
          className="btn-secondary btn-sm"
        >
          <Check className="h-3.5 w-3.5" />
          {t("typing.finish")}
        </button>
        {saving ? (
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            {t("typing.saving")}
          </span>
        ) : null}
        {error ? (
          <p className="notice-danger flex items-start gap-2 !py-2 text-xs">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            {error}
          </p>
        ) : null}
      </div>

      {finished ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-900 dark:bg-emerald-950/40">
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
            {nextPassageId ? (
              <Link
                href={`/typing/test/${nextPassageId}`}
                className="btn-primary btn-sm"
              >
                {t("typing.tryAgain")}
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : null}
            <Link href="/typing" className="btn-secondary btn-sm">
              {t("typing.backToTyping")}
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
