import { redirect } from "next/navigation";
import { ChatTabs } from "@/components/chat-tabs";
import { getSessionContext } from "@/lib/auth";
import { getCatalog } from "@/lib/catalog";
import {
  PHYSICS_PAGE_MAX,
  PHYSICS_PAGE_MIN,
} from "@/lib/book-pages";
import { isGeminiConfigured, isTenorConfigured } from "@/lib/supabase/env";
import type {
  ChapterOption,
  ChatMessage,
  ChatProfile,
  GeminiChat,
  MuseReply,
  MuseRequest,
} from "@/lib/types";

export const dynamic = "force-dynamic";

const MISSING_SCHEMA_CODES = new Set(["PGRST202", "PGRST205", "42P01", "42883"]);

function isMissingChatSchema(
  error: { code?: string; message?: string } | null,
): boolean {
  if (!error) return false;
  if (MISSING_SCHEMA_CODES.has(error.code ?? "")) return true;
  const message = (error.message ?? "").toLowerCase();
  return (
    message.includes("could not find the table") ||
    message.includes("could not find the function") ||
    message.includes("does not exist")
  );
}

export default async function ChatPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; page?: string }>;
}) {
  const context = await getSessionContext();
  if (!context) redirect("/login");
  const { supabase, user, profile } = context;

  // "Ask AI by page" deep link: /chat?tab=gemini&page=47 opens the Gemini
  // tab with that Physics book page attached.
  const params = await searchParams;
  const initialTab =
    params.tab === "gemini" || params.tab === "muse" ? params.tab : "friends";
  const printed = Number(params.page);
  const initialPage =
    Number.isInteger(printed) &&
    printed >= PHYSICS_PAGE_MIN &&
    printed <= PHYSICS_PAGE_MAX
      ? { subject: "physics", printedPage: printed }
      : null;

  const [
    messagesResult,
    requestsResult,
    directoryResult,
    geminiChatsResult,
    catalog,
  ] = await Promise.all([
    supabase
      .from("chat_messages")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true })
      .limit(200),
    supabase
      .from("muse_requests")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true })
      .limit(200),
    supabase.rpc("list_chat_profiles"),
    supabase
      .from("gemini_chats")
      .select("*")
      .eq("user_id", user.id)
      .order("updated_at", { ascending: false })
      .limit(60),
    // The chapters list comes from the cached shared catalog
    // (see lib/catalog); messages, requests and chats stay fresh.
    getCatalog(supabase),
  ]);

  const initialMessages = (messagesResult.data ?? []) as ChatMessage[];
  const initialRequests = (requestsResult.data ?? []) as MuseRequest[];
  const requestIds = initialRequests.map((request) => request.id);

  let initialReplies: MuseReply[] = [];
  if (requestIds.length > 0) {
    const { data } = await supabase
      .from("muse_replies")
      .select("*")
      .in("request_id", requestIds)
      .order("created_at", { ascending: true });
    initialReplies = (data ?? []) as MuseReply[];
  }

  const initialDirectory = (directoryResult.data ?? []) as ChatProfile[];
  const initialGeminiChats = (geminiChatsResult.data ?? []) as GeminiChat[];
  const chapters = catalog.chapters.filter(
    (chapter) => chapter.status === "loaded",
  ) as ChapterOption[];

  // The chat view fills the screen like WhatsApp Web: the page itself
  // never scrolls while chatting, only the messages area scrolls.
  // Header (4rem) + main padding (1.5rem mobile, 2rem from sm up) are
  // subtracted from the viewport height.
  return (
    <div className="h-[calc(100dvh-5.5rem)] overflow-hidden sm:h-[calc(100dvh-6rem)]">
      <ChatTabs
        userId={user.id}
        displayName={profile.display_name}
        englishLevel={profile.english_level}
        initialDirectory={initialDirectory}
        friendsReady={!isMissingChatSchema(directoryResult.error)}
        tenorConfigured={isTenorConfigured()}
        initialGeminiChats={initialGeminiChats}
        geminiReady={!isMissingChatSchema(geminiChatsResult.error)}
        geminiConfigured={isGeminiConfigured()}
        chapters={chapters}
        initialMessages={initialMessages}
        initialRequests={initialRequests}
        initialReplies={initialReplies}
        initialTab={initialTab}
        initialPage={initialPage}
      />
    </div>
  );
}
