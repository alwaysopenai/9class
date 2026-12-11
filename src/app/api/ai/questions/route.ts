import { NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth";
import {
  GeminiError,
  generateImportantQuestions,
} from "@/lib/gemini";
import { rateLimit } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { isGeminiConfigured } from "@/lib/supabase/env";
import type { Chapter } from "@/lib/types";

export const maxDuration = 60;

export async function POST(request: Request) {
  const context = await getSessionContext();
  if (!context) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const limit = rateLimit(`questions:${context.user.id}`, 15, 60 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }
  if (!isGeminiConfigured()) {
    return NextResponse.json(
      { error: "ai_not_configured", code: "ai_not_configured" },
      { status: 503 },
    );
  }

  let body: { chapterId?: unknown };
  try {
    body = (await request.json()) as { chapterId?: unknown };
  } catch {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }
  const chapterId =
    typeof body.chapterId === "string" ? body.chapterId.slice(0, 120) : "";
  if (!chapterId) {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }

  const { data } = await context.supabase
    .from("chapters")
    .select("*")
    .eq("id", chapterId)
    .maybeSingle();
  const chapter = data as Chapter | null;
  if (!chapter) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  if (chapter.status !== "loaded" || !chapter.content_text.trim()) {
    return NextResponse.json(
      { error: "chapter_empty", code: "chapter_empty" },
      { status: 422 },
    );
  }

  try {
    const questions = await generateImportantQuestions(
      chapter.title,
      chapter.content_text,
      context.profile.english_level,
    );

    const admin = createAdminClient();
    if (admin) {
      await admin
        .from("chapters")
        .update({
          important_questions: questions,
          ai_updated_at: new Date().toISOString(),
        })
        .eq("id", chapter.id);
    }

    return NextResponse.json({ questions });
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
