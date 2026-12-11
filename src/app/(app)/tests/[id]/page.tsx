import { notFound, redirect } from "next/navigation";
import { TestRunner, type ClientTest } from "@/components/test-runner";
import { getSessionContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { isGeminiConfigured } from "@/lib/supabase/env";
import type { Chapter, TestRow } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function TestPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const context = await getSessionContext();
  if (!context) redirect("/login");
  const { supabase, user } = context;

  // Questions contain the answer key and marking guides. Read them with the
  // service role, then strip the private fields before rendering.
  const admin = createAdminClient();
  if (!admin) notFound();
  const { data } = await admin
    .from("tests")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  const test = data as TestRow | null;
  if (!test || test.user_id !== user.id) notFound();

  const { data: chapterData } = await supabase
    .from("chapters")
    .select("id, chapter_no, title, subject_slug, status")
    .eq("id", test.chapter_id)
    .maybeSingle();
  const chapter = chapterData as Pick<
    Chapter,
    "id" | "chapter_no" | "title" | "subject_slug" | "status"
  > | null;

  // Never send the answer key or marking guides to the browser before marking.
  const clientTest: ClientTest = {
    id: test.id,
    status: test.status,
    questions: test.questions
      ? {
          mcqs: test.questions.mcqs.map((question) => ({
            question: question.question,
            options: question.options,
          })),
          written: test.questions.written.map((question) => ({
            question: question.question,
            marks: question.marks,
          })),
        }
      : null,
    answers: test.answers,
    result: test.result,
    score: test.score,
  };

  return (
    <TestRunner
      test={clientTest}
      chapterTitle={chapter?.title ?? ""}
      chapterNumber={chapter?.chapter_no ?? 0}
      aiConfigured={isGeminiConfigured()}
    />
  );
}
