import { notFound, redirect } from "next/navigation";
import { ChapterView } from "@/components/chapter-view";
import { getSessionContext } from "@/lib/auth";
import { isGeminiConfigured } from "@/lib/supabase/env";
import type { Chapter, ChapterProgress } from "@/lib/types";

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

  const { data: chapterData } = await supabase
    .from("chapters")
    .select("*")
    .eq("subject_slug", subject)
    .eq("chapter_no", chapterNo)
    .maybeSingle();

  if (!chapterData) notFound();

  const chapter = chapterData as Chapter;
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
