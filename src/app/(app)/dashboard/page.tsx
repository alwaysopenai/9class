import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  BookMarked,
  BookOpen,
  ClipboardCheck,
  Keyboard,
  MessageCircle,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { SubjectIcon } from "@/components/subject-icon";
import { getSessionContext } from "@/lib/auth";
import { getCatalog } from "@/lib/catalog";
import { SUBJECT_ORDER, SUBJECT_ACCENTS } from "@/lib/constants";
import { formatDate } from "@/lib/i18n";
import { getTranslator } from "@/lib/server-i18n";
import { subjectDescKey, subjectNameKey } from "@/lib/subjects";
import type { ChapterProgress, TestRow } from "@/lib/types";

export const dynamic = "force-dynamic";

interface TestPreview {
  id: string;
  chapter_id: string;
  subject_slug: string;
  status: TestRow["status"];
  score: number | null;
  created_at: string;
}

export default async function DashboardPage() {
  const context = await getSessionContext();
  if (!context) redirect("/login");
  const { supabase, user, profile } = context;
  const { locale, t } = await getTranslator();

  // The shared subjects + chapters catalog is cached (see lib/catalog);
  // the user's own progress, tests and counts are always read fresh.
  const [
    catalog,
    progressResult,
    testsResult,
    scoresResult,
    pendingResult,
  ] = await Promise.all([
    getCatalog(supabase),
    supabase
      .from("chapter_progress")
      .select("chapter_id, status, last_read_at, completed_at")
      .eq("user_id", user.id)
      .order("last_read_at", { ascending: false }),
    supabase
      .from("tests")
      .select("id, chapter_id, subject_slug, status, score, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(4),
    supabase
      .from("tests")
      .select("score")
      .eq("user_id", user.id)
      .eq("status", "marked")
      .not("score", "is", null),
    supabase
      .from("muse_requests")
      .select("*", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("status", "pending"),
  ]);

  const subjects = [...catalog.subjects].sort(
    (a, b) =>
      SUBJECT_ORDER.indexOf(a.slug as (typeof SUBJECT_ORDER)[number]) -
      SUBJECT_ORDER.indexOf(b.slug as (typeof SUBJECT_ORDER)[number]),
  );
  // Keep the previous chapter_no ordering (the catalog is ordered by
  // subject then chapter_no); the "continue" pick depends on this order.
  const chapters = [...catalog.chapters].sort(
    (a, b) => a.chapter_no - b.chapter_no,
  );
  const progress = (progressResult.data ?? []) as Pick<
    ChapterProgress,
    "chapter_id" | "status" | "last_read_at" | "completed_at"
  >[];
  const recentTests = (testsResult.data ?? []) as TestPreview[];
  const scores = (scoresResult.data ?? [])
    .map((row) => Number((row as { score: number | null }).score))
    .filter((value) => Number.isFinite(value));
  const pendingMuse = pendingResult.count ?? 0;

  const chapterMap = new Map(chapters.map((chapter) => [chapter.id, chapter]));
  const completedIds = new Set(
    progress.filter((row) => row.status === "completed").map((row) => row.chapter_id),
  );
  const completedCount = completedIds.size;
  const averageScore = scores.length
    ? Math.round(scores.reduce((sum, value) => sum + value, 0) / scores.length)
    : null;

  const inProgress = progress.find(
    (row) => row.status !== "completed" && chapterMap.has(row.chapter_id),
  );
  const continueChapter =
    (inProgress ? chapterMap.get(inProgress.chapter_id) : undefined) ??
    chapters.find((chapter) => !completedIds.has(chapter.id) && chapter.status === "loaded") ??
    chapters.find((chapter) => chapter.status === "loaded") ??
    chapters[0];

  const subjectStats = subjects.map((subject) => {
    const subjectChapters = chapters.filter(
      (chapter) => chapter.subject_slug === subject.slug,
    );
    const total = subjectChapters.length || subject.chapter_count;
    const done = subjectChapters.filter((chapter) =>
      completedIds.has(chapter.id),
    ).length;
    return {
      subject,
      total,
      done,
      percent: total ? Math.round((done / total) * 100) : 0,
    };
  });

  const firstName = profile.display_name.split(/\s+/)[0] || profile.display_name;

  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-400">
          {t("app.board")}
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
          {t("dash.greeting", { name: firstName })}
        </h1>
        <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
          {t("dash.subtitle")}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="stat-card">
          <BookOpen className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
          <p className="stat-value mt-3">{completedCount}</p>
          <p className="stat-label">{t("dash.chaptersDone")}</p>
        </div>
        <div className="stat-card">
          <ClipboardCheck className="h-5 w-5 text-sky-600 dark:text-sky-400" />
          <p className="stat-value mt-3">{scores.length}</p>
          <p className="stat-label">{t("dash.testsTaken")}</p>
        </div>
        <div className="stat-card">
          <TrendingUp className="h-5 w-5 text-violet-600 dark:text-violet-400" />
          <p className="stat-value mt-3">
            {averageScore === null ? "—" : `${averageScore}%`}
          </p>
          <p className="stat-label">{t("dash.averageScore")}</p>
        </div>
        <div className="stat-card">
          <MessageCircle className="h-5 w-5 text-amber-600 dark:text-amber-400" />
          <p className="stat-value mt-3">{pendingMuse}</p>
          <p className="stat-label">{t("dash.pendingMuse")}</p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <section className="card relative overflow-hidden p-6">
          <div className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-emerald-100/70 blur-2xl dark:bg-emerald-900/20" />
          <div className="relative">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-400">
              {continueChapter ? t("detail.chapter", { number: continueChapter.chapter_no }) : t("app.class")}
            </p>
            <h2 className="mt-2 text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
              {continueChapter
                ? t("dash.continueTitle")
                : t("dash.startTitle")}
            </h2>
            {continueChapter ? (
              <>
                <p className="mt-1 text-sm font-medium text-slate-600 dark:text-slate-300">
                  {continueChapter.title}
                </p>
                <p className="mt-2 max-w-lg text-sm leading-6 text-slate-500 dark:text-slate-400">
                  {t("dash.continueBody")}
                </p>
                <Link
                  href={`/subjects/${continueChapter.subject_slug}/${continueChapter.chapter_no}`}
                  className="btn-primary mt-5"
                >
                  {t("dash.continueCta")}
                  <ArrowRight className="flip-rtl h-4 w-4" />
                </Link>
              </>
            ) : (
              <>
                <p className="mt-2 max-w-lg text-sm leading-6 text-slate-500 dark:text-slate-400">
                  {t("dash.startBody")}
                </p>
                <Link href="/subjects" className="btn-primary mt-5">
                  {t("dash.startCta")}
                  <ArrowRight className="flip-rtl h-4 w-4" />
                </Link>
              </>
            )}
          </div>
        </section>

        <section className="card p-6">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300">
              <MessageCircle className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-semibold text-slate-900 dark:text-white">
                {t("dash.museTitle")}
              </h2>
              <p className="mt-1.5 text-sm leading-6 text-slate-500 dark:text-slate-400">
                {pendingMuse > 0
                  ? t("dash.museWaiting", { count: pendingMuse })
                  : t("dash.museOffline")}
              </p>
              <Link
                href="/chat"
                className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700 hover:underline dark:text-emerald-300"
              >
                {t("dash.openMuse")}
                <ArrowRight className="flip-rtl h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </section>
      </div>

      <section>
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="section-title">{t("dash.subjectsTitle")}</h2>
            <p className="section-subtitle">{t("dash.subjectsSubtitle")}</p>
          </div>
          <Link
            href="/subjects"
            className="text-sm font-medium text-emerald-700 hover:underline dark:text-emerald-300"
          >
            {t("common.viewAll")}
          </Link>
        </div>

        {subjectStats.length === 0 ? (
          <div className="card mt-4 p-6 text-sm text-slate-500 dark:text-slate-400">
            {t("dash.noSubjects")}
          </div>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {subjectStats.map(({ subject, done, total, percent }) => {
              const accent = SUBJECT_ACCENTS[subject.slug] ?? SUBJECT_ACCENTS.physics;
              return (
                <Link
                  key={subject.slug}
                  href={`/subjects/${subject.slug}`}
                  className="card group p-5 transition hover:-translate-y-0.5 hover:border-emerald-200 dark:hover:border-emerald-900"
                >
                  <div className="flex items-start gap-3">
                    <span
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${accent.badge}`}
                    >
                      <SubjectIcon slug={subject.slug} className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="truncate font-semibold text-slate-900 dark:text-white">
                          {t(subjectNameKey(subject.slug))}
                        </h3>
                        <span className="text-xs font-medium text-slate-400">
                          {t("subjects.progressLabel", { done, total })}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-500 dark:text-slate-400">
                        {t(subjectDescKey(subject.slug))}
                      </p>
                      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-stone-100 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full bg-emerald-500 transition-all"
                          style={{ width: `${percent}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <section className="card p-6">
          <div className="flex items-end justify-between gap-3">
            <div>
              <h2 className="section-title">{t("dash.recentTests")}</h2>
              <p className="section-subtitle">{t("dash.recentTestsSubtitle")}</p>
            </div>
            <Link
              href="/tests"
              className="text-sm font-medium text-emerald-700 hover:underline dark:text-emerald-300"
            >
              {t("common.viewAll")}
            </Link>
          </div>

          {recentTests.length === 0 ? (
            <p className="mt-4 rounded-xl bg-stone-50 px-4 py-4 text-sm leading-6 text-slate-500 dark:bg-slate-800/50 dark:text-slate-400">
              {t("dash.noTests")}
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-stone-200 dark:divide-slate-800">
              {recentTests.map((test) => {
                const chapter = chapterMap.get(test.chapter_id);
                return (
                  <li key={test.id}>
                    <Link
                      href={`/tests/${test.id}`}
                      className="flex items-center gap-3 py-3 transition hover:opacity-80"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">
                          {chapter
                            ? t("tests.forChapter", {
                                number: chapter.chapter_no,
                                title: chapter.title,
                              })
                            : t("test.title")}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-400">
                          {formatDate(test.created_at, locale)}
                        </p>
                      </div>
                      {test.status === "marked" && test.score !== null ? (
                        <span className="badge-emerald">
                          {t("tests.score", { score: Math.round(Number(test.score)) })}
                        </span>
                      ) : (
                        <span className="badge-neutral">
                          {t(
                            test.status === "ready"
                              ? "tests.status.ready"
                              : test.status === "submitted"
                                ? "tests.status.submitted"
                                : test.status === "marked"
                                  ? "tests.status.marked"
                                  : "tests.status.failed",
                          )}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="card p-6">
          <h2 className="section-title">{t("dash.quickTitle")}</h2>
          <div className="mt-4 space-y-2">
            <Link
              href="/quran"
              className="flex items-center gap-3 rounded-xl border border-stone-200 px-4 py-3 text-sm font-medium transition hover:border-emerald-300 hover:bg-emerald-50/50 dark:border-slate-800 dark:hover:border-emerald-900 dark:hover:bg-emerald-950/20"
            >
              <BookMarked className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              {t("dash.quickQuran")}
              <ArrowRight className="flip-rtl ms-auto h-4 w-4 text-slate-400" />
            </Link>
            <Link
              href="/typing"
              className="flex items-center gap-3 rounded-xl border border-stone-200 px-4 py-3 text-sm font-medium transition hover:border-emerald-300 hover:bg-emerald-50/50 dark:border-slate-800 dark:hover:border-emerald-900 dark:hover:bg-emerald-950/20"
            >
              <Keyboard className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              {t("dash.quickTyping")}
              <ArrowRight className="flip-rtl ms-auto h-4 w-4 text-slate-400" />
            </Link>
            <Link
              href="/prompts"
              className="flex items-center gap-3 rounded-xl border border-stone-200 px-4 py-3 text-sm font-medium transition hover:border-emerald-300 hover:bg-emerald-50/50 dark:border-slate-800 dark:hover:border-emerald-900 dark:hover:bg-emerald-950/20"
            >
              <Sparkles className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              {t("nav.prompts")}
              <ArrowRight className="flip-rtl ms-auto h-4 w-4 text-slate-400" />
            </Link>
            <Link
              href="/tests"
              className="flex items-center gap-3 rounded-xl border border-stone-200 px-4 py-3 text-sm font-medium transition hover:border-emerald-300 hover:bg-emerald-50/50 dark:border-slate-800 dark:hover:border-emerald-900 dark:hover:bg-emerald-950/20"
            >
              <ClipboardCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              {t("nav.tests")}
              <ArrowRight className="flip-rtl ms-auto h-4 w-4 text-slate-400" />
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
