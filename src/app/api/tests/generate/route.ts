import { NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth";
import { generateChapterTest, GeminiError } from "@/lib/gemini";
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
  const limit = rateLimit(`test-generate:${context.user.id}`, 8, 60 * 60 * 1000);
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
    const questions = await generateChapterTest(
      chapter.title,
      chapter.content_text,
      context.profile.english_level,
    );

    const { data: inserted, error } = await admin
      .from("tests")
      .insert({
        user_id: context.user.id,
        chapter_id: chapter.id,
        subject_slug: chapter.subject_slug,
        status: "ready",
        questions,
      })
      .select("id")
      .single();

    if (error || !inserted) {
      // The service-role client exists here; a failure is a real save error,
      // not a missing key. Keep the message honest.
      return NextResponse.json(
        { error: "save_failed", code: "save_failed" },
        { status: 500 },
      );
    }

    return NextResponse.json({ testId: inserted.id });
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
