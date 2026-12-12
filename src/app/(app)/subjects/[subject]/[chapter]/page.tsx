import { notFound, redirect } from "next/navigation";
import { ChapterView } from "@/components/chapter-view";
import { getSessionContext } from "@/lib/auth";
import { getChapter } from "@/lib/catalog";
import { isGeminiConfigured } from "@/lib/supabase/env";
import type { ChapterProgress } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function ChapterPage({
  params,
}: {
  params: Promise<{ subject: string; chapter: string }>;
}) {
  const { subject, chapter: chapterParam } = await params;
  const chapterNo = Number(chapterParam);
  if (!Number.isInteger(chapterNo) || chapterNo < 1) notFound();

  const context = await getSessionContext();
  if (!context) redirect("/login");
  const { supabase, user } = context;

  // Chapter text is shared and cached (see lib/catalog); only the
  // student's own progress below is read fresh.
  const chapter = await getChapter(supabase, subject, chapterNo);

  if (!chapter) notFound();
  const { data: progressData } = await supabase
    .from("chapter_progress")
    .select("status")
    .eq("user_id", user.id)
    .eq("chapter_id", chapter.id)
    .maybeSingle();

  const initialStatus =
    (progressData as Pick<ChapterProgress, "status"> | null)?.status ?? null;

  return (
    <ChapterView
      chapter={chapter}
      userId={user.id}
      initialStatus={initialStatus}
      aiConfigured={isGeminiConfigured()}
    />
  );
}
