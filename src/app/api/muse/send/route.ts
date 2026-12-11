import { NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth";
import { MAX_MUSE_MESSAGE } from "@/lib/constants";
import { rateLimit } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import type { ChatMessage, MuseRequest } from "@/lib/types";

export const maxDuration = 30;

/**
 * Queues a real Muse request. The app never inserts a Muse reply.
 */
export async function POST(request: Request) {
  const context = await getSessionContext();
  if (!context) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const limit = rateLimit(`muse-send:${context.user.id}`, 40, 60 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  let body: { message?: unknown };
  try {
    body = (await request.json()) as { message?: unknown };
  } catch {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }

  const content =
    typeof body.message === "string"
      ? body.message.trim().slice(0, MAX_MUSE_MESSAGE)
      : "";
  if (content.length < 1) {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }

  const { data: messageData, error: messageError } = await context.supabase
    .from("chat_messages")
    .insert({
      user_id: context.user.id,
      role: "user",
      content,
    })
    .select("*")
    .single();

  if (messageError || !messageData) {
    return NextResponse.json({ error: "save_failed" }, { status: 500 });
  }
  const message = messageData as ChatMessage;

  const { data: requestData, error: requestError } = await context.supabase
    .from("muse_requests")
    .insert({
      user_id: context.user.id,
      message_id: message.id,
      prompt: content,
      status: "pending",
    })
    .select("*")
    .single();

  if (requestError || !requestData) {
    // Do not leave a student message that was never queued. The service role is
    // only used for this cleanup, never to fabricate a Muse answer.
    const admin = createAdminClient();
    if (admin) {
      await admin.from("chat_messages").delete().eq("id", message.id);
    }
    return NextResponse.json({ error: "queue_failed" }, { status: 503 });
  }

  return NextResponse.json({
    message,
    request: requestData as MuseRequest,
  });
}
