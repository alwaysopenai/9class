import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Circle,
  Clock3,
  FileWarning,
} from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { BookPageAsk } from "@/components/book-page-ask";
import { SubjectIcon } from "@/components/subject-icon";
import { getSessionContext } from "@/lib/auth";
import {
  PHYSICS_PAGE_MAX,
  PHYSICS_PAGE_MIN,
} from "@/lib/book-pages";
import { SUBJECT_ACCENTS } from "@/lib/constants";
import { getTranslator } from "@/lib/server-i18n";
import { subjectDescKey, subjectNameKey } from "@/lib/subjects";
import type { Chapter, ChapterProgress, Subject } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function SubjectPage({
  params,
}: {
  params: Promise<{ subject: string }>;
}) {
  const { subject: slug } = await params;
  const context = await getSessionContext();
  if (!context) redirect("/login");
  const { supabase, user } = context;
  const { t } = await getTranslator();

  const { data: subjectData } = await supabase
    .from("subjects")
    .select("*")
    .eq("slug", slug)
    .maybeSingle();
  if (!subjectData) notFound();
  const subject = subjectData as Subject;

  const [chaptersResult, progressResult] = await Promise.all([
    supabase
      .from("chapters")
      .select("id, subject_slug, chapter_no, title, status")
      .eq("subject_slug", slug)
      .order("chapter_no"),
    supabase
      .from("chapter_progress")
      .select("chapter_id, status, last_read_at")
      .eq("user_id", user.id),
  ]);

  const chapters = (chaptersResult.data ?? []) as Pick<
    Chapter,
    "id" | "subject_slug" | "chapter_no" | "title" | "status"
  >[];
  const progress = (progressResult.data ?? []) as Pick<
    ChapterProgress,
    "chapter_id" | "status" | "last_read_at"
  >[];
  const progressMap = new Map(progress.map((row) => [row.chapter_id, row]));
  const done = chapters.filter(
    (chapter) => progressMap.get(chapter.id)?.status === "completed",
  ).length;
  const total = chapters.length || subject.chapter_count;
  const percent = total ? Math.round((done / total) * 100) : 0;
  const accent = SUBJECT_ACCENTS[slug] ?? SUBJECT_ACCENTS.physics;

  return (
    <div className="space-y-7">
      <Link
        href="/subjects"
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
      >
        <ArrowLeft className="flip-rtl h-4 w-4" />
        {t("detail.backSubjects")}
      </Link>

      <div className="card overflow-hidden">
        <div className={`p-6 ${accent.soft}`}>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
            <span
              className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/80 shadow-sm dark:bg-slate-900/70 ${accent.text}`}
            >
              <SubjectIcon slug={slug} className="h-7 w-7" />
            </span>
            <div className="min-w-0 flex-1">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                {t(subjectNameKey(slug))}
              </h1>
              <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-300">
                {t(subjectDescKey(slug))}
              </p>
            </div>
          </div>
          <div className="mt-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-300">
              <span>{t("detail.progressSummary", { done, total })}</span>
              <span>{percent}%</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/70 dark:bg-slate-900/60">
              <div
                className="h-full rounded-full bg-emerald-600"
                style={{ width: `${percent}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {slug === "physics" ? (
        <BookPageAsk minPage={PHYSICS_PAGE_MIN} maxPage={PHYSICS_PAGE_MAX} />
      ) : null}

      <PageHeader
        title={t("detail.chaptersTitle")}
        subtitle={t("subjects.subtitle")}
      />

      {chapters.length === 0 ? (
        <div className="card p-6 text-sm leading-6 text-slate-500 dark:text-slate-400">
          {t("subjects.empty")}
        </div>
      ) : (
        <div className="space-y-2.5">
          {chapters.map((chapter) => {
            const row = progressMap.get(chapter.id);
            const status = row?.status === "completed" ? "completed" : row ? "in_progress" : "not_started";
            const loaded = chapter.status === "loaded";
            return (
              <Link
                key={chapter.id}
                href={`/subjects/${slug}/${chapter.chapter_no}`}
                className="card group flex items-center gap-4 p-4 transition hover:border-emerald-200 dark:hover:border-emerald-900"
              >
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-semibold ${
                    status === "completed"
                      ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                      : "bg-stone-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                  }`}
                >
                  {chapter.chapter_no}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                    {t("detail.chapter", { number: chapter.chapter_no })}
                  </p>
                  <h2 className="mt-0.5 truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
                    {chapter.title}
                  </h2>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {!loaded ? (
                    <span className="badge-amber hidden sm:inline-flex">
                      <FileWarning className="h-3.5 w-3.5" />
                      {t("detail.notLoaded")}
                    </span>
                  ) : status === "completed" ? (
                    <span className="badge-emerald hidden sm:inline-flex">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {t("detail.studied")}
                    </span>
                  ) : status === "in_progress" ? (
                    <span className="badge-neutral hidden sm:inline-flex">
                      <Clock3 className="h-3.5 w-3.5" />
                      {t("detail.inProgress")}
                    </span>
                  ) : (
                    <span className="badge-neutral hidden sm:inline-flex">
                      <Circle className="h-3 w-3" />
                      {t("detail.notStarted")}
                    </span>
                  )}
                  <ArrowRight className="flip-rtl h-4 w-4 text-slate-300 transition group-hover:text-emerald-500 dark:text-slate-600" />
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
