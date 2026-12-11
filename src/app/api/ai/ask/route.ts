import { NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth";
import {
  askChapterQuestion,
  askGeminiChat,
  GeminiError,
} from "@/lib/gemini";
import { findChapterExcerpt } from "@/lib/excerpt";
import { getBookPage } from "@/lib/book-pages";
import { rateLimit } from "@/lib/rate-limit";
import { isGeminiConfigured } from "@/lib/supabase/env";
import {
  MAX_AI_QUESTION,
  MAX_GEMINI_CHAT_MESSAGE,
} from "@/lib/constants";
import type { Chapter, GeminiChat } from "@/lib/types";

export const maxDuration = 60;

interface AskBody {
  chapterId?: unknown;
  question?: unknown;
  chat?: unknown;
  chatId?: unknown;
  page?: unknown;
}

export async function POST(request: Request) {
  const context = await getSessionContext();
  if (!context) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const limit = rateLimit(`ask:${context.user.id}`, 40, 60 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  let body: AskBody;
  try {
    body = (await request.json()) as AskBody;
  } catch {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }

  const chatMode = body.chat === true;
  const maxQuestion = chatMode ? MAX_GEMINI_CHAT_MESSAGE : MAX_AI_QUESTION;
  const question =
    typeof body.question === "string"
      ? body.question.trim().slice(0, maxQuestion)
      : "";
  const rawChapterId =
    typeof body.chapterId === "string" ? body.chapterId.slice(0, 120) : "";

  if (question.length < 2) {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }

  // ---------------------------------------------------------------------------
  // Gemini tab: a saved, optionally chapter-grounded conversation.
  // ---------------------------------------------------------------------------
  if (chatMode) {
    // The UI checks this too. The server must also refuse before saving or
    // sending anything when the owner has not added the free key.
    if (!isGeminiConfigured()) {
      return NextResponse.json(
        { error: "gemini_not_configured", code: "gemini_not_configured" },
        { status: 503 },
      );
    }

    let chapter: Chapter | null = null;
    if (rawChapterId) {
      const { data } = await context.supabase
        .from("chapters")
        .select("*")
        .eq("id", rawChapterId)
        .maybeSingle();
      chapter = (data as Chapter | null) ?? null;
      if (!chapter) {
        return NextResponse.json({ error: "not_found" }, { status: 404 });
      }
      if (chapter.status !== "loaded" || !chapter.content_text.trim()) {
        return NextResponse.json(
          { error: "chapter_empty", code: "chapter_empty" },
          { status: 422 },
        );
      }
    }

    // "Ask AI by page": one printed page of the Physics book, grounded on
    // that page's text. A page takes precedence over a chapter; a page chat
    // is not tied to a chapter row. Physics only for now.
    let pageTitle: string | undefined;
    let pageText: string | undefined;
    if (body.page !== undefined && body.page !== null) {
      if (typeof body.page !== "object" || Array.isArray(body.page)) {
        return NextResponse.json({ error: "invalid_request" }, { status: 400 });
      }
      const rawPage = body.page as Record<string, unknown>;
      const pageSubject = rawPage.subject;
      const printedPage = rawPage.printedPage;
      if (
        pageSubject !== "physics" ||
        typeof printedPage !== "number" ||
        !Number.isInteger(printedPage)
      ) {
        return NextResponse.json({ error: "invalid_request" }, { status: 400 });
      }
      const bookPage = getBookPage("physics", printedPage);
      if (!bookPage || !bookPage.text.trim()) {
        return NextResponse.json({ error: "not_found" }, { status: 404 });
      }
      pageTitle = `Physics — Page ${bookPage.printed}`;
      pageText = bookPage.text;
    }

    const requestedChatId =
      typeof body.chatId === "string" ? body.chatId.trim() : "";
    let chat: GeminiChat | null = null;

    if (requestedChatId) {
      const { data } = await context.supabase
        .from("gemini_chats")
        .select("*")
        .eq("id", requestedChatId)
        .eq("user_id", context.user.id)
        .maybeSingle();
      chat = (data as GeminiChat | null) ?? null;
      if (!chat) {
        return NextResponse.json({ error: "not_found" }, { status: 404 });
      }
    } else {
      const title = question.replace(/\s+/g, " ").slice(0, 90) || "Gemini chat";
      const { data, error } = await context.supabase
        .from("gemini_chats")
        .insert({
          user_id: context.user.id,
          chapter_id: chapter?.id ?? null,
          title,
        })
        .select("*")
        .single();
      if (error || !data) {
        return NextResponse.json(
          { error: "chat_not_ready", code: "chat_not_ready" },
          { status: 503 },
        );
      }
      chat = data as GeminiChat;
    }

    const { data: historyRows } = await context.supabase
      .from("gemini_messages")
      .select("role, content, created_at")
      .eq("chat_id", chat.id)
      .order("created_at", { ascending: true })
      .limit(40);

    const history = ((historyRows ?? []) as Array<{
      role: "user" | "assistant";
      content: string;
    }>).map((row) => ({ role: row.role, content: row.content }));

    const { error: userSaveError } = await context.supabase
      .from("gemini_messages")
      .insert({
        chat_id: chat.id,
        role: "user",
        content: question,
      });
    if (userSaveError) {
      return NextResponse.json(
        { error: "chat_not_ready", code: "chat_not_ready" },
        { status: 503 },
      );
    }

    try {
      const answer = await askGeminiChat(
        context.profile.english_level,
        question,
        {
          chapterTitle: chapter?.title,
          chapterText: chapter?.content_text,
          pageTitle,
          pageText,
          history,
        },
      );

      const { error: assistantSaveError } = await context.supabase
        .from("gemini_messages")
        .insert({
          chat_id: chat.id,
          role: "assistant",
          content: answer,
        });

      // Updating the chat bumps updated_at through its trigger and keeps the
      // chosen chapter attached to the saved conversation.
      await context.supabase
        .from("gemini_chats")
        .update({ chapter_id: chapter?.id ?? null })
        .eq("id", chat.id)
        .eq("user_id", context.user.id);

      return NextResponse.json({
        mode: "ai",
        answer,
        chatId: chat.id,
        saved: !assistantSaveError,
      });
    } catch (error) {
      if (error instanceof GeminiError) {
        return NextResponse.json(
          {
            error: "ai_failed",
            code: "ai_failed",
            chatId: chat.id,
          },
          { status: error.status === 429 ? 429 : 502 },
        );
      }
      return NextResponse.json(
        { error: "ai_failed", chatId: chat.id },
        { status: 502 },
      );
    }
  }

  // ---------------------------------------------------------------------------
  // Existing chapter Q&A (unchanged contract for the chapter viewer).
  // ---------------------------------------------------------------------------
  if (!rawChapterId) {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }

  const { data } = await context.supabase
    .from("chapters")
    .select("*")
    .eq("id", rawChapterId)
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

  if (isGeminiConfigured()) {
    try {
      const answer = await askChapterQuestion(
        chapter.title,
        chapter.content_text,
        context.profile.english_level,
        question,
      );
      return NextResponse.json({ mode: "ai", answer });
    } catch (error) {
      const excerpt = findChapterExcerpt(chapter.content_text, question);
      if (excerpt) {
        return NextResponse.json({
          mode: "excerpt",
          answer: excerpt,
          notice: "ai_failed_excerpt",
        });
      }
      if (error instanceof GeminiError) {
        return NextResponse.json(
          { error: "ai_failed", code: "ai_failed" },
          { status: error.status === 429 ? 429 : 502 },
        );
      }
      return NextResponse.json({ error: "ai_failed" }, { status: 502 });
    }
  }

  const excerpt = findChapterExcerpt(chapter.content_text, question);
  if (!excerpt) {
    return NextResponse.json(
      { error: "no_excerpt", code: "no_excerpt" },
      { status: 422 },
    );
  }
  return NextResponse.json({ mode: "excerpt", answer: excerpt });
}
