import { NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth";
import { markWrittenAnswers, GeminiError } from "@/lib/gemini";
import { rateLimit } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { isGeminiConfigured } from "@/lib/supabase/env";
import type {
  Chapter,
  McqResult,
  TestResult,
  TestRow,
  WrittenResult,
} from "@/lib/types";

export const maxDuration = 60;

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const context = await getSessionContext();
  if (!context) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const limit = rateLimit(`test-mark:${context.user.id}`, 12, 60 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }
  if (!isGeminiConfigured()) {
    return NextResponse.json(
      { error: "ai_not_configured", code: "ai_not_configured" },
      { status: 503 },
    );
  }
  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json(
      { error: "service_role_missing", code: "service_role_missing" },
      { status: 503 },
    );
  }

  const { id } = await params;
  const { data } = await admin
    .from("tests")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  const test = data as TestRow | null;
  if (!test || test.user_id !== context.user.id) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  if (test.status === "marked" && test.result) {
    return NextResponse.json({ result: test.result, score: test.score });
  }
  if (!test.questions || !test.answers) {
    return NextResponse.json({ error: "answers_missing" }, { status: 400 });
  }

  const { data: chapterData } = await context.supabase
    .from("chapters")
    .select("*")
    .eq("id", test.chapter_id)
    .maybeSingle();
  const chapter = chapterData as Chapter | null;
  if (!chapter || chapter.status !== "loaded" || !chapter.content_text.trim()) {
    return NextResponse.json(
      { error: "chapter_empty", code: "chapter_empty" },
      { status: 422 },
    );
  }

  try {
    const marking = await markWrittenAnswers(
      chapter.title,
      chapter.content_text,
      context.profile.english_level,
      test.questions.written,
      test.answers.written,
    );

    const mcqResults: McqResult[] = test.questions.mcqs.map(
      (question, index) => {
        const raw = test.answers?.mcqs?.[index];
        const selected =
          typeof raw === "number" && Number.isInteger(raw) && raw >= 0 && raw < 4
            ? raw
            : null;
        return {
          index,
          selected,
          correct_index: question.answer_index,
          correct: selected === question.answer_index,
          explanation: question.explanation ?? "",
        };
      },
    );

    const writtenResults: WrittenResult[] = marking.written_results.map(
      (item) => ({
        index: item.index,
        answer: test.answers?.written?.[item.index] ?? "",
        marks_awarded: item.marks_awarded,
        max_marks: test.questions?.written[item.index]?.marks ?? 0,
        feedback: item.feedback,
      }),
    );

    const mcqCorrect = mcqResults.filter((result) => result.correct).length;
    const writtenAwarded = writtenResults.reduce(
      (sum, result) => sum + result.marks_awarded,
      0,
    );
    const writtenTotal = writtenResults.reduce(
      (sum, result) => sum + result.max_marks,
      0,
    );
    const totalMarks = 10 + writtenTotal;
    const score = totalMarks
      ? Math.round(((mcqCorrect + writtenAwarded) / totalMarks) * 1000) / 10
      : 0;

    const result: TestResult = {
      score,
      mcq_correct: mcqCorrect,
      mcq_total: 10,
      written_awarded: writtenAwarded,
      written_total: writtenTotal,
      mcq_results: mcqResults,
      written_results: writtenResults,
      strong_areas: marking.strong_areas,
      weak_areas: marking.weak_areas,
      mistakes: marking.mistakes,
      overall_feedback: marking.overall_feedback,
    };

    const { error } = await admin
      .from("tests")
      .update({
        status: "marked",
        result,
        score,
        marked_at: new Date().toISOString(),
      })
      .eq("id", test.id)
      .eq("user_id", context.user.id);
    if (error) {
      return NextResponse.json({ error: "save_failed" }, { status: 500 });
    }

    return NextResponse.json({ result, score });
  } catch (error) {
    if (error instanceof GeminiError) {
      return NextResponse.json(
        { error: "ai_failed", code: "ai_failed" },
        { status: error.status === 429 ? 429 : 502 },
      );
    }
    return NextResponse.json({ error: "ai_failed" }, { status: 502 });
  }
}
