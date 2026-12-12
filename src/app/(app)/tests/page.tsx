import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, ClipboardCheck } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { getSessionContext } from "@/lib/auth";
import { getCatalog } from "@/lib/catalog";
import { formatDate, type TranslationKey } from "@/lib/i18n";
import { getTranslator } from "@/lib/server-i18n";
import type { TestRow } from "@/lib/types";

export const dynamic = "force-dynamic";

const STATUS_KEYS: Record<TestRow["status"], TranslationKey> = {
  ready: "tests.status.ready",
  submitted: "tests.status.submitted",
  marking: "tests.status.marking",
  marked: "tests.status.marked",
  failed: "tests.status.failed",
};

export default async function TestsPage() {
  const context = await getSessionContext();
  if (!context) redirect("/login");
  const { supabase, user } = context;
  const { locale, t } = await getTranslator();

  // The user's own tests are always read fresh; the chapters list comes
  // from the cached shared catalog (see lib/catalog).
  const [testsResult, catalog] = await Promise.all([
    supabase
      .from("tests")
      .select("id, chapter_id, subject_slug, status, score, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(50),
    getCatalog(supabase),
  ]);

  const tests = (testsResult.data ?? []) as Array<
    Pick<
      TestRow,
      "id" | "chapter_id" | "subject_slug" | "status" | "score" | "created_at"
    >
  >;
  const chapterMap = new Map(
    catalog.chapters.map((chapter) => [chapter.id, chapter]),
  );

  return (
    <div className="space-y-7">
      <PageHeader
        title={t("tests.title")}
        subtitle={t("tests.subtitle")}
        eyebrow={t("app.class")}
        action={
          <Link href="/subjects" className="btn-secondary btn-sm">
            {t("tests.browseSubjects")}
          </Link>
        }
      />

      {tests.length === 0 ? (
        <EmptyState
          icon={<ClipboardCheck className="h-6 w-6" />}
          title={t("tests.emptyTitle")}
          body={t("tests.emptyBody")}
          action={
            <Link href="/subjects" className="btn-primary">
              {t("tests.browseSubjects")}
            </Link>
          }
        />
      ) : (
        <div className="space-y-2.5">
          {tests.map((test) => {
            const chapter = chapterMap.get(test.chapter_id);
            return (
              <Link
                key={test.id}
                href={`/tests/${test.id}`}
                className="card group flex items-center gap-4 p-4 transition hover:border-emerald-200 dark:hover:border-emerald-900"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-stone-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                  <ClipboardCheck className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
                    {chapter
                      ? t("tests.forChapter", {
                          number: chapter.chapter_no,
                          title: chapter.title,
                        })
                      : t("test.title")}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {t("test.generated", { date: formatDate(test.created_at, locale) })}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {test.status === "marked" && test.score !== null ? (
                    <span className="badge-emerald">
                      {t("tests.score", { score: Math.round(Number(test.score)) })}
                    </span>
                  ) : (
                    <span
                      className={
                        test.status === "submitted"
                          ? "badge-amber"
                          : "badge-neutral"
                      }
                    >
                      {t(STATUS_KEYS[test.status])}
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
