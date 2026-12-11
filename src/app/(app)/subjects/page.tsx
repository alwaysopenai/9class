import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, BookOpen } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { SubjectIcon } from "@/components/subject-icon";
import { getSessionContext } from "@/lib/auth";
import { SUBJECT_ACCENTS, SUBJECT_ORDER } from "@/lib/constants";
import { getTranslator } from "@/lib/server-i18n";
import { subjectDescKey, subjectNameKey } from "@/lib/subjects";
import type { Chapter, ChapterProgress, Subject } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function SubjectsPage() {
  const context = await getSessionContext();
  if (!context) redirect("/login");
  const { supabase, user } = context;
  const { t } = await getTranslator();

  const [subjectsResult, chaptersResult, progressResult] = await Promise.all([
    supabase.from("subjects").select("*"),
    supabase.from("chapters").select("id, subject_slug, status"),
    supabase
      .from("chapter_progress")
      .select("chapter_id, status")
      .eq("user_id", user.id)
      .eq("status", "completed"),
  ]);

  const subjects = ((subjectsResult.data ?? []) as Subject[]).sort(
    (a, b) =>
      SUBJECT_ORDER.indexOf(a.slug as (typeof SUBJECT_ORDER)[number]) -
      SUBJECT_ORDER.indexOf(b.slug as (typeof SUBJECT_ORDER)[number]),
  );
  const chapters = (chaptersResult.data ?? []) as Pick<
    Chapter,
    "id" | "subject_slug" | "status"
  >[];
  const completed = new Set(
    ((progressResult.data ?? []) as Pick<ChapterProgress, "chapter_id">[]).map(
      (row) => row.chapter_id,
    ),
  );

  return (
    <div className="space-y-7">
      <PageHeader
        title={t("subjects.title")}
        subtitle={t("subjects.subtitle")}
        eyebrow={t("app.board")}
      />

      {subjects.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="h-6 w-6" />}
          title={t("subjects.notLoaded")}
          body={t("subjects.empty")}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {subjects.map((subject) => {
            const accent =
              SUBJECT_ACCENTS[subject.slug] ?? SUBJECT_ACCENTS.physics;
            const subjectChapters = chapters.filter(
              (chapter) => chapter.subject_slug === subject.slug,
            );
            const total = subjectChapters.length || subject.chapter_count;
            const done = subjectChapters.filter((chapter) =>
              completed.has(chapter.id),
            ).length;
            const percent = total ? Math.round((done / total) * 100) : 0;
            return (
              <Link
                key={subject.slug}
                href={`/subjects/${subject.slug}`}
                className="card group flex flex-col p-6 transition hover:-translate-y-0.5 hover:border-emerald-200 dark:hover:border-emerald-900"
              >
                <div className="flex items-start gap-4">
                  <span
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${accent.badge}`}
                  >
                    <SubjectIcon slug={subject.slug} className="h-6 w-6" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-white">
                      {t(subjectNameKey(subject.slug))}
                    </h2>
                    <p className="mt-1 text-xs font-medium text-slate-400">
                      {t("subjects.chapterCount", { count: total })}
                    </p>
                  </div>
                  <ArrowRight className="flip-rtl mt-1 h-4 w-4 text-slate-300 transition group-hover:text-emerald-500 dark:text-slate-600" />
                </div>
                <p className="mt-4 flex-1 text-sm leading-6 text-slate-500 dark:text-slate-400">
                  {t(subjectDescKey(subject.slug))}
                </p>
                <div className="mt-5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-500 dark:text-slate-400">
                      {t("subjects.progressLabel", { done, total })}
                    </span>
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      {percent}%
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-stone-100 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-emerald-500"
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      <p className="rounded-xl border border-stone-200 bg-white px-4 py-3 text-xs leading-6 text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        {t("chapter.contentNotice")}
      </p>
    </div>
  );
}
